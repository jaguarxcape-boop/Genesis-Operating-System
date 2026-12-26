function ComponentSymbol({ comp, x, y, vertical = false, flowAngle = 0 }) {
  const { kind, label, direction = 'forward' } = comp;
  const rev = direction === 'reverse';
  const lblY = vertical ? 4 : 26;
  const lblX = vertical ? 24 : 0;
  const anchor = vertical ? 'start' : 'middle';
  const isPolarized = kind === 'diode' || kind === 'led';
  const rotDeg = isPolarized ? flowAngle : (vertical ? 90 : 0);

  const drawBody = () => {
    switch (kind) {
      case 'cell':
        return (
          <g>
            <rect x="-10" y="-14" width="20" height="28" className="qv-component-mask" />
            <line x1="-5" y1="-14" x2="-5" y2="14" className="qv-wire" style={{ strokeWidth: 2.5 }} />
            <line x1="5" y1="-8" x2="5" y2="8" className="qv-wire" style={{ strokeWidth: 4 }} />
            <line x1="-22" y1="0" x2="-5" y2="0" className="qv-wire" />
            <line x1="5" y1="0" x2="22" y2="0" className="qv-wire" />
            <text x="-11" y="-16" textAnchor="middle" className="qv-tick">+</text>
            <text x="11" y="-16" textAnchor="middle" className="qv-tick">−</text>
          </g>
        );
      case 'battery':
        return (
          <g>
            <rect x="-16" y="-14" width="32" height="28" className="qv-component-mask" />
            <line x1="-12" y1="-14" x2="-12" y2="14" className="qv-wire" style={{ strokeWidth: 2.25 }} />
            <line x1="-5" y1="-8" x2="-5" y2="8" className="qv-wire" style={{ strokeWidth: 3.75 }} />
            <line x1="-5" y1="0" x2="4" y2="0" className="qv-dashed" />
            <line x1="4" y1="-14" x2="4" y2="14" className="qv-wire" style={{ strokeWidth: 2.25 }} />
            <line x1="11" y1="-8" x2="11" y2="8" className="qv-wire" style={{ strokeWidth: 3.75 }} />
            <line x1="-24" y1="0" x2="-12" y2="0" className="qv-wire" />
            <line x1="11" y1="0" x2="24" y2="0" className="qv-wire" />
            <text x="-18" y="-15" textAnchor="middle" className="qv-tick">+</text>
            <text x="17" y="-15" textAnchor="middle" className="qv-tick">−</text>
          </g>
        );
      case 'bulb':
        return (
          <g>
            <circle cx="0" cy="0" r="14" className="qv-component-fill" />
            <line x1="-9.5" y1="-9.5" x2="9.5" y2="9.5" className="qv-wire" />
            <line x1="-9.5" y1="9.5" x2="9.5" y2="-9.5" className="qv-wire" />
          </g>
        );
      case 'resistor':
        return (
          <g>
            <rect x="-20" y="-9" width="40" height="18" className="qv-component-mask" />
            <polyline points="-22,0 -16,-8 -10,8 -4,-8 2,8 8,-8 14,8 18,0 22,0" fill="none" className="qv-wire" />
          </g>
        );
      case 'switch_open':
        return (
          <g>
            <rect x="-18" y="-14" width="36" height="22" className="qv-component-mask" />
            <circle cx="-13" cy="0" r="3" className="qv-component-fill" />
            <circle cx="13" cy="0" r="3" className="qv-component-fill" />
            <line x1="-11" y1="-1" x2="10" y2="-13" className="qv-wire" />
          </g>
        );
      case 'switch_closed':
        return (
          <g>
            <rect x="-18" y="-8" width="36" height="16" className="qv-component-mask" />
            <circle cx="-13" cy="0" r="3" className="qv-component-fill" />
            <circle cx="13" cy="0" r="3" className="qv-component-fill" />
            <line x1="-10" y1="0" x2="10" y2="0" className="qv-wire" />
          </g>
        );
      case 'diode':
      case 'led':
        return (
          <g>
            <rect x="-14" y="-14" width="28" height="28" className="qv-component-mask" />
            <g transform={rev ? 'scale(-1,1)' : undefined}>
              <polygon points="-9,-10 -9,10 8,0" className="qv-component-fill" />
              <line x1="9" y1="-11" x2="9" y2="11" className="qv-wire" style={{ strokeWidth: 2.5 }} />
            </g>
            {kind === 'led' && (
              <g>
                <line x1="-2" y1="-13" x2="7" y2="-22" className="qv-wire" style={{ strokeWidth: 1.5 }} />
                <polygon points="8,-23 3,-22 7,-18" className="qv-arrow-head" />
                <line x1="5" y1="-11" x2="14" y2="-20" className="qv-wire" style={{ strokeWidth: 1.5 }} />
                <polygon points="15,-21 10,-20 14,-16" className="qv-arrow-head" />
              </g>
            )}
          </g>
        );
      case 'capacitor':
        return (
          <g>
            <rect x="-8" y="-14" width="16" height="28" className="qv-component-mask" />
            <line x1="-5" y1="-13" x2="-5" y2="13" className="qv-wire" style={{ strokeWidth: 2.5 }} />
            <line x1="5" y1="-13" x2="5" y2="13" className="qv-wire" style={{ strokeWidth: 2.5 }} />
            <line x1="-22" y1="0" x2="-5" y2="0" className="qv-wire" />
            <line x1="5" y1="0" x2="22" y2="0" className="qv-wire" />
          </g>
        );
      case 'inductor':
        return (
          <g>
            <rect x="-22" y="-10" width="44" height="20" className="qv-component-mask" />
            <path d="M -22 0 C -22 -11, -11 -11, -11 0 C -11 -11, 0 -11, 0 0 C 0 -11, 11 -11, 11 0 C 11 -11, 22 -11, 22 0" fill="none" className="qv-wire" />
          </g>
        );
      case 'ammeter':
      case 'voltmeter':
        return (
          <g>
            <circle cx="0" cy="0" r="14" className="qv-component-fill" />
            <text x="0" y="4.5" textAnchor="middle" className="qv-label-bold" style={{ fontSize: '12px' }}>
              {kind === 'ammeter' ? 'A' : 'V'}
            </text>
          </g>
        );
      default:
        return (
          <g>
            <rect x="-15" y="-12" width="30" height="24" rx="4" className="qv-component-fill" strokeDasharray="4 3" />
            <text x="0" y="5" textAnchor="middle" className="qv-label-bold" style={{ fontSize: '14px' }}>?</text>
          </g>
        );
    }
  };

  return (
    <g transform={`translate(${x}, ${y})`}>
      <g transform={rotDeg ? `rotate(${rotDeg})` : undefined}>
        {drawBody()}
      </g>
      {label && (
        <text x={lblX} y={lblY} textAnchor={anchor} className="qv-label" style={{ fontSize: '11px', fontWeight: 600 }}>
          {label}
        </text>
      )}
    </g>
  );
}

export default function CircuitDiagramVisual({ visual }) {
  const { title, topology, voltage, show_current_arrow: showCurrent, components = [], branches = [], main_components: mainComps = [] } = visual;

  if (topology === 'parallel') {
    const nBr = branches.length;
    const width = 440;
    const topY = 48;
    const branchGap = 68;
    const firstBranchY = topY + 72;
    const lastBranchY = firstBranchY + (nBr - 1) * branchGap;
    const height = lastBranchY + 56;
    const leftX = 68;
    const rightX = width - 68;

    const mainList = mainComps.length > 0 ? mainComps : [{ kind: 'battery', label: voltage || '' }];

    return (
      <figure className="question-visual">
        {title && <figcaption className="question-visual-title">{title}</figcaption>}
        <svg
          className="question-visual-svg question-visual-circuit"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={title ? `Parallel circuit: ${title}` : 'Parallel circuit diagram'}
        >
          {/* Outer rails & top main branch */}
          <polyline points={`${leftX},${lastBranchY} ${leftX},${topY} ${rightX},${topY} ${rightX},${lastBranchY}`} fill="none" className="qv-wire" />
          {showCurrent && (
            <polygon points={`${leftX + 44},${topY - 5} ${leftX + 34},${topY} ${leftX + 44},${topY + 5}`} className="qv-arrow-head" />
          )}

          {/* Main branch components */}
          {mainList.map((comp, idx) => {
            const cx = leftX + ((idx + 1) / (mainList.length + 1)) * (rightX - leftX);
            return <ComponentSymbol key={`m-${idx}`} comp={comp} x={cx} y={topY} />;
          })}

          {/* Parallel branch rungs */}
          {branches.map((br, bi) => {
            const by = firstBranchY + bi * branchGap;
            return (
              <g key={`br-${bi}`}>
                <line x1={leftX} y1={by} x2={rightX} y2={by} className="qv-wire" />
                <circle cx={leftX} cy={by} r="3.5" className="qv-arrow-head" />
                <circle cx={rightX} cy={by} r="3.5" className="qv-arrow-head" />
                {br.map((comp, ci) => {
                  const cx = leftX + ((ci + 1) / (br.length + 1)) * (rightX - leftX);
                  return <ComponentSymbol key={`b-${bi}-${ci}`} comp={comp} x={cx} y={by} />;
                })}
              </g>
            );
          })}
        </svg>
      </figure>
    );
  }

  // Series layout around a clean rectangular loop
  const width = 440;
  const height = 240;
  const lx = 68;
  const rx = width - 68;
  const ty = 56;
  const by = height - 56;
  const midX = (lx + rx) / 2;

  const placements = [];
  const n = components.length;
  if (n === 2) {
    placements.push({ comp: components[0], x: midX, y: ty, vertical: false, flowAngle: 180 });
    placements.push({ comp: components[1], x: midX, y: by, vertical: false, flowAngle: 0 });
  } else if (n === 3) {
    placements.push({ comp: components[0], x: midX, y: ty, vertical: false, flowAngle: 180 });
    placements.push({ comp: components[1], x: rx, y: (ty + by) / 2, vertical: true, flowAngle: -90 });
    placements.push({ comp: components[2], x: midX, y: by, vertical: false, flowAngle: 0 });
  } else if (n === 4) {
    placements.push({ comp: components[0], x: midX, y: ty, vertical: false, flowAngle: 180 });
    placements.push({ comp: components[1], x: rx, y: (ty + by) / 2, vertical: true, flowAngle: -90 });
    placements.push({ comp: components[2], x: midX, y: by, vertical: false, flowAngle: 0 });
    placements.push({ comp: components[3], x: lx, y: (ty + by) / 2, vertical: true, flowAngle: 90 });
  } else {
    const topCount = Math.ceil(n / 2) - (n >= 5 ? 1 : 0);
    const botCount = n - topCount - (n >= 5 ? 1 : 0);
    let cursor = 0;
    for (let i = 0; i < topCount; i += 1) {
      const cx = lx + ((i + 1) / (topCount + 1)) * (rx - lx);
      placements.push({ comp: components[cursor++], x: cx, y: ty, vertical: false, flowAngle: 180 });
    }
    placements.push({ comp: components[cursor++], x: rx, y: (ty + by) / 2, vertical: true, flowAngle: -90 });
    for (let i = 0; i < botCount; i += 1) {
      const cx = rx - ((i + 1) / (botCount + 1)) * (rx - lx);
      placements.push({ comp: components[cursor++], x: cx, y: by, vertical: false, flowAngle: 0 });
    }
  }

  return (
    <figure className="question-visual">
      {title && <figcaption className="question-visual-title">{title}</figcaption>}
      <svg
        className="question-visual-svg question-visual-circuit"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title ? `Series circuit: ${title}` : 'Series circuit diagram'}
      >
        <rect x={lx} y={ty} width={rx - lx} height={by - ty} fill="none" className="qv-wire" />
        {showCurrent && (
          <polygon points={`${lx + 36},${ty - 5} ${lx + 26},${ty} ${lx + 36},${ty + 5}`} className="qv-arrow-head" />
        )}
        {placements.map((pl, idx) => (
          <ComponentSymbol key={`s-${idx}`} comp={pl.comp} x={pl.x} y={pl.y} vertical={pl.vertical} flowAngle={pl.flowAngle} />
        ))}
        {voltage && !components.some((c) => c.label === voltage) && (
          <text x={midX} y={by + 36} textAnchor="middle" className="qv-tick">Supply: {voltage}</text>
        )}
      </svg>
    </figure>
  );
}
