function SingleAtomSvg({ cx, cy, nucleusLabel, shells, maxR = 104, cross = false, charge = null }) {
  const nucR = Math.max(20, Math.min(26, maxR * 0.28));
  const nShells = shells.length;
  const ringGap = (maxR - nucR - 6) / Math.max(1, nShells);

  return (
    <g>
      {shells.map((count, sIdx) => {
        const r = nucR + (sIdx + 1) * ringGap;
        const dots = Array.from({ length: count }, (_, ei) => {
          const angle = -Math.PI / 2 + (ei * 2 * Math.PI) / count;
          return { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
        });
        return (
          <g key={`sh-${sIdx}`}>
            <circle cx={cx} cy={cy} r={r} className="qv-circle-outline" opacity="0.7" />
            {dots.map((pt, ei) => (
              cross ? (
                <g key={`e-${ei}`} transform={`translate(${pt.x}, ${pt.y})`}>
                  <line x1="-3.5" y1="-3.5" x2="3.5" y2="3.5" className="qv-electron-cross" />
                  <line x1="3.5" y1="-3.5" x2="-3.5" y2="3.5" className="qv-electron-cross" />
                </g>
              ) : (
                <circle key={`e-${ei}`} cx={pt.x} cy={pt.y} r="3.8" className="qv-electron" />
              )
            ))}
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r={nucR} className="qv-nucleus" stroke="currentColor" strokeWidth="1.75" />
      <text x={cx} y={cy + 4} textAnchor="middle" className="qv-label-bold" style={{ fontSize: nucleusLabel.length > 6 ? '9.5px' : '11px' }}>
        {nucleusLabel}
      </text>
      {charge && (
        <g>
          <path d={`M ${cx - maxR - 8} ${cy - maxR} L ${cx - maxR - 14} ${cy - maxR} L ${cx - maxR - 14} ${cy + maxR} L ${cx - maxR - 8} ${cy + maxR}`} fill="none" stroke="currentColor" strokeWidth="1.75" />
          <path d={`M ${cx + maxR + 8} ${cy - maxR} L ${cx + maxR + 14} ${cy - maxR} L ${cx + maxR + 14} ${cy + maxR} L ${cx + maxR + 8} ${cy + maxR}`} fill="none" stroke="currentColor" strokeWidth="1.75" />
          <text x={cx + maxR + 20} y={cy - maxR + 10} textAnchor="start" className="qv-label-bold" style={{ fontSize: '13px' }}>{charge}</text>
        </g>
      )}
    </g>
  );
}

export default function AtomBohrDiagramVisual({ visual }) {
  const { title, variant } = visual;

  if (variant === 'bond_pair') {
    const { bond_type: bondType, atoms = [], transfer_count: transferCount = 1, shared_pairs: sharedPairs = 1 } = visual;
    const isCov = bondType === 'covalent';
    const [a0, a1] = atoms;
    const cy = 128;
    const lx = isCov ? 158 : 122;
    const rx = isCov ? 282 : 318;
    const maxR = 78;

    return (
      <figure className="question-visual">
        {title && <figcaption className="question-visual-title">{title}</figcaption>}
        <svg
          className="question-visual-svg question-visual-atom"
          viewBox="0 0 440 248"
          role="img"
          aria-label={title ? `Bonding diagram: ${title}` : `${bondType} bonding diagram`}
        >
          <defs>
            <marker id="qv-bond-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" className="qv-arrow-head" />
            </marker>
          </defs>
          <SingleAtomSvg cx={lx} cy={cy} nucleusLabel={a0.nucleus_label} shells={a0.shells} maxR={maxR} cross={false} />
          <SingleAtomSvg cx={rx} cy={cy} nucleusLabel={a1.nucleus_label} shells={a1.shells} maxR={maxR} cross />
          {!isCov && (
            <g>
              <path
                d={`M ${lx + maxR - 6} ${cy - 22} Q 220 26 ${rx - maxR + 6} ${cy - 22}`}
                fill="none"
                className="qv-dashed-accent"
                markerEnd="url(#qv-bond-arrow)"
              />
              <text x="220" y="34" textAnchor="middle" className="qv-tick">
                {transferCount} e⁻ transferred (ionic)
              </text>
            </g>
          )}
          {isCov && (
            <g>
              <rect x="206" y={cy - sharedPairs * 11 - 4} width="28" height={sharedPairs * 22 + 8} rx="8" className="qv-shaded-soft" stroke="none" />
              <text x="220" y="28" textAnchor="middle" className="qv-tick">
                {sharedPairs} shared {sharedPairs === 1 ? 'pair' : 'pairs'} (covalent)
              </text>
            </g>
          )}
          <text x={lx} y="232" textAnchor="middle" className="qv-tick">Config: {a0.shells.join(', ')}</text>
          <text x={rx} y="232" textAnchor="middle" className="qv-tick">Config: {a1.shells.join(', ')}</text>
        </svg>
      </figure>
    );
  }

  const { nucleus_label: nucLbl, shells = [], charge = null, show_legend: showLegend = false } = visual;
  return (
    <figure className="question-visual">
      {title && <figcaption className="question-visual-title">{title}</figcaption>}
      <svg
        className="question-visual-svg question-visual-atom"
        viewBox="0 0 360 250"
        role="img"
        aria-label={title ? `Bohr atom diagram: ${title}` : `Bohr model of ${nucLbl}`}
      >
        <SingleAtomSvg cx={180} cy={120} nucleusLabel={nucLbl} shells={shells} maxR={96} charge={charge} />
        <text x="180" y="238" textAnchor="middle" className="qv-tick">
          Electron configuration: {shells.join(', ')}
        </text>
      </svg>
      {showLegend && (
        <figcaption className="qv-scale-note">Dots (●) represent electrons orbiting the nucleus.</figcaption>
      )}
    </figure>
  );
}
