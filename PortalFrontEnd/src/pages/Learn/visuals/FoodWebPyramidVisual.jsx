export default function FoodWebPyramidVisual({ visual }) {
  const { title, variant } = visual;

  if (variant === 'pyramid') {
    const { levels = [] } = visual;
    const n = levels.length;
    const width = 440;
    const topY = 20;
    const tierH = 44;
    const height = topY + n * tierH + 22;
    const cx = width / 2;
    const minHalf = 54;
    const maxHalf = 178;

    return (
      <figure className="question-visual">
        {title && <figcaption className="question-visual-title">{title}</figcaption>}
        <svg
          className="question-visual-svg question-visual-food-web"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={title ? `Ecological pyramid: ${title}` : 'Ecological pyramid'}
        >
          {/* Levels array is bottom-to-top; render top-to-bottom */}
          {[...levels].reverse().map((lvl, idx) => {
            const y0 = topY + idx * tierH;
            const y1 = y0 + tierH - 2;
            const t0 = idx / n;
            const t1 = (idx + 1) / n;
            const h0 = minHalf + t0 * (maxHalf - minHalf);
            const h1 = minHalf + t1 * (maxHalf - minHalf);
            const shadeCls = idx === n - 1 ? 'qv-shaded-strong' : idx % 2 === 0 ? 'qv-shaded-soft' : 'qv-shaded-accent';
            return (
              <g key={idx}>
                <polygon
                  points={`${cx - h0},${y0} ${cx + h0},${y0} ${cx + h1},${y1} ${cx - h1},${y1}`}
                  className={shadeCls}
                  stroke="currentColor"
                  strokeWidth="1.75"
                />
                <text x={cx} y={y0 + 18} textAnchor="middle" className="qv-label-bold" style={{ fontSize: '11px' }}>
                  {lvl.organism}
                </text>
                {(lvl.role || lvl.value) && (
                  <text x={cx} y={y0 + 33} textAnchor="middle" className="qv-tick" style={{ fontSize: '10px' }}>
                    {[lvl.role, lvl.value].filter(Boolean).join(' · ')}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </figure>
    );
  }

  // food_web layout: group nodes by level (0 = bottom producer -> highest = top)
  const { nodes = [], edges = [] } = visual;
  const maxLvl = Math.max(1, ...nodes.map((n) => n.level));
  const width = 440;
  const rowH = 74;
  const padY = 34;
  const height = padY * 2 + maxLvl * rowH + 30;
  const boxW = 94;
  const boxH = 34;

  const byLevel = new Map();
  nodes.forEach((node) => {
    const arr = byLevel.get(node.level) || [];
    arr.push(node);
    byLevel.set(node.level, arr);
  });

  const posMap = new Map();
  byLevel.forEach((arr, lvl) => {
    const y = height - padY - 16 - lvl * rowH;
    arr.forEach((node, i) => {
      const x = ((i + 1) / (arr.length + 1)) * width;
      posMap.set(node.id, { ...node, x, y });
    });
  });

  return (
    <figure className="question-visual">
      {title && <figcaption className="question-visual-title">{title}</figcaption>}
      <svg
        className="question-visual-svg question-visual-food-web"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title ? `Food web: ${title}` : 'Food web diagram'}
      >
        <defs>
          <marker id="qv-food-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" className="qv-arrow-head" />
          </marker>
        </defs>

        {/* Energy flow edges */}
        {edges.map(([srcId, dstId], idx) => {
          const s = posMap.get(srcId);
          const d = posMap.get(dstId);
          if (!s || !d) return null;
          const dx = d.x - s.x;
          const dy = d.y - s.y;
          const dist = Math.hypot(dx, dy) || 1;
          const x1 = s.x + (dx / dist) * 18;
          const y1 = s.y + (dy / dist) * 18;
          const x2 = d.x - (dx / dist) * 20;
          const y2 = d.y - (dy / dist) * 20;
          return (
            <line key={`e-${idx}`} x1={x1} y1={y1} x2={x2} y2={y2} className="qv-line-solid" strokeWidth="1.75" markerEnd="url(#qv-food-arrow)" />
          );
        })}

        {/* Organism boxes */}
        {nodes.map((node) => {
          const p = posMap.get(node.id);
          const isUnknown = node.label.trim() === '?';
          return (
            <g key={node.id}>
              <rect
                x={p.x - boxW / 2}
                y={p.y - boxH / 2}
                width={boxW}
                height={boxH}
                rx="8"
                className={isUnknown ? 'qv-dashed-accent' : 'qv-stage-box'}
              />
              <text x={p.x} y={p.y + 4} textAnchor="middle" className="qv-label-bold" style={{ fontSize: isUnknown ? '14px' : '11px' }}>
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
