import { formatSvgText } from './svgText';

export default function AngleDiagramVisual({ visual }) {
  const { variant, angles } = visual;

  if (variant === 'straight_line') {
    const count = Math.min(angles.length, 3);
    const rays = count === 2 ? [125] : [142, 62];
    const cx = 180;
    const cy = 165;
    const r = 115;

    return (
      <figure className="question-visual">
        <svg className="question-visual-svg" viewBox="0 0 360 210" role="img" aria-label="Angles on a straight line">
          <line x1="35" y1={cy} x2="325" y2={cy} className="qv-shape-stroke" />
          <circle cx={cx} cy={cy} r="3.5" className="qv-point" />
          {rays.map((deg, idx) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <line
                key={idx}
                x1={cx}
                y1={cy}
                x2={cx + r * Math.cos(rad)}
                y2={cy - r * Math.sin(rad)}
                className="qv-shape-stroke"
              />
            );
          })}
          {angles.slice(0, count).map((label, idx) => {
            const bounds = [180, ...rays, 0];
            const midDeg = (bounds[idx] + bounds[idx + 1]) / 2;
            const rad = (midDeg * Math.PI) / 180;
            return (
              <text
                key={idx}
                x={cx + 52 * Math.cos(rad)}
                y={cy - 52 * Math.sin(rad) + 4}
                textAnchor="middle"
                className="qv-value"
              >
                {formatSvgText(label)}
              </text>
            );
          })}
        </svg>
      </figure>
    );
  }

  if (variant === 'around_point') {
    const cx = 180;
    const cy = 120;
    const r = 92;
    const count = angles.length;
    const step = (2 * Math.PI) / count;

    return (
      <figure className="question-visual">
        <svg className="question-visual-svg" viewBox="0 0 360 240" role="img" aria-label="Angles around a point">
          <circle cx={cx} cy={cy} r="3.5" className="qv-point" />
          {angles.map((label, idx) => {
            const a1 = idx * step - Math.PI / 2;
            const mid = a1 + step / 2;
            return (
              <g key={idx}>
                <line x1={cx} y1={cy} x2={cx + r * Math.cos(a1)} y2={cy + r * Math.sin(a1)} className="qv-shape-stroke" />
                <text x={cx + 52 * Math.cos(mid)} y={cy + 52 * Math.sin(mid) + 4} textAnchor="middle" className="qv-value">
                  {formatSvgText(label)}
                </text>
              </g>
            );
          })}
        </svg>
      </figure>
    );
  }

  if (variant === 'intersecting') {
    const positions = [
      [180, 74],
      [232, 124],
      [180, 174],
      [128, 124],
    ];
    return (
      <figure className="question-visual">
        <svg className="question-visual-svg" viewBox="0 0 360 240" role="img" aria-label="Intersecting lines angles">
          <line x1="65" y1="60" x2="295" y2="180" className="qv-shape-stroke" />
          <line x1="65" y1="180" x2="295" y2="60" className="qv-shape-stroke" />
          {angles.slice(0, 4).map((label, idx) => (
            <text key={idx} x={positions[idx][0]} y={positions[idx][1]} textAnchor="middle" className="qv-value">
              {formatSvgText(label)}
            </text>
          ))}
        </svg>
      </figure>
    );
  }

  // parallel_transversal
  const slotPositions = [
    [152, 62],
    [226, 62],
    [114, 166],
    [188, 166],
  ];
  return (
    <figure className="question-visual">
      <svg className="question-visual-svg" viewBox="0 0 360 220" role="img" aria-label="Parallel lines cut by a transversal">
        {/* Parallel horizontal lines */}
        <line x1="45" y1="74" x2="315" y2="74" className="qv-shape-stroke" />
        <line x1="45" y1="152" x2="315" y2="152" className="qv-shape-stroke" />
        {/* Parallel chevrons */}
        <polyline points="282,69 292,74 282,79" className="qv-angle-box" />
        <polyline points="282,147 292,152 282,157" className="qv-angle-box" />
        {/* Transversal */}
        <line x1="115" y1="195" x2="235" y2="30" className="qv-shape-stroke" />
        {angles.slice(0, 4).map((label, idx) => (
          <text key={idx} x={slotPositions[idx][0]} y={slotPositions[idx][1]} textAnchor="middle" className="qv-value">
            {formatSvgText(label)}
          </text>
        ))}
      </svg>
    </figure>
  );
}
