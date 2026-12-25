import { useId } from 'react';
import { formatSvgText } from './svgText';

const NICE_STEPS = [
  0.25, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500,
  1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000,
];

function niceTickStep(span, baseStep) {
  if (baseStep > 0 && span / baseStep <= 10) return baseStep;
  for (const cand of NICE_STEPS) {
    if (span / cand <= 10) return cand;
  }
  return Math.max(1, Math.ceil(span / 10));
}

function formatTick(v) {
  const cleaned = Math.abs(v) < 1e-9 ? 0 : Math.round(v * 100) / 100;
  return Math.abs(cleaned) >= 1000 ? cleaned.toLocaleString('en-US') : String(cleaned);
}

function clipPolygonHalfPlane(poly, a, b, op, c) {
  if (poly.length === 0) return [];
  const isInside = (p) => {
    const val = a * p[0] + b * p[1];
    return op === '<=' || op === '<' ? val <= c + 1e-9 : val >= c - 1e-9;
  };
  const intersect = (p1, p2) => {
    const v1 = a * p1[0] + b * p1[1] - c;
    const v2 = a * p2[0] + b * p2[1] - c;
    const denom = v1 - v2;
    if (Math.abs(denom) < 1e-12) return p1;
    const t = v1 / denom;
    return [p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])];
  };
  const out = [];
  for (let i = 0; i < poly.length; i += 1) {
    const curr = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const currIn = isInside(curr);
    const prevIn = isInside(prev);
    if (currIn) {
      if (!prevIn) out.push(intersect(prev, curr));
      out.push(curr);
    } else if (prevIn) {
      out.push(intersect(prev, curr));
    }
  }
  return out;
}

function computeFeasiblePolygon(inequalities, xMin, xMax, yMin, yMax) {
  let poly = [[xMin, yMin], [xMax, yMin], [xMax, yMax], [xMin, yMax]];
  for (const ineq of inequalities) {
    poly = clipPolygonHalfPlane(poly, ineq.a, ineq.b, ineq.op, ineq.c);
    if (poly.length === 0) break;
  }
  return poly;
}

export default function CoordinateGraphVisual({ visual }) {
  const clipId = useId().replace(/:/g, '');
  const {
    x_min: xMin,
    x_max: xMax,
    y_min: yMin,
    y_max: yMax,
    step = 1,
    points = [],
    lines = [],
    inequalities,
    shaded_polygon: shadedPolygon,
    show_slope_triangle: showSlope = false,
    x_label: xLabel = 'x',
    y_label: yLabel = 'y',
    title,
  } = visual;

  const xStep = niceTickStep(xMax - xMin, step);
  const yStep = niceTickStep(yMax - yMin, step);
  const xTicks = [];
  for (let v = Math.ceil(xMin / xStep) * xStep; v <= xMax + 1e-9; v += xStep) xTicks.push(v);
  const yTicks = [];
  for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax + 1e-9; v += yStep) yTicks.push(v);

  const maxYTickLen = yTicks.length > 0 ? Math.max(...yTicks.map((t) => formatTick(t).length)) : 1;
  const width = 380;
  const height = 320;
  const padL = Math.max(48, 16 + maxYTickLen * 6.5);
  const padR = 32;
  const padT = 32;
  const padB = String(xLabel).trim().length > 2 ? 52 : 38;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const toX = (x) => padL + ((x - xMin) / (xMax - xMin)) * plotW;
  const toY = (y) => padT + ((yMax - y) / (yMax - yMin)) * plotH;

  const hasXAxis = yMin <= 0 && yMax >= 0;
  const hasYAxis = xMin <= 0 && xMax >= 0;
  const axisX = hasYAxis ? toX(0) : padL;
  const axisY = hasXAxis ? toY(0) : height - padB;

  const slopeLine = showSlope && lines.length > 0 ? lines[0] : null;
  const regionVertices = Array.isArray(inequalities) && inequalities.length > 0
    ? computeFeasiblePolygon(inequalities, xMin, xMax, yMin, yMax)
    : Array.isArray(shadedPolygon) && shadedPolygon.length >= 3
      ? shadedPolygon.map((p) => [p.x, p.y])
      : [];

  return (
    <figure className="question-visual">
      {title && <figcaption className="question-visual-title">{title}</figcaption>}
      <svg
        className="question-visual-svg question-visual-coord"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Coordinate plane from x=${xMin} to ${xMax} and y=${yMin} to ${yMax}`}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={padL} y={padT} width={plotW} height={plotH} />
          </clipPath>
        </defs>

        {/* Shaded feasible region (behind grid lines and axes) */}
        {regionVertices.length >= 3 && (
          <g clipPath={`url(#${clipId})`}>
            <polygon
              points={regionVertices.map(([px, py]) => `${toX(px).toFixed(2)},${toY(py).toFixed(2)}`).join(' ')}
              className="qv-shaded-accent"
            />
          </g>
        )}

        {/* Grid lines */}
        {xTicks.map((v) => (
          <line key={`gx-${v}`} x1={toX(v)} y1={padT} x2={toX(v)} y2={height - padB} className="qv-grid-line" />
        ))}
        {yTicks.map((v) => (
          <line key={`gy-${v}`} x1={padL} y1={toY(v)} x2={width - padR} y2={toY(v)} className="qv-grid-line" />
        ))}

        {/* Axes */}
        <line x1={padL - 6} y1={axisY} x2={width - padR + 10} y2={axisY} className="qv-axis" />
        <line x1={axisX} y1={height - padB + 6} x2={axisX} y2={padT - 10} className="qv-axis" />
        {String(xLabel).trim().length <= 2 ? (
          <text x={width - padR + 14} y={axisY + 4} className="qv-axis-name">{xLabel}</text>
        ) : (
          <text x={padL + plotW / 2} y={height - 10} textAnchor="middle" className="qv-axis-name">{xLabel}</text>
        )}
        {axisX <= padL + 16 && String(yLabel).trim().length > 2 ? (
          <text x={padL - 8} y={padT - 14} textAnchor="start" className="qv-axis-name">{yLabel}</text>
        ) : (
          <text x={axisX} y={padT - 14} textAnchor="middle" className="qv-axis-name">{yLabel}</text>
        )}

        {/* Tick labels */}
        {xTicks.map((v) => (
          Math.abs(v) < 1e-9 && hasXAxis && hasYAxis ? null : (
            <text key={`tx-${v}`} x={toX(v)} y={axisY + 14} textAnchor="middle" className="qv-tick">{formatTick(v)}</text>
          )
        ))}
        {yTicks.map((v) => (
          Math.abs(v) < 1e-9 && hasXAxis && hasYAxis ? null : (
            <text key={`ty-${v}`} x={axisX - 8} y={toY(v) + 4} textAnchor="end" className="qv-tick">{formatTick(v)}</text>
          )
        ))}

        {/* Slope triangle on first line */}
        {slopeLine && (
          <g className="qv-slope-triangle">
            <line
              x1={toX(slopeLine.x1)}
              y1={toY(slopeLine.y1)}
              x2={toX(slopeLine.x2)}
              y2={toY(slopeLine.y1)}
              className="qv-dashed-accent"
            />
            <line
              x1={toX(slopeLine.x2)}
              y1={toY(slopeLine.y1)}
              x2={toX(slopeLine.x2)}
              y2={toY(slopeLine.y2)}
              className="qv-dashed-accent"
            />
          </g>
        )}

        {/* Lines */}
        {lines.map((line, index) => {
          const mx = (toX(line.x1) + toX(line.x2)) / 2;
          const my = (toY(line.y1) + toY(line.y2)) / 2;
          return (
            <g key={`ln-${index}`}>
              <line
                x1={toX(line.x1)}
                y1={toY(line.y1)}
                x2={toX(line.x2)}
                y2={toY(line.y2)}
                className={line.dashed ? 'qv-line-dashed' : 'qv-line-solid'}
              />
              {line.label && (
                <text x={mx + 6} y={my - 8} className="qv-label-bg">{formatSvgText(line.label)}</text>
              )}
            </g>
          );
        })}

        {/* Points */}
        {points.map((pt, index) => {
          const px = toX(pt.x);
          const py = toY(pt.y);
          const nearXAxis = Math.abs(pt.y) <= yStep;
          const nearRightEdge = px > width - padR - 45;
          const labelX = nearXAxis ? px : nearRightEdge ? px - 7 : px + 7;
          const labelY = nearXAxis ? py - 12 : py - 7;
          const anchor = nearXAxis ? 'middle' : nearRightEdge ? 'end' : 'start';
          return (
            <g key={`pt-${index}`}>
              <circle cx={px} cy={py} r="4.5" className="qv-point" />
              {pt.label && (
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor={anchor}
                  className="qv-label-bg"
                >
                  {formatSvgText(pt.label)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
