import { formatSvgText } from './svgText';

export default function CoordinateGraphVisual({ visual }) {
  const {
    x_min: xMin,
    x_max: xMax,
    y_min: yMin,
    y_max: yMax,
    step = 1,
    points = [],
    lines = [],
    show_slope_triangle: showSlope = false,
    title,
  } = visual;

  const width = 360;
  const height = 320;
  const pad = 38;
  const plotW = width - pad * 2;
  const plotH = height - pad * 2;

  const toX = (x) => pad + ((x - xMin) / (xMax - xMin)) * plotW;
  const toY = (y) => pad + ((yMax - y) / (yMax - yMin)) * plotH;

  const xTicks = [];
  for (let v = Math.ceil(xMin / step) * step; v <= xMax; v += step) xTicks.push(v);
  const yTicks = [];
  for (let v = Math.ceil(yMin / step) * step; v <= yMax; v += step) yTicks.push(v);

  const hasXAxis = yMin <= 0 && yMax >= 0;
  const hasYAxis = xMin <= 0 && xMax >= 0;
  const axisX = hasYAxis ? toX(0) : pad;
  const axisY = hasXAxis ? toY(0) : height - pad;

  const slopeLine = showSlope && lines.length > 0 ? lines[0] : null;

  return (
    <figure className="question-visual">
      {title && <figcaption className="question-visual-title">{title}</figcaption>}
      <svg
        className="question-visual-svg question-visual-coord"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Coordinate plane from x=${xMin} to ${xMax} and y=${yMin} to ${yMax}`}
      >
        {/* Grid lines */}
        {xTicks.map((v) => (
          <line key={`gx-${v}`} x1={toX(v)} y1={pad} x2={toX(v)} y2={height - pad} className="qv-grid-line" />
        ))}
        {yTicks.map((v) => (
          <line key={`gy-${v}`} x1={pad} y1={toY(v)} x2={width - pad} y2={toY(v)} className="qv-grid-line" />
        ))}

        {/* Axes */}
        <line x1={pad - 6} y1={axisY} x2={width - pad + 10} y2={axisY} className="qv-axis" />
        <line x1={axisX} y1={height - pad + 6} x2={axisX} y2={pad - 10} className="qv-axis" />
        <text x={width - pad + 16} y={axisY + 4} className="qv-axis-name">x</text>
        <text x={axisX} y={pad - 16} textAnchor="middle" className="qv-axis-name">y</text>

        {/* Tick labels */}
        {xTicks.map((v) => (
          v === 0 && hasXAxis && hasYAxis ? null : (
            <text key={`tx-${v}`} x={toX(v)} y={axisY + 14} textAnchor="middle" className="qv-tick">{v}</text>
          )
        ))}
        {yTicks.map((v) => (
          v === 0 && hasXAxis && hasYAxis ? null : (
            <text key={`ty-${v}`} x={axisX - 8} y={toY(v) + 4} textAnchor="end" className="qv-tick">{v}</text>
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
          const nearXAxis = Math.abs(pt.y) <= step;
          const labelX = nearXAxis ? toX(pt.x) : toX(pt.x) + 7;
          const labelY = nearXAxis ? toY(pt.y) - 12 : toY(pt.y) - 7;
          return (
            <g key={`pt-${index}`}>
              <circle cx={toX(pt.x)} cy={toY(pt.y)} r="4.5" className="qv-point" />
              {pt.label && (
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor={nearXAxis ? 'middle' : 'start'}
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
