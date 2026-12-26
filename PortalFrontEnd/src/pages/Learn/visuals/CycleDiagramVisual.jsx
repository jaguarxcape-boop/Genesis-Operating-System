function wrapShort(text, maxChars = 14) {
  const s = String(text || '').trim();
  if (s.length <= maxChars) return [s];
  const words = s.split(/\s+/);
  if (words.length >= 2) {
    let l1 = '';
    let i = 0;
    while (i < words.length) {
      const next = l1 ? `${l1} ${words[i]}` : words[i];
      if (next.length > maxChars && l1) break;
      l1 = next;
      i += 1;
    }
    const l2 = words.slice(i).join(' ');
    if (l2) return [l1, l2.length > maxChars + 4 ? `${l2.slice(0, maxChars + 2)}…` : l2];
  }
  const mid = Math.ceil(s.length / 2);
  return [s.slice(0, mid), s.slice(mid)];
}

export default function CycleDiagramVisual({ visual }) {
  const { title, center_label: centerLabel, stages } = visual;
  const n = stages.length;
  const width = 440;
  const height = 320;
  const cx = width / 2;
  const cy = height / 2 + 2;
  const rx = n >= 5 ? 132 : 124;
  const ry = n >= 5 ? 104 : 96;
  const boxW = n >= 5 ? 102 : 112;
  const boxH = 42;

  const nodes = stages.map((st, idx) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
    return {
      ...st,
      angle,
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
    };
  });

  return (
    <figure className="question-visual">
      {title && <figcaption className="question-visual-title">{title}</figcaption>}
      <svg
        className="question-visual-svg question-visual-cycle"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title ? `Cycle diagram: ${title}` : 'Cycle diagram'}
      >
        <defs>
          <marker id="qv-cycle-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" className="qv-arrow-head" />
          </marker>
        </defs>

        {/* Subtle guide ring */}
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} className="qv-dashed" opacity="0.35" />

        {/* Clockwise curved arrows between stages */}
        {nodes.map((src, i) => {
          const dst = nodes[(i + 1) % n];
          const midA = src.angle + Math.PI / n;
          const startA = src.angle + 0.34;
          const endA = (i === n - 1 ? dst.angle + 2 * Math.PI : dst.angle) - 0.34;
          const x1 = cx + Math.cos(startA) * rx;
          const y1 = cy + Math.sin(startA) * ry;
          const x2 = cx + Math.cos(endA) * rx;
          const y2 = cy + Math.sin(endA) * ry;
          const qx = cx + Math.cos(midA) * (rx + 18);
          const qy = cy + Math.sin(midA) * (ry + 18);
          const lx = cx + Math.cos(midA) * (rx + 28);
          const ly = cy + Math.sin(midA) * (ry + 24);
          return (
            <g key={`arc-${i}`}>
              <path
                d={`M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${qx.toFixed(1)} ${qy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`}
                className="qv-line-solid"
                fill="none"
                markerEnd="url(#qv-cycle-arrow)"
              />
              {src.arrow_label && (
                <text x={lx} y={ly + 3} textAnchor="middle" className="qv-label-bg" style={{ fontSize: '10px' }}>
                  {src.arrow_label}
                </text>
              )}
            </g>
          );
        })}

        {/* Optional centre label */}
        {centerLabel && (
          <text x={cx} y={cy} textAnchor="middle" className="qv-label-bold" style={{ fontSize: '11px' }}>
            {wrapShort(centerLabel, 16).map((line, li, arr) => (
              <tspan key={li} x={cx} dy={li === 0 ? (arr.length > 1 ? -4 : 4) : 14}>{line}</tspan>
            ))}
          </text>
        )}

        {/* Stage boxes */}
        {nodes.map((node, i) => {
          const lines = wrapShort(node.label, n >= 5 ? 12 : 14);
          const isUnknown = node.label.trim() === '?';
          return (
            <g key={`st-${i}`}>
              <rect
                x={node.x - boxW / 2}
                y={node.y - boxH / 2}
                width={boxW}
                height={boxH}
                rx="8"
                className={isUnknown ? 'qv-dashed-accent' : 'qv-stage-box'}
              />
              <text
                x={node.x}
                y={node.y + 4}
                textAnchor="middle"
                className={isUnknown ? 'qv-label-bold' : 'qv-label'}
                style={{ fontSize: isUnknown ? '16px' : '11px', fontWeight: isUnknown ? 700 : 600 }}
              >
                {lines.map((line, li) => (
                  <tspan key={li} x={node.x} dy={li === 0 ? (lines.length > 1 ? -6 : 0) : 13}>{line}</tspan>
                ))}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
