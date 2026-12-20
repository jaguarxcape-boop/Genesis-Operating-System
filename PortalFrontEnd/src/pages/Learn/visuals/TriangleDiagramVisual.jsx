import { formatSvgText } from './svgText';

export default function TriangleDiagramVisual({ visual }) {
  const {
    variant,
    right_angle_at: rightAt = 'B',
    vertices = {},
    sides = {},
    angles = {},
    height_label: heightLabel,
  } = visual;

  // Coordinates for A (top), B (bottom-left), C (bottom-right)
  let coords;
  if (variant === 'right') {
    if (rightAt === 'C') {
      coords = { A: [275, 45], B: [75, 200], C: [275, 200] };
    } else if (rightAt === 'A') {
      coords = { A: [180, 50], B: [75, 185], C: [285, 185] };
    } else {
      coords = { A: [85, 45], B: [85, 200], C: [285, 200] };
    }
  } else if (variant === 'equilateral') {
    coords = { A: [180, 42], B: [85, 206], C: [275, 206] };
  } else if (variant === 'isosceles') {
    coords = { A: [180, 38], B: [105, 205], C: [255, 205] };
  } else {
    coords = { A: [135, 44], B: [65, 205], C: [295, 205] };
  }

  const [ax, ay] = coords.A;
  const [bx, by] = coords.B;
  const [cx, cy] = coords.C;

  const vA = vertices.A || 'A';
  const vB = vertices.B || 'B';
  const vC = vertices.C || 'C';

  // Right-angle square helper
  const renderRightAngle = () => {
    if (variant !== 'right') return null;
    const s = 16;
    if (rightAt === 'C') {
      return <polyline points={`${cx - s},${cy} ${cx - s},${cy - s} ${cx},${cy - s}`} className="qv-angle-box" />;
    }
    if (rightAt === 'A') {
      return <polyline points={`${ax - 11},${ay + 14} ${ax},${ay + 25} ${ax + 11},${ay + 14}`} className="qv-angle-box" />;
    }
    return <polyline points={`${bx},${by - s} ${bx + s},${by - s} ${bx + s},${by}`} className="qv-angle-box" />;
  };

  return (
    <figure className="question-visual">
      <svg
        className="question-visual-svg question-visual-triangle"
        viewBox="0 0 360 245"
        role="img"
        aria-label={`${variant} triangle ${vA}${vB}${vC}`}
      >
        <polygon points={`${ax},${ay} ${bx},${by} ${cx},${cy}`} className="qv-shape-fill" />
        {renderRightAngle()}

        {/* Optional perpendicular altitude for non-right triangles */}
        {heightLabel && variant !== 'right' && (
          <g>
            <line x1={ax} y1={ay} x2={ax} y2={by} className="qv-dashed" />
            <polyline points={`${ax},${by - 12} ${ax + 12},${by - 12} ${ax + 12},${by}`} className="qv-angle-box" />
            <text x={ax + 8} y={(ay + by) / 2 + 4} className="qv-label">{heightLabel}</text>
          </g>
        )}

        {/* Vertex labels */}
        <text x={ax} y={ay - 12} textAnchor="middle" className="qv-label-bold">{vA}</text>
        <text x={bx - 16} y={by + 16} textAnchor="middle" className="qv-label-bold">{vB}</text>
        <text x={cx + 16} y={cy + 16} textAnchor="middle" className="qv-label-bold">{vC}</text>

        {/* Side labels */}
        {sides.AB && (
          <text x={(ax + bx) / 2 - 14} y={(ay + by) / 2} textAnchor="end" className="qv-value">{formatSvgText(sides.AB)}</text>
        )}
        {sides.BC && (
          <text x={(bx + cx) / 2} y={by + 22} textAnchor="middle" className="qv-value">{formatSvgText(sides.BC)}</text>
        )}
        {sides.AC && (
          <text x={(ax + cx) / 2 + 14} y={(ay + cy) / 2} textAnchor="start" className="qv-value">{formatSvgText(sides.AC)}</text>
        )}

        {/* Angle labels */}
        {angles.A && <text x={ax} y={ay + 30} textAnchor="middle" className="qv-angle-text">{formatSvgText(angles.A)}</text>}
        {angles.B && <text x={bx + 26} y={by - 10} textAnchor="start" className="qv-angle-text">{formatSvgText(angles.B)}</text>}
        {angles.C && <text x={cx - 28} y={cy - 10} textAnchor="end" className="qv-angle-text">{formatSvgText(angles.C)}</text>}
      </svg>
    </figure>
  );
}
