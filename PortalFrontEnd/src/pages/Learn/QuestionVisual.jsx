import { isValidQuestionVisual } from './questionVisual';
import './QuestionVisual.css';

export default function QuestionVisual({ visual }) {
  if (!isValidQuestionVisual(visual)) return null;

  if (visual.type === 'shaded_grid') {
    const total = visual.rows * visual.columns;
    return (
      <figure className="question-visual">
        <svg className="question-visual-grid" viewBox={`0 0 ${visual.columns * 40} ${visual.rows * 40}`} aria-hidden="true">
          {Array.from({ length: total }, (_, index) => (
            <rect key={index} x={(index % visual.columns) * 40} y={Math.floor(index / visual.columns) * 40}
              width="40" height="40" className={index < visual.shaded ? 'is-shaded' : ''} />
          ))}
        </svg>
        <figcaption>A rectangle divided into {visual.rows} {visual.rows === 1 ? 'row' : 'rows'} and {visual.columns} {visual.columns === 1 ? 'column' : 'columns'}. {visual.shaded} of the {total} equal parts are shaded.</figcaption>
      </figure>
    );
  }
  if (visual.type === 'table') {
    return (
      <figure className="question-visual">
        <div className="question-visual-table-wrap">
          <table><thead><tr>{visual.headers.map((header, index) => <th scope="col" key={index}>{header}</th>)}</tr></thead>
            <tbody>{visual.rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </figure>
    );
  }
  if (visual.type === 'bar_chart') {
    const max = Math.max(1, ...visual.bars.map((bar) => bar.value));
    return (
      <figure className="question-visual">
        <figcaption>{visual.title} · {visual.value_label}</figcaption>
        <ul className="question-visual-bars">
          {visual.bars.map((bar) => <li key={bar.label}>
            <span>{bar.label}</span><span className="question-visual-bar-track" aria-hidden="true"><span style={{ width: `${bar.value / max * 100}%` }} /></span><strong>{bar.value}</strong>
          </li>)}
        </ul>
      </figure>
    );
  }
  if (visual.type === 'number_line') {
    const ticks = Array.from({ length: (visual.end - visual.start) / visual.step + 1 },
      (_, index) => visual.start + index * visual.step);
    const x = (value) => 35 + (value - visual.start) / (visual.end - visual.start) * 330;
    return (
      <figure className="question-visual">
        <svg className="question-visual-number-line" viewBox="0 0 400 120" aria-hidden="true">
          <line x1="25" y1="65" x2="375" y2="65" />
          {ticks.map((value) => <g key={value}><line x1={x(value)} y1="59" x2={x(value)} y2="71" /><text x={x(value)} y="90" textAnchor="middle">{value}</text></g>)}
          {visual.points.map((point, index) => <g key={point.value}><circle cx={x(point.value)} cy="65" r="5" /><text x={x(point.value)} y="48" textAnchor="middle">{index + 1}</text></g>)}
        </svg>
        <figcaption className="question-visual-sr-only">Number line from {visual.start} to {visual.end}, in steps of {visual.step}.
          {visual.points.length > 0 && ` Points: ${visual.points.map((point) => `${point.label} at ${point.value}`).join('; ')}.`}
        </figcaption>
        {visual.points.length > 0 && <ol className="question-visual-points" aria-hidden="true">{visual.points.map((point) => <li key={point.value}>{point.label}</li>)}</ol>}
      </figure>
    );
  }
  return (
    <figure className="question-visual">
      <figcaption>Sequence</figcaption>
      <ol className="question-visual-sequence">{visual.steps.map((step, index) => <li key={index}>{step}</li>)}</ol>
    </figure>
  );
}
