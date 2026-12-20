import { formatSvgText } from './svgText';

const SLICE_CLASSES = [
  'qv-slice-0',
  'qv-slice-1',
  'qv-slice-2',
  'qv-slice-3',
  'qv-slice-4',
  'qv-slice-5',
  'qv-slice-6',
  'qv-slice-7',
];

export default function PieChartVisual({ visual }) {
  const { title, slices } = visual;
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const cx = 130;
  const cy = 115;
  const r = 88;

  let currentAngle = -Math.PI / 2;

  return (
    <figure className="question-visual">
      <figcaption className="question-visual-title">{title}</figcaption>
      <div className="question-visual-pie-wrap">
        <svg
          className="question-visual-svg question-visual-pie"
          viewBox="0 0 260 230"
          role="img"
          aria-label={`Pie chart: ${title}`}
        >
          {slices.map((slice, idx) => {
            const sweep = (slice.value / total) * Math.PI * 2;
            const startAngle = currentAngle;
            const endAngle = startAngle + sweep;
            const midAngle = startAngle + sweep / 2;
            currentAngle = endAngle;

            const x1 = cx + r * Math.cos(startAngle);
            const y1 = cy + r * Math.sin(startAngle);
            const x2 = cx + r * Math.cos(endAngle);
            const y2 = cy + r * Math.sin(endAngle);
            const largeArc = sweep > Math.PI ? 1 : 0;

            const tx = cx + r * 0.62 * Math.cos(midAngle);
            const ty = cy + r * 0.62 * Math.sin(midAngle) + 4;
            const displayText = formatSvgText(slice.display || `${slice.value}`);

            return (
              <g key={slice.label}>
                <path
                  d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`}
                  className={`qv-pie-slice ${SLICE_CLASSES[idx % SLICE_CLASSES.length]}`}
                />
                {sweep > 0.35 && (
                  <text x={tx} y={ty} textAnchor="middle" className="qv-pie-text">
                    {displayText}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <ul className="question-visual-pie-legend">
          {slices.map((slice, idx) => (
            <li key={slice.label}>
              <span className={`qv-legend-swatch ${SLICE_CLASSES[idx % SLICE_CLASSES.length]}`} aria-hidden="true" />
              <span>{formatSvgText(slice.label)}</span>
              <strong>{formatSvgText(slice.display || slice.value)}</strong>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}
