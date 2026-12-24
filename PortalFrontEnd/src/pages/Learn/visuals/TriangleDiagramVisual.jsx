import { formatSvgText } from './svgText';

function getTriangleCoords(variant, rightAt) {
  if (variant === 'right') {
    if (rightAt === 'C') {
      return { A: [275, 45], B: [75, 200], C: [275, 200] };
    }
    if (rightAt === 'A') {
      return { A: [180, 50], B: [75, 185], C: [285, 185] };
    }
    return { A: [85, 45], B: [85, 200], C: [285, 200] };
  }
  if (variant === 'equilateral') {
    return { A: [180, 42], B: [85, 206], C: [275, 206] };
  }
  if (variant === 'isosceles') {
    return { A: [180, 38], B: [105, 205], C: [255, 205] };
  }
  return { A: [135, 44], B: [65, 205], C: [295, 205] };
}

function TriangleShape({
  variant,
  rightAt = 'B',
  vertices = {},
  sides = {},
  angles = {},
  heightLabel,
  showVerticesProp,
  defaultVertices = { A: 'A', B: 'B', C: 'C' },
}) {
  const coords = getTriangleCoords(variant, rightAt);
  const [ax, ay] = coords.A;
  const [bx, by] = coords.B;
  const [cx, cy] = coords.C;

  const vA = vertices.A || defaultVertices.A;
  const vB = vertices.B || defaultVertices.B;
  const vC = vertices.C || defaultVertices.C;
  const hasExplicitLabels =
    Object.keys(vertices).length > 0 ||
    Object.keys(sides).length > 0 ||
    Object.keys(angles).length > 0 ||
    Boolean(heightLabel);
  const showVertices = showVerticesProp ?? hasExplicitLabels;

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
    <g>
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
      {showVertices && (
        <>
          <text x={ax} y={ay - 12} textAnchor="middle" className="qv-label-bold">{vA}</text>
          <text x={bx - 16} y={by + 16} textAnchor="middle" className="qv-label-bold">{vB}</text>
          <text x={cx + 16} y={cy + 16} textAnchor="middle" className="qv-label-bold">{vC}</text>
        </>
      )}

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
    </g>
  );
}

export default function TriangleDiagramVisual({ visual }) {
  const {
    variant,
    right_angle_at: rightAt = 'B',
    vertices = {},
    sides = {},
    angles = {},
    height_label: heightLabel,
    show_vertices: showVerticesProp,
    second_triangle: secondTriangle,
  } = visual;

  const hasDual = Boolean(secondTriangle && typeof secondTriangle === 'object');
  const vA = vertices.A || 'A';
  const vB = vertices.B || 'B';
  const vC = vertices.C || 'C';
  const hasExplicitLabels =
    Object.keys(vertices).length > 0 ||
    Object.keys(sides).length > 0 ||
    Object.keys(angles).length > 0 ||
    Boolean(heightLabel);
  const showVertices = showVerticesProp ?? hasExplicitLabels;

  if (!hasDual) {
    const showScaleNote = variant === 'scalene' && Object.keys(sides).length > 0;
    return (
      <figure className="question-visual">
        <svg
          className="question-visual-svg question-visual-triangle"
          viewBox="0 0 360 245"
          role="img"
          aria-label={showVertices ? `${variant} triangle ${vA}${vB}${vC}` : `${variant} triangle`}
        >
          <TriangleShape
            variant={variant}
            rightAt={rightAt}
            vertices={vertices}
            sides={sides}
            angles={angles}
            heightLabel={heightLabel}
            showVerticesProp={showVerticesProp}
          />
        </svg>
        {showScaleNote && (
          <figcaption className="qv-scale-note">Not drawn to scale</figcaption>
        )}
      </figure>
    );
  }

  const sVariant = secondTriangle.variant || variant;
  const sRightAt = secondTriangle.right_angle_at || rightAt;
  const sVertices = secondTriangle.vertices || {};
  const sSides = secondTriangle.sides || {};
  const sAngles = secondTriangle.angles || {};
  const sHeightLabel = secondTriangle.height_label;
  const svA = sVertices.A || 'D';
  const svB = sVertices.B || 'E';
  const svC = sVertices.C || 'F';

  // Fit both triangles cleanly inside 640x255 with subtle relative scaling.
  const rawScale = typeof secondTriangle.scale === 'number' ? secondTriangle.scale : 1.22;
  const leftScale = rawScale > 1.05 ? 0.78 : rawScale < 0.95 ? 0.94 : 0.85;
  const rightScale = Math.max(0.68, Math.min(0.98, leftScale * rawScale));
  const baselineY = 205;

  const ariaLabel = showVertices
    ? `${variant} triangle ${vA}${vB}${vC} and ${sVariant} triangle ${svA}${svB}${svC}`
    : `Pair of ${variant} triangles`;

  return (
    <figure className="question-visual">
      <svg
        className="question-visual-svg question-visual-triangle question-visual-triangle-dual"
        viewBox="0 0 640 255"
        role="img"
        aria-label={ariaLabel}
      >
        <g transform={`translate(${155 - 180 * leftScale}, ${baselineY - 205 * leftScale}) scale(${leftScale})`}>
          <TriangleShape
            variant={variant}
            rightAt={rightAt}
            vertices={vertices}
            sides={sides}
            angles={angles}
            heightLabel={heightLabel}
            showVerticesProp={showVerticesProp}
          />
        </g>
        <g transform={`translate(${475 - 180 * rightScale}, ${baselineY - 205 * rightScale}) scale(${rightScale})`}>
          <TriangleShape
            variant={sVariant}
            rightAt={sRightAt}
            vertices={sVertices}
            sides={sSides}
            angles={sAngles}
            heightLabel={sHeightLabel}
            showVerticesProp={secondTriangle.show_vertices ?? showVerticesProp}
            defaultVertices={{ A: 'D', B: 'E', C: 'F' }}
          />
        </g>
      </svg>
      <figcaption className="qv-scale-note">Not drawn to scale</figcaption>
    </figure>
  );
}
