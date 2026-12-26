function ForceArrow({ x1, y1, x2, y2, label, lx, ly, anchor = 'middle' }) {
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} className="qv-line-solid" markerEnd="url(#qv-force-arrow)" />
      {label && (
        <text x={lx} y={ly} textAnchor={anchor} className="qv-label-bg" style={{ fontSize: '11px' }}>
          {label}
        </text>
      )}
    </g>
  );
}

export default function ForceDiagramVisual({ visual }) {
  const { title, variant } = visual;

  const renderContent = () => {
    if (variant === 'block_forces') {
      const { object_label: objLbl = 'Object', surface_label: surfLbl, forces = [] } = visual;
      const maxMag = Math.max(1, ...forces.map((f) => Number(f.magnitude) || 1));
      const bx = 175;
      const by = 88;
      const bw = 90;
      const bh = 62;
      const cx = bx + bw / 2;
      const cy = by + bh / 2;
      return (
        <g>
          {/* Surface & hatching */}
          <line x1="56" y1={by + bh} x2="384" y2={by + bh} className="qv-axis" />
          {Array.from({ length: 16 }, (_, i) => (
            <line key={i} x1={64 + i * 20} y1={by + bh} x2={56 + i * 20} y2={by + bh + 9} className="qv-grid-line" style={{ strokeOpacity: 0.45 }} />
          ))}
          {surfLbl && <text x={cx} y={by + bh + 26} textAnchor="middle" className="qv-tick">{surfLbl}</text>}
          {/* Block */}
          <rect x={bx} y={by} width={bw} height={bh} rx="4" className="qv-shape-fill" />
          <text x={cx} y={cy + 4} textAnchor="middle" className="qv-label-bold">{objLbl}</text>
          {/* Forces */}
          {forces.map((f, i) => {
            const len = f.magnitude ? 42 + (f.magnitude / maxMag) * 58 : 68;
            if (f.direction === 'right') {
              return <ForceArrow key={i} x1={bx + bw} y1={cy} x2={bx + bw + len} y2={cy} label={f.label} lx={bx + bw + len / 2} ly={cy - 14} />;
            }
            if (f.direction === 'left') {
              return <ForceArrow key={i} x1={bx} y1={cy} x2={bx - len} y2={cy} label={f.label} lx={bx - len / 2} ly={cy - 14} />;
            }
            if (f.direction === 'up') {
              return <ForceArrow key={i} x1={cx} y1={by} x2={cx} y2={Math.max(20, by - len)} label={f.label} lx={cx + 8} ly={Math.max(30, by - len / 2)} anchor="start" />;
            }
            return <ForceArrow key={i} x1={cx} y1={by + bh} x2={cx} y2={Math.min(204, by + bh + len * 0.65)} label={f.label} lx={cx + 8} ly={by + bh + 30} anchor="start" />;
          })}
        </g>
      );
    }

    if (variant === 'lever') {
      const { lever_class: cls, fulcrum_label: fLbl = 'Fulcrum', load_label: lLbl, effort_label: eLbl, load_arm: lArm, effort_arm: eArm } = visual;
      const beamY = 112;
      // Class 1: Load left, Fulcrum mid, Effort right
      // Class 2: Fulcrum left, Load mid, Effort right
      // Class 3: Fulcrum left, Effort mid, Load right
      const pos = cls === 1
        ? { f: 220, l: 100, e: 340 }
        : cls === 2
          ? { f: 96, l: 220, e: 340 }
          : { f: 96, e: 220, l: 340 };
      return (
        <g>
          {/* Ground */}
          <line x1="60" y1="146" x2="380" y2="146" className="qv-grid-line" style={{ strokeOpacity: 0.45 }} />
          {/* Rigid beam */}
          <line x1="76" y1={beamY} x2="364" y2={beamY} className="qv-wire" style={{ strokeWidth: 5 }} />
          {/* Fulcrum triangle */}
          <polygon points={`${pos.f},${beamY + 2} ${pos.f - 16},146 ${pos.f + 16},146`} className="qv-shaded-strong" stroke="currentColor" strokeWidth="1.75" />
          <text x={pos.f} y="166" textAnchor="middle" className="qv-label-bold" style={{ fontSize: '11px' }}>{fLbl}</text>
          {/* Load block + downward arrow */}
          <rect x={pos.l - 20} y={beamY - 34} width="40" height="30" rx="3" className="qv-shape-fill" />
          <text x={pos.l} y={beamY - 15} textAnchor="middle" className="qv-label-bold" style={{ fontSize: '11px' }}>L</text>
          <text x={pos.l} y={beamY - 42} textAnchor="middle" className="qv-label" style={{ fontSize: '11px', fontWeight: 600 }}>{lLbl}</text>
          {/* Effort arrow */}
          <ForceArrow
            x1={pos.e}
            y1={cls === 1 ? beamY - 48 : beamY + 46}
            x2={pos.e}
            y2={cls === 1 ? beamY - 4 : beamY + 6}
            label={eLbl}
            lx={pos.e}
            ly={cls === 1 ? beamY - 56 : beamY + 62}
          />
          {/* Optional arm labels */}
          {lArm && <text x={(pos.f + pos.l) / 2} y={beamY + 18} textAnchor="middle" className="qv-tick">{lArm}</text>}
          {eArm && <text x={(pos.f + pos.e) / 2} y={beamY + 18} textAnchor="middle" className="qv-tick">{eArm}</text>}
          <text x="220" y="28" textAnchor="middle" className="qv-tick">Class {cls} Lever</text>
        </g>
      );
    }

    if (variant === 'magnet') {
      const { left_poles: lp, right_poles: rp, interaction = 'neutral' } = visual;
      const poleCls = (p) => (p === 'N' ? 'qv-magnet-n' : p === 'S' ? 'qv-magnet-s' : 'qv-shaded-strong');
      const drawBar = (x, poles) => (
        <g>
          <rect x={x} y="92" width="60" height="44" className={poleCls(poles[0])} stroke="currentColor" strokeWidth="1.75" />
          <rect x={x + 60} y="92" width="60" height="44" className={poleCls(poles[1])} stroke="currentColor" strokeWidth="1.75" />
          <text x={x + 30} y="120" textAnchor="middle" className="qv-label-bold" style={{ fontSize: '15px' }}>{poles[0]}</text>
          <text x={x + 90} y="120" textAnchor="middle" className="qv-label-bold" style={{ fontSize: '15px' }}>{poles[1]}</text>
        </g>
      );
      return (
        <g>
          {drawBar(58, lp)}
          {drawBar(262, rp)}
          {interaction === 'attract' && (
            <g>
              <line x1="184" y1="102" x2="256" y2="102" className="qv-dashed-accent" />
              <line x1="184" y1="114" x2="256" y2="114" className="qv-dashed-accent" />
              <line x1="184" y1="126" x2="256" y2="126" className="qv-dashed-accent" />
              <ForceArrow x1="194" y1="74" x2="218" y2="74" label="" lx={206} ly={66} />
              <ForceArrow x1="246" y1="74" x2="222" y2="74" label="" lx={234} ly={66} />
              <text x="220" y="64" textAnchor="middle" className="qv-tick">Attract</text>
            </g>
          )}
          {interaction === 'repel' && (
            <g>
              <path d="M 184 100 Q 214 96 212 68" className="qv-dashed-accent" />
              <path d="M 256 100 Q 226 96 228 68" className="qv-dashed-accent" />
              <path d="M 184 128 Q 214 132 212 160" className="qv-dashed-accent" />
              <path d="M 256 128 Q 226 132 228 160" className="qv-dashed-accent" />
              <ForceArrow x1="168" y1="74" x2="136" y2="74" label="" lx={152} ly={66} />
              <ForceArrow x1="272" y1="74" x2="304" y2="74" label="" lx={288} ly={66} />
              <text x="220" y="58" textAnchor="middle" className="qv-tick">Repel</text>
            </g>
          )}
        </g>
      );
    }

    if (variant === 'pressure') {
      const { blocks = [] } = visual;
      const groundY = 160;
      return (
        <g>
          <line x1="48" y1={groundY} x2="392" y2={groundY} className="qv-axis" />
          {blocks.map((b, i) => {
            const cx = blocks.length === 1 ? 220 : (i === 0 ? 132 : 308);
            const ratio = b.width_ratio ?? (i === 0 ? 0.85 : 0.45);
            const bw = 40 + ratio * 76;
            const bh = 44 + (1 - ratio * 0.5) * 32;
            return (
              <g key={i}>
                <ForceArrow x1={cx} y1={groundY - bh - 40} x2={cx} y2={groundY - bh - 4} label={`F = ${b.force}`} lx={cx} ly={groundY - bh - 46} />
                <rect x={cx - bw / 2} y={groundY - bh} width={bw} height={bh} rx="3" className="qv-shape-fill" />
                <text x={cx} y={groundY - bh / 2 + 4} textAnchor="middle" className="qv-label-bold" style={{ fontSize: '11px' }}>{b.label}</text>
                <text x={cx} y={groundY + 18} textAnchor="middle" className="qv-tick">Area = {b.area}</text>
              </g>
            );
          })}
        </g>
      );
    }

    // spring
    const { mode = 'stretch', object_label: objLbl = 'Spring', force_label: fLbl } = visual;
    const isStretch = mode === 'stretch';
    const coilEnd = isStretch ? 286 : 194;
    const coils = 7;
    const step = (coilEnd - 84) / coils;
    const pts = [`60,110`, `84,110`];
    for (let i = 0; i < coils; i += 1) {
      const sx = 84 + i * step;
      pts.push(`${sx + step * 0.25},88`, `${sx + step * 0.75},132`, `${sx + step},110`);
    }
    pts.push(`${coilEnd + 20},110`);
    return (
      <g>
        {/* Fixed wall */}
        <line x1="60" y1="68" x2="60" y2="152" className="qv-axis" style={{ strokeWidth: 3 }} />
        {Array.from({ length: 8 }, (_, i) => (
          <line key={i} x1="60" y1={72 + i * 11} x2="50" y2={80 + i * 11} className="qv-grid-line" style={{ strokeOpacity: 0.55 }} />
        ))}
        {/* Coil */}
        <polyline points={pts.join(' ')} fill="none" className="qv-wire" />
        <text x={(60 + coilEnd) / 2} y="70" textAnchor="middle" className="qv-label-bold">{objLbl}</text>
        {/* Force arrow */}
        <ForceArrow
          x1={isStretch ? coilEnd + 24 : coilEnd + 88}
          y1="110"
          x2={isStretch ? coilEnd + 88 : coilEnd + 24}
          y2="110"
          label={fLbl || (isStretch ? 'Stretch' : 'Compress')}
          lx={coilEnd + 56}
          ly="96"
        />
      </g>
    );
  };

  return (
    <figure className="question-visual">
      {title && <figcaption className="question-visual-title">{title}</figcaption>}
      <svg
        className="question-visual-svg question-visual-force"
        viewBox="0 0 440 212"
        role="img"
        aria-label={title ? `Force diagram: ${title}` : `Force diagram: ${variant}`}
      >
        <defs>
          <marker id="qv-force-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" className="qv-arrow-head" />
          </marker>
        </defs>
        {renderContent()}
      </svg>
    </figure>
  );
}
