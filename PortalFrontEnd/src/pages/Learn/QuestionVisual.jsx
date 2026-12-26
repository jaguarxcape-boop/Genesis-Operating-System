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
import BarChartVisual from './visuals/BarChartVisual';
import CycleDiagramVisual from './visuals/CycleDiagramVisual';
import CircuitDiagramVisual from './visuals/CircuitDiagramVisual';
import ForceDiagramVisual from './visuals/ForceDiagramVisual';
import SolarSystemDiagramVisual from './visuals/SolarSystemDiagramVisual';
import OpticsRayDiagramVisual from './visuals/OpticsRayDiagramVisual';
import FoodWebPyramidVisual from './visuals/FoodWebPyramidVisual';
import AtomBohrDiagramVisual from './visuals/AtomBohrDiagramVisual';
import ParticleModelVisual from './visuals/ParticleModelVisual';
import LabeledDiagramVisual from './visuals/LabeledDiagramVisual';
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
  if (visual.type === 'bar_chart') return <BarChartVisual visual={visual} />;
  if (visual.type === 'cycle_diagram') return <CycleDiagramVisual visual={visual} />;
  if (visual.type === 'circuit_diagram') return <CircuitDiagramVisual visual={visual} />;
  if (visual.type === 'force_diagram') return <ForceDiagramVisual visual={visual} />;
  if (visual.type === 'solar_system_diagram') return <SolarSystemDiagramVisual visual={visual} />;
  if (visual.type === 'optics_ray_diagram') return <OpticsRayDiagramVisual visual={visual} />;
  if (visual.type === 'food_web_pyramid') return <FoodWebPyramidVisual visual={visual} />;
  if (visual.type === 'atom_bohr_diagram') return <AtomBohrDiagramVisual visual={visual} />;
  if (visual.type === 'particle_model') return <ParticleModelVisual visual={visual} />;
  if (visual.type === 'labeled_diagram') return <LabeledDiagramVisual visual={visual} />;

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
    const isWideStrip = visual.rows === 1 && visual.columns > 10;
    const cellW = isWideStrip
      ? Math.max(12, Math.floor(360 / visual.columns))
      : Math.max(visual.rows, visual.columns) > 8
        ? 30
        : 40;
    const cellH = isWideStrip ? 28 : cellW;
    return (
      <figure className="question-visual">
        <svg className="question-visual-grid" viewBox={`0 0 ${visual.columns * cellW} ${visual.rows * cellH}`} aria-hidden="true">
          {Array.from({ length: total }, (_, index) => (
            <rect key={index} x={(index % visual.columns) * cellW} y={Math.floor(index / visual.columns) * cellH}
              width={cellW} height={cellH} className={index < visual.shaded ? 'is-shaded' : ''} />
          ))}
        </svg>
        <figcaption>A rectangle divided into {visual.rows} {visual.rows === 1 ? 'row' : 'rows'} and {visual.columns} {visual.columns === 1 ? 'column' : 'columns'}.</figcaption>
      </figure>
    );
  }
  if (visual.type === 'table') {
    const hasHeaders = visual.headers.some((h) => String(h).trim().length > 0);
    return (
      <figure className="question-visual">
        {visual.title && (
          <figcaption className="question-visual-title"><MathContent>{visual.title}</MathContent></figcaption>
        )}
        <div className="question-visual-table-wrap">
          <table>
            {hasHeaders && (
              <thead><tr>{visual.headers.map((header, index) => <th scope="col" key={index}><MathContent>{header}</MathContent></th>)}</tr></thead>
            )}
            <tbody>{visual.rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}><MathContent>{cell}</MathContent></td>)}</tr>)}</tbody>
          </table>
        </div>
        {visual.footnote && (
          <figcaption className="question-visual-footnote"><MathContent>{visual.footnote}</MathContent></figcaption>
        )}
      </figure>
    );
  }
  if (visual.type === 'number_line') {
    const nSteps = Math.max(1, Math.round((visual.end - visual.start) / visual.step));
    const ticks = Array.from({ length: nSteps + 1 }, (_, index) =>
      index === nSteps ? visual.end : Number((visual.start + index * visual.step).toFixed(6)));
    const formatTick = (val) => {
      const rounded = Math.abs(val) < 1e-9 ? 0 : Number(val.toFixed(3));
      return Math.abs(rounded) >= 1000 ? rounded.toLocaleString('en-US') : String(rounded);
    };
    const maxLabelLen = Math.max(...ticks.map((t) => formatTick(t).length));
    const tickFontSize = nSteps >= 10 || (maxLabelLen >= 5 && nSteps >= 5) ? '9px' : '11px';
    const x = (value) => 42 + ((value - visual.start) / (visual.end - visual.start)) * 376;
    const sortedXs = visual.points.map((pt) => x(pt.value)).sort((a, b) => a - b);
    const labeledPoints = visual.points.filter((pt) => typeof pt.label === 'string' && pt.label.trim().length > 0);
    const rayY = visual.shading ? 48 : 65;
    return (
      <figure className="question-visual">
        <svg className="question-visual-number-line" viewBox="0 0 460 124" aria-hidden="true">
          <line x1="36" y1="65" x2="424" y2="65" />
          {ticks.map((value, idx) => <g key={`${idx}-${value}`}><line x1={x(value)} y1="59" x2={x(value)} y2="71" /><text x={x(value)} y="90" textAnchor="middle" style={{ fontSize: tickFontSize }}>{formatTick(value)}</text></g>)}
          {visual.shading === 'left' && sortedXs.length >= 1 && (
            <g>
              <line x1="28" y1={rayY} x2={sortedXs[0]} y2={rayY} className="qv-ineq-ray" />
              <polygon points={`22,${rayY} 32,${rayY - 5} 32,${rayY + 5}`} className="qv-ineq-arrow" />
            </g>
          )}
          {visual.shading === 'right' && sortedXs.length >= 1 && (
            <g>
              <line x1={sortedXs[sortedXs.length - 1]} y1={rayY} x2="432" y2={rayY} className="qv-ineq-ray" />
              <polygon points={`438,${rayY} 428,${rayY - 5} 428,${rayY + 5}`} className="qv-ineq-arrow" />
            </g>
          )}
          {visual.shading === 'between' && sortedXs.length >= 2 && (
            <line x1={sortedXs[0]} y1={rayY} x2={sortedXs[sortedXs.length - 1]} y2={rayY} className="qv-ineq-ray" />
          )}
          {visual.points.map((point, index) => {
            const px = x(point.value);
            const hasLbl = typeof point.label === 'string' && point.label.trim().length > 0;
            const lblIdx = hasLbl ? labeledPoints.indexOf(point) + 1 : null;
            return (
              <g key={`${index}-${point.value}`}>
                {visual.shading && <line x1={px} y1={rayY} x2={px} y2="65" className="qv-dashed" />}
                <circle
                  cx={px}
                  cy={rayY}
                  r={point.style ? '5.5' : '5'}
                  className={point.style === 'open' ? 'qv-point-open' : 'qv-point-closed'}
                />
                {lblIdx != null && <text x={px} y={rayY - 12} textAnchor="middle">{lblIdx}</text>}
              </g>
            );
          })}
        </svg>
        <figcaption className="question-visual-sr-only">Number line from {formatTick(visual.start)} to {formatTick(visual.end)}, in steps of {formatTick(visual.step)}.
          {visual.shading && ` Shaded ${visual.shading}.`}
          {visual.points.length > 0 && ` Points: ${visual.points.map((point) => `${point.label || point.style || 'point'} at ${formatTick(point.value)}`).join('; ')}.`}
        </figcaption>
        {labeledPoints.length > 0 && <ol className="question-visual-points" aria-hidden="true">{labeledPoints.map((point) => <li key={`${point.label}-${point.value}`}>{formatSvgText(point.label)}</li>)}</ol>}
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
