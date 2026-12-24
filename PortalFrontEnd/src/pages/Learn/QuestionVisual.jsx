import { isValidQuestionVisual } from './questionVisual';
import MathContent from './MathContent';
import { formatSvgText } from './visuals/svgText';
import VennDiagramVisual from './visuals/VennDiagramVisual';
import CoordinateGraphVisual from './visuals/CoordinateGraphVisual';
import TriangleDiagramVisual from './visuals/TriangleDiagramVisual';
import MensurationShapeVisual from './visuals/MensurationShapeVisual';
import AngleDiagramVisual from './visuals/AngleDiagramVisual';
import PieChartVisual from './visuals/PieChartVisual';
import LineGraphVisual from './visuals/LineGraphVisual';
import FunctionGraphVisual from './visuals/FunctionGraphVisual';
import './QuestionVisual.css';

export default function QuestionVisual({ visual }) {
  if (!isValidQuestionVisual(visual)) return null;

  if (visual.type === 'venn_diagram') return <VennDiagramVisual visual={visual} />;
  if (visual.type === 'coordinate_graph') return <CoordinateGraphVisual visual={visual} />;
  if (visual.type === 'triangle_diagram') return <TriangleDiagramVisual visual={visual} />;
  if (visual.type === 'mensuration_shape') return <MensurationShapeVisual visual={visual} />;
  if (visual.type === 'angle_diagram') return <AngleDiagramVisual visual={visual} />;
  if (visual.type === 'pie_chart') return <PieChartVisual visual={visual} />;
  if (visual.type === 'line_graph') return <LineGraphVisual visual={visual} />;
  if (visual.type === 'function_graph') return <FunctionGraphVisual visual={visual} />;

  if (visual.type === 'shaded_grid') {
    const isFractionBars = visual.mode === 'fraction_bars' || Array.isArray(visual.shaded_per_row);
    if (isFractionBars) {
      const rowCounts = Array.isArray(visual.shaded_per_row)
        ? visual.shaded_per_row
        : Array.from({ length: visual.rows }, (_, r) =>
            Math.max(0, Math.min(visual.columns, visual.shaded - r * visual.columns))
          );
      const cellW = visual.columns > 8 ? 30 : 38;
      const barH = 34;
      const barGap = 14;
      const pad = 4;
      const svgW = visual.columns * cellW + pad * 2;
      const svgH = visual.rows * barH + Math.max(0, visual.rows - 1) * barGap + pad * 2;
      return (
        <figure className="question-visual">
          <svg
            className="question-visual-grid question-visual-grid--bars"
            viewBox={`0 0 ${svgW} ${svgH}`}
            aria-hidden="true"
          >
            {rowCounts.map((count, r) => {
              const y = pad + r * (barH + barGap);
              return (
                <g key={r}>
                  {Array.from({ length: visual.columns }, (_, c) => (
                    <rect
                      key={c}
                      x={pad + c * cellW}
                      y={y}
                      width={cellW}
                      height={barH}
                      className={c < count ? 'is-shaded' : ''}
                    />
                  ))}
                  <rect
                    className="qv-bar-outline"
                    x={pad}
                    y={y}
                    width={visual.columns * cellW}
                    height={barH}
                  />
                </g>
              );
            })}
          </svg>
          <figcaption>
            {visual.rows} separate {visual.rows === 1 ? 'bar' : 'bars'}, each divided into {visual.columns} equal parts.
          </figcaption>
        </figure>
      );
    }

    const total = visual.rows * visual.columns;
    const cellSize = Math.max(visual.rows, visual.columns) > 8 ? 30 : 40;
    return (
      <figure className="question-visual">
        <svg className="question-visual-grid" viewBox={`0 0 ${visual.columns * cellSize} ${visual.rows * cellSize}`} aria-hidden="true">
          {Array.from({ length: total }, (_, index) => (
            <rect key={index} x={(index % visual.columns) * cellSize} y={Math.floor(index / visual.columns) * cellSize}
              width={cellSize} height={cellSize} className={index < visual.shaded ? 'is-shaded' : ''} />
          ))}
        </svg>
        <figcaption>A rectangle divided into {visual.rows} {visual.rows === 1 ? 'row' : 'rows'} and {visual.columns} {visual.columns === 1 ? 'column' : 'columns'}.</figcaption>
      </figure>
    );
  }
  if (visual.type === 'table') {
    return (
      <figure className="question-visual">
        <div className="question-visual-table-wrap">
          <table><thead><tr>{visual.headers.map((header, index) => <th scope="col" key={index}><MathContent>{header}</MathContent></th>)}</tr></thead>
            <tbody>{visual.rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}><MathContent>{cell}</MathContent></td>)}</tr>)}</tbody>
          </table>
        </div>
      </figure>
    );
  }
  if (visual.type === 'bar_chart') {
    const max = Math.max(1, ...visual.bars.map((bar) => bar.value));
    return (
      <figure className="question-visual">
        <figcaption><MathContent>{visual.title}</MathContent> · <MathContent>{visual.value_label}</MathContent></figcaption>
        <ul className="question-visual-bars">
          {visual.bars.map((bar) => <li key={bar.label}>
            <span><MathContent>{bar.label}</MathContent></span><span className="question-visual-bar-track" aria-hidden="true"><span style={{ width: `${bar.value / max * 100}%` }} /></span><strong>{bar.value}</strong>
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
        {visual.points.length > 0 && <ol className="question-visual-points" aria-hidden="true">{visual.points.map((point) => <li key={point.value}>{formatSvgText(point.label)}</li>)}</ol>}
      </figure>
    );
  }
  return (
    <figure className="question-visual">
      <figcaption>Sequence</figcaption>
      <ol className="question-visual-sequence">{visual.steps.map((step, index) => <li key={index}><MathContent>{step}</MathContent></li>)}</ol>
    </figure>
  );
}
