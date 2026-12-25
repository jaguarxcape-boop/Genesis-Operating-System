import { useId } from 'react';
import { formatSvgText } from './svgText';

const SAMPLES = 360;
const CURVE_CLASSES = ['qv-line-solid', 'qv-curve-2', 'qv-curve-3'];

function evalCurve(curve, x, xUnit) {
  const { kind } = curve;
  const a = curve.a ?? 1;
  const b = curve.b ?? 1;
  const c = curve.c ?? 0;
  const d = curve.d ?? 0;

  if (kind === 'sin' || kind === 'cos' || kind === 'tan') {
    const arg = b * x + c;
    const rad = xUnit === 'degrees' ? (arg * Math.PI) / 180 : arg;
    if (kind === 'sin') return a * Math.sin(rad) + d;
    if (kind === 'cos') return a * Math.cos(rad) + d;
    if (Math.abs(Math.cos(rad)) < 1e-3) return null;
    return a * Math.tan(rad) + d;
  }
  if (kind === 'reciprocal') {
    const denom = b * x + c;
    if (Math.abs(denom) < 1e-3) return null;
    return a / denom + d;
  }
  if (kind === 'exp') {
    const exponent = b * x + c;
    if (exponent > 30) return null;
    return a * Math.exp(exponent) + d;
  }
  if (kind === 'cubic') {
    return a * x * x * x + b * x * x + c * x + d;
  }
  if (kind === 'quadratic') {
    return a * x * x + b * x + c;
  }
  if (kind === 'linear') {
    return a * x + b;
  }
  return null;
}

function buildTicks(min, max, step) {
  const ticks = [];
  const eps = step * 1e-4;
  const start = Math.ceil((min - eps) / step) * step;
  for (let i = 0; i <= 20; i += 1) {
    const val = start + i * step;
    if (val > max + eps) break;
    const cleaned = Math.abs(val) < 1e-9 ? 0 : Number(val.toFixed(6));
    ticks.push(cleaned);
  }
  return ticks;
}

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function formatRadianTick(val) {
  if (Math.abs(val) < 1e-6) return '0';
  const ratio = val / Math.PI;
  const denominators = [1, 2, 3, 4, 6];
  for (const den of denominators) {
    const num = Math.round(ratio * den);
    if (Math.abs(ratio - num / den) < 0.02 && num !== 0) {
      const g = gcd(num, den);
      const sn = num / g;
      const sd = den / g;
      const sign = sn < 0 ? '−' : '';
      const an = Math.abs(sn);
      const numPart = an === 1 ? 'π' : `${an}π`;
      return sd === 1 ? `${sign}${numPart}` : `${sign}${numPart}/${sd}`;
    }
  }
  return String(Math.round(val * 100) / 100);
}

function formatXTick(val, xUnit) {
  if (xUnit === 'degrees') return `${Math.round(val * 100) / 100}°`;
  if (xUnit === 'radians') return formatRadianTick(val);
  return String(Math.round(val * 100) / 100);
}

function computeAutoAsymptotes(curves, xMin, xMax, xUnit) {
  const results = [];
  const halfPeriod = xUnit === 'degrees' ? 90 : Math.PI / 2;
  const period = xUnit === 'degrees' ? 180 : Math.PI;

  for (const curve of curves) {
    if (curve.kind === 'reciprocal') {
      const b = curve.b ?? 1;
      const c = curve.c ?? 0;
      if (Math.abs(b) >= 1e-6) {
        const xAsym = -c / b;
        if (xAsym >= xMin - 1e-6 && xAsym <= xMax + 1e-6) {
          const clamped = Math.min(xMax, Math.max(xMin, xAsym));
          if (!results.some((existing) => Math.abs(existing - clamped) < 1e-4)) {
            results.push(clamped);
          }
        }
      }
      if (results.length >= 8) return results;
      continue;
    }
    if (curve.kind !== 'tan') continue;
    const b = curve.b ?? 1;
    const c = curve.c ?? 0;
    if (Math.abs(b) < 1e-6) continue;
    const kMin = Math.floor(((b * xMin + c) - halfPeriod) / period) - 1;
    const kMax = Math.ceil(((b * xMax + c) - halfPeriod) / period) + 1;
    for (let k = kMin; k <= kMax; k += 1) {
      const xAsym = (halfPeriod + k * period - c) / b;
      if (xAsym >= xMin - 1e-6 && xAsym <= xMax + 1e-6) {
        const clamped = Math.min(xMax, Math.max(xMin, xAsym));
        if (!results.some((existing) => Math.abs(existing - clamped) < 1e-4)) {
          results.push(clamped);
        }
      }
      if (results.length >= 8) return results;
    }
  }
  return results;
}

export default function FunctionGraphVisual({ visual }) {
  const clipId = useId().replace(/:/g, '');
  const {
    x_unit: xUnit = 'number',
    x_min: xMin,
    x_max: xMax,
    x_step: xStep,
    y_min: yMin,
    y_max: yMax,
    y_step: yStep,
    x_label: xLabel = xUnit === 'degrees' || xUnit === 'radians' ? 'θ' : 'x',
    y_label: yLabel = 'y',
    title,
    curves = [],
    asymptotes: explicitAsymptotes,
    show_asymptotes: showAsymptotes = true,
    points = [],
  } = visual;

  const width = 420;
  const height = 290;
  const padL = 52;
  const padR = 28;
  const padT = 24;
  const padB = 54;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const yRange = yMax - yMin;

  const toX = (x) => padL + ((x - xMin) / (xMax - xMin)) * plotW;
  const toY = (y) => padT + ((yMax - y) / (yMax - yMin)) * plotH;

  const xTicks = buildTicks(xMin, xMax, xStep);
  const yTicks = buildTicks(yMin, yMax, yStep);

  const hasXAxis = yMin <= 0 && yMax >= 0;
  const hasYAxis = xMin <= 0 && xMax >= 0;
  const axisX = hasYAxis ? toX(0) : padL;
  const axisY = hasXAxis ? toY(0) : height - padB;

  const asymptoteValues = showAsymptotes
    ? explicitAsymptotes ?? computeAutoAsymptotes(curves, xMin, xMax, xUnit)
    : [];

  const curvePaths = curves.map((curve, idx) => {
    const segments = [];
    let current = [];
    let prevY = null;

    for (let i = 0; i <= SAMPLES; i += 1) {
      const x = xMin + (i / SAMPLES) * (xMax - xMin);
      const y = evalCurve(curve, x, xUnit);
      const outOfBounds = y == null || !Number.isFinite(y) || y > yMax + yRange * 2.5 || y < yMin - yRange * 2.5;
      const asymptoteJump =
        (curve.kind === 'tan' || curve.kind === 'reciprocal') &&
        prevY != null &&
        y != null &&
        prevY * y < 0 &&
        Math.abs(y - prevY) > yRange * 0.8;

      if (outOfBounds || asymptoteJump) {
        if (current.length > 1) segments.push(current);
        current = [];
        prevY = outOfBounds ? null : y;
        if (!outOfBounds) {
          current.push(`${toX(x).toFixed(2)},${toY(y).toFixed(2)}`);
        }
        continue;
      }

      current.push(`${toX(x).toFixed(2)},${toY(y).toFixed(2)}`);
      prevY = y;
    }
    if (current.length > 1) segments.push(current);

    const d = segments.map((pts) => `M ${pts.join(' L ')}`).join(' ');
    const baseClass = CURVE_CLASSES[idx % CURVE_CLASSES.length];
    return { d, className: curve.dashed ? `${baseClass} is-dashed` : baseClass, label: curve.label, idx };
  });

  const labeledCurves = curvePaths.filter((c) => Boolean(c.label));

  return (
    <figure className="question-visual">
      {title && <figcaption className="question-visual-title">{formatSvgText(title)}</figcaption>}
      <svg
        className="question-visual-svg question-visual-function"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title || `Function graph from ${formatXTick(xMin, xUnit)} to ${formatXTick(xMax, xUnit)}`}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={padL} y={padT} width={plotW} height={plotH} />
          </clipPath>
        </defs>

        {/* Grid lines */}
        {xTicks.map((v) => (
          <line key={`gx-${v}`} x1={toX(v)} y1={padT} x2={toX(v)} y2={height - padB} className="qv-grid-line" />
        ))}
        {yTicks.map((v) => (
          <line key={`gy-${v}`} x1={padL} y1={toY(v)} x2={width - padR} y2={toY(v)} className="qv-grid-line" />
        ))}

        {/* Axes */}
        <line x1={padL - 4} y1={axisY} x2={width - padR + 8} y2={axisY} className="qv-axis" />
        <line x1={axisX} y1={height - padB + 4} x2={axisX} y2={padT - 8} className="qv-axis" />
        {String(xLabel).trim().length <= 2 ? (
          <text x={width - padR + 10} y={axisY + 4} className="qv-axis-name">{xLabel}</text>
        ) : (
          <text x={padL + plotW / 2} y={height - 8} textAnchor="middle" className="qv-axis-name">{xLabel}</text>
        )}
        {axisX <= padL + 16 && String(yLabel).trim().length > 2 ? (
          <text x={padL - 6} y={padT - 12} textAnchor="start" className="qv-axis-name">{yLabel}</text>
        ) : (
          <text x={axisX} y={padT - 12} textAnchor="middle" className="qv-axis-name">{yLabel}</text>
        )}

        {/* Tick labels */}
        {xTicks.map((v) =>
          v === 0 && hasXAxis && hasYAxis ? null : (
            <text
              key={`tx-${v}`}
              x={toX(v)}
              y={height - padB + 16}
              textAnchor="middle"
              className="qv-tick"
            >
              {formatXTick(v, xUnit)}
            </text>
          )
        )}
        {yTicks.map((v) =>
          v === 0 && hasXAxis && hasYAxis ? null : (
            <text
              key={`ty-${v}`}
              x={padL - 8}
              y={toY(v) + 4}
              textAnchor="end"
              className="qv-tick"
            >
              {Math.round(v * 100) / 100}
            </text>
          )
        )}

        {/* Clipped curves & asymptotes */}
        <g clipPath={`url(#${clipId})`}>
          {asymptoteValues.map((val, i) => (
            <line
              key={`asym-${i}`}
              x1={toX(val)}
              y1={padT}
              x2={toX(val)}
              y2={height - padB}
              className="qv-asymptote"
            />
          ))}
          {curvePaths.map((curve) =>
            curve.d ? (
              <path key={`cv-${curve.idx}`} d={curve.d} fill="none" className={curve.className} />
            ) : null
          )}
        </g>

        {/* Optional highlighted points */}
        {points.map((pt, idx) => (
          <g key={`pt-${idx}`}>
            <circle
              cx={toX(pt.x)}
              cy={toY(pt.y)}
              r={pt.style === 'open' ? '4.5' : '4'}
              className={pt.style === 'open' ? 'qv-point-open' : 'qv-point'}
            />
            {pt.label && (
              <text
                x={toX(pt.x) + 6}
                y={toY(pt.y) - 8}
                className="qv-label-bg"
              >
                {formatSvgText(pt.label)}
              </text>
            )}
          </g>
        ))}
      </svg>

      {labeledCurves.length > 0 && (
        <ul className="question-visual-curve-legend">
          {labeledCurves.map((curve) => (
            <li key={`lg-${curve.idx}`}>
              <span className={`qv-curve-swatch qv-curve-swatch-${curve.idx % 3}`} aria-hidden="true" />
              <span>{formatSvgText(curve.label)}</span>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
