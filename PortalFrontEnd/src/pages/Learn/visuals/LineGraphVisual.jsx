function niceStep(range, targetTicks = 4) {
  const safeRange = Math.max(1e-6, range);
  const rawStep = safeRange / targetTicks;
  const pow = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / pow;
  const mult = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  return mult * pow;
}

export default function LineGraphVisual({ visual }) {
  const { title, x_label: xLabel, y_label: yLabel, points } = visual;
  const width = points.length >= 9 ? 440 : 380;
  const height = 250;
  const padR = 24;
  const padT = 24;
  const padB = 46;

  const yValues = points.map((pt) => pt.y);
  const rawMin = Math.min(...yValues);
  const rawMax = Math.max(...yValues);
  const spread = rawMax - rawMin;
  const isZoomed = rawMin > 0 && spread > 0 && (spread / rawMax) < 0.25;

  let yMin;
  let yMax;
  let yTicks;
  if (isZoomed) {
    const step = niceStep(spread, 4);
    yMin = Math.max(0, Math.floor((rawMin - step * 0.4) / step) * step);
    yMax = Math.ceil((rawMax + step * 0.4) / step) * step;
    yTicks = [];
    for (let v = yMin; v <= yMax + step * 1e-4; v += step) {
      yTicks.push(Math.round(v * 1000) / 1000);
    }
  } else {
    yMin = Math.min(0, rawMin);
    yMax = rawMax === yMin ? yMin + 10 : rawMax;
    yTicks = [yMin, (yMin + yMax) / 2, yMax].map((v) => Math.round(v * 100) / 100);
  }

  const maxTickLen = Math.max(...yTicks.map((t) => String(t).length));
  const padL = Math.max(52, 20 + maxTickLen * 6.5);
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const toX = (index) => padL + (points.length === 1 ? plotW / 2 : (index / (points.length - 1)) * plotW);
  const toY = (y) => padT + ((yMax - y) / (yMax - yMin)) * plotH;

  const polylinePoints = points.map((pt, idx) => `${toX(idx)},${toY(pt.y)}`).join(' ');

  return (
    <figure className="question-visual">
      <figcaption className="question-visual-title">{title}</figcaption>
      <svg
        className="question-visual-svg question-visual-line"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Line graph: ${title}`}
      >
        {/* Horizontal gridlines */}
        {yTicks.map((val, idx) => (
          <g key={`yg-${idx}`}>
            <line x1={padL} y1={toY(val)} x2={width - padR} y2={toY(val)} className="qv-grid-line" />
            <text x={padL - 8} y={toY(val) + 4} textAnchor="end" className="qv-tick">{val}</text>
          </g>
        ))}

        {/* Axes */}
        <line x1={padL} y1={padT} x2={padL} y2={height - padB} className="qv-axis" />
        <line x1={padL} y1={height - padB} x2={width - padR} y2={height - padB} className="qv-axis" />

        {/* X ticks */}
        {points.map((pt, idx) => (
          <text
            key={`xt-${idx}`}
            x={toX(idx)}
            y={height - padB + 16}
            textAnchor="middle"
            className="qv-tick"
            style={points.length >= 10 ? { fontSize: '9px' } : undefined}
          >
            {pt.x}
          </text>
        ))}

        {/* Axis labels */}
        <text x={padL + plotW / 2} y={height - 8} textAnchor="middle" className="qv-axis-name">{xLabel}</text>
        <text
          x={14}
          y={padT + plotH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${padT + plotH / 2})`}
          className="qv-axis-name"
        >
          {yLabel}
        </text>

        {/* Line & markers */}
        <polyline points={polylinePoints} fill="none" className="qv-line-solid" />
        {points.map((pt, idx) => (
          <g key={`pt-${idx}`}>
            <circle cx={toX(idx)} cy={toY(pt.y)} r="4" className="qv-point" />
            <text
              x={toX(idx)}
              y={toY(pt.y) - 9}
              textAnchor="middle"
              className="qv-tick"
              style={points.length >= 10 ? { fontSize: '9px' } : undefined}
            >
              {pt.y}
            </text>
          </g>
        ))}
      </svg>
      {isZoomed && yMin > 0 && (
        <p className="qv-scale-note">Note: Vertical axis starts at {yMin} (not 0)</p>
      )}
    </figure>
  );
}
