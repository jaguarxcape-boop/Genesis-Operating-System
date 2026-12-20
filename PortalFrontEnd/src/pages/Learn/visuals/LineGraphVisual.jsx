export default function LineGraphVisual({ visual }) {
  const { title, x_label: xLabel, y_label: yLabel, points } = visual;
  const width = 380;
  const height = 250;
  const padL = 52;
  const padR = 24;
  const padT = 24;
  const padB = 46;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const yValues = points.map((pt) => pt.y);
  let yMin = Math.min(0, ...yValues);
  let yMax = Math.max(...yValues);
  if (yMax === yMin) yMax = yMin + 10;

  const toX = (index) => padL + (points.length === 1 ? plotW / 2 : (index / (points.length - 1)) * plotW);
  const toY = (y) => padT + ((yMax - y) / (yMax - yMin)) * plotH;

  const polylinePoints = points.map((pt, idx) => `${toX(idx)},${toY(pt.y)}`).join(' ');
  const yTicks = [yMin, (yMin + yMax) / 2, yMax].map((v) => Math.round(v * 100) / 100);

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
          <text key={`xt-${idx}`} x={toX(idx)} y={height - padB + 16} textAnchor="middle" className="qv-tick">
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
            <text x={toX(idx)} y={toY(pt.y) - 9} textAnchor="middle" className="qv-tick">{pt.y}</text>
          </g>
        ))}
      </svg>
    </figure>
  );
}
