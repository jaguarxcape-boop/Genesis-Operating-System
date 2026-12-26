import { useId } from 'react';

export default function OpticsRayDiagramVisual({ visual }) {
  const rawUid = useId();
  const uid = `opt-${rawUid.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const { title, variant } = visual;

  const renderContent = () => {
    if (variant === 'rectilinear') {
      const { aligned = true, cards = 3, source_label: srcLbl = 'Candle', eye_label: eyeLbl = 'Eye', card_labels: cLbls } = visual;
      const nCards = Math.min(4, Math.max(2, cards));
      const cy = 112;
      const xs = Array.from({ length: nCards }, (_, i) => 138 + i * (180 / Math.max(1, nCards - 1)));
      const shiftIdx = !aligned ? Math.floor(nCards / 2) : -1;
      const stopX = shiftIdx >= 0 ? xs[shiftIdx] : 374;
      return (
        <g>
          {/* Candle source */}
          <rect x="44" y={cy + 8} width="16" height="44" rx="2" className="qv-shape-fill" />
          <path d={`M 52 ${cy - 18} Q 60 ${cy - 2} 52 ${cy + 6} Q 44 ${cy - 2} 52 ${cy - 18} Z`} className="qv-sun" stroke="currentColor" strokeWidth="1.25" />
          <text x="52" y={cy + 70} textAnchor="middle" className="qv-label-bold" style={{ fontSize: '11px' }}>{srcLbl}</text>

          {/* Cards with pinholes */}
          {xs.map((cx, i) => {
            const shifted = i === shiftIdx;
            const holeY = shifted ? cy - 28 : cy;
            const lbl = cLbls?.[i] || String.fromCharCode(65 + i);
            return (
              <g key={i}>
                <rect x={cx - 4} y={cy - 54 + (shifted ? -28 : 0)} width="8" height={holeY - (cy - 54 + (shifted ? -28 : 0)) - 6} className="qv-shaded-strong" stroke="currentColor" strokeWidth="1.2" />
                <rect x={cx - 4} y={holeY + 6} width="8" height={(cy + 54 + (shifted ? -28 : 0)) - (holeY + 6)} className="qv-shaded-strong" stroke="currentColor" strokeWidth="1.2" />
                <text x={cx} y={cy + 70} textAnchor="middle" className="qv-tick">{lbl}</text>
              </g>
            );
          })}

          {/* Light ray */}
          <line x1="60" y1={cy} x2={stopX} y2={cy} className="qv-line-solid" markerEnd={`url(#${uid}-arrow)`} />

          {/* Eye on right */}
          <path d={`M 378 ${cy} Q 396 ${cy - 14} 414 ${cy} Q 396 ${cy + 14} 378 ${cy} Z`} className="qv-component-fill" />
          <circle cx="392" cy={cy} r="4.5" className="qv-arrow-head" />
          <text x="396" y={cy + 70} textAnchor="middle" className="qv-label-bold" style={{ fontSize: '11px' }}>{eyeLbl}</text>
          {!aligned && (
            <text x="220" y="24" textAnchor="middle" className="qv-tick">Card shifted — light blocked</text>
          )}
        </g>
      );
    }

    if (variant === 'pinhole_camera') {
      const { object_label: objLbl = 'Object', image_label: imgLbl = 'Inverted image', pinhole_label: phLbl = 'Pinhole', screen_label: scrLbl = 'Screen' } = visual;
      const midY = 112;
      const objX = 70;
      const boxL = 190;
      const boxR = 368;
      const holeY = midY;
      const objTopY = midY - 46;
      const objBotY = midY + 46;
      const imgBotY = holeY + ((boxR - boxL) / (boxL - objX)) * 34;
      const imgTopY = holeY - ((boxR - boxL) / (boxL - objX)) * 34;
      return (
        <g>
          {/* Object arrow upright */}
          <line x1={objX} y1={objBotY} x2={objX} y2={objTopY} className="qv-line-solid" markerEnd={`url(#${uid}-arrow)`} />
          <text x={objX} y={objBotY + 20} textAnchor="middle" className="qv-label-bold" style={{ fontSize: '11px' }}>{objLbl}</text>

          {/* Camera box */}
          <rect x={boxL} y="44" width={boxR - boxL} height="136" className="qv-frame" />
          {/* Front wall gap for pinhole */}
          <line x1={boxL} y1="44" x2={boxL} y2={holeY - 5} className="qv-wire" style={{ strokeWidth: 3 }} />
          <line x1={boxL} y1={holeY + 5} x2={boxL} y2="180" className="qv-wire" style={{ strokeWidth: 3 }} />
          <text x={boxL} y="34" textAnchor="middle" className="qv-tick">{phLbl}</text>
          <text x={boxR} y="34" textAnchor="middle" className="qv-tick">{scrLbl}</text>

          {/* Crossing rays through pinhole */}
          <line x1={objX} y1={objTopY} x2={boxR} y2={Math.min(170, imgBotY)} className="qv-dashed-accent" />
          <line x1={objX} y1={objBotY} x2={boxR} y2={Math.max(54, imgTopY)} className="qv-dashed-accent" />

          {/* Inverted image on screen */}
          <line x1={boxR - 6} y1={Math.max(56, imgTopY)} x2={boxR - 6} y2={Math.min(168, imgBotY)} className="qv-line-solid" markerEnd={`url(#${uid}-arrow)`} />
          <text x={boxR} y="200" textAnchor="middle" className="qv-label-bold" style={{ fontSize: '10px' }}>{imgLbl}</text>
        </g>
      );
    }

    if (variant === 'shadow') {
      const { source_size: srcSize = 'extended', source_label: srcLbl = 'Light source', object_label: objLbl = 'Opaque object', umbra_label: uLbl = 'Umbra', penumbra_label: pLbl = 'Penumbra' } = visual;
      const sx = 64;
      const ox = 200;
      const scrX = 374;
      const cy = 112;
      const sr = srcSize === 'point' ? 5 : 22;
      const or = 24;
      return (
        <g>
          {/* Screen */}
          <line x1={scrX} y1="24" x2={scrX} y2="200" className="qv-wire" style={{ strokeWidth: 4 }} />
          {/* Penumbra cone (extended source) */}
          {srcSize === 'extended' && (
            <g>
              <polygon points={`${ox},${cy - or} ${scrX},${cy - 86} ${scrX},${cy + 86} ${ox},${cy + or}`} className="qv-shadow-penumbra" />
              <line x1={sx} y1={cy + sr} x2={scrX} y2={cy - 86} className="qv-dashed" opacity="0.7" />
              <line x1={sx} y1={cy - sr} x2={scrX} y2={cy + 86} className="qv-dashed" opacity="0.7" />
              <text x={scrX + 6} y={cy - 54} textAnchor="start" className="qv-tick" style={{ fontSize: '10px' }}>{pLbl}</text>
            </g>
          )}
          {/* Umbra cone */}
          <polygon
            points={srcSize === 'point'
              ? `${ox},${cy - or} ${scrX},${cy - 56} ${scrX},${cy + 56} ${ox},${cy + or}`
              : `${ox},${cy - or} ${scrX},${cy - 26} ${scrX},${cy + 26} ${ox},${cy + or}`}
            className="qv-shadow-umbra"
          />
          <line x1={sx} y1={cy - sr} x2={scrX} y2={srcSize === 'point' ? cy - 56 : cy - 26} className="qv-dashed-accent" />
          <line x1={sx} y1={cy + sr} x2={scrX} y2={srcSize === 'point' ? cy + 56 : cy + 26} className="qv-dashed-accent" />

          {/* Source & obstacle */}
          <circle cx={sx} cy={cy} r={sr} className="qv-sun" stroke="currentColor" strokeWidth="1.5" />
          <rect x={ox - 7} y={cy - or} width="14" height={or * 2} rx="2" className="qv-arrow-head" />

          <text x={sx} y={cy + 58} textAnchor="middle" className="qv-label-bold" style={{ fontSize: '10px' }}>{srcLbl}</text>
          <text x={ox} y={cy + 58} textAnchor="middle" className="qv-label-bold" style={{ fontSize: '10px' }}>{objLbl}</text>
          <text x={scrX - 4} y={cy + 4} textAnchor="end" className="qv-label-bg" style={{ fontSize: '10px' }}>{uLbl}</text>
        </g>
      );
    }

    if (variant === 'eclipse') {
      const { eclipse_type: et = 'solar', sun_label: sLbl = 'Sun', middle_label: mLbl, far_label: fLbl, shadow_label: shLbl = 'Umbra' } = visual;
      const isSolar = et === 'solar';
      const defaultMid = isSolar ? 'Moon' : 'Earth';
      const defaultFar = isSolar ? 'Earth' : 'Moon';
      const sx = 54;
      const sr = 38;
      const mx = 226;
      const mr = isSolar ? 13 : 25;
      const fx = 368;
      const fr = isSolar ? 27 : 12;
      const cy = 114;
      return (
        <g>
          <defs>
            <radialGradient id={`${uid}-bg`} cx="15%" cy="50%" r="85%">
              <stop offset="0%" stopColor="#1e2948" />
              <stop offset="60%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#070b14" />
            </radialGradient>
            <radialGradient id={`${uid}-corona`} cx="50%" cy="50%" r="50%">
              <stop offset="55%" stopColor="#fbbf24" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#ea580c" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${uid}-sun`} cx="60%" cy="38%" r="68%">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="45%" stopColor="#fbbf24" />
              <stop offset="88%" stopColor="#ea580c" />
              <stop offset="100%" stopColor="#9a3412" />
            </radialGradient>
            <radialGradient id={`${uid}-earth`} cx="26%" cy="38%" r="72%">
              <stop offset="0%" stopColor="#7dd3fc" />
              <stop offset="48%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#081229" />
            </radialGradient>
            <radialGradient id={`${uid}-moon`} cx="30%" cy="38%" r="72%">
              <stop offset="0%" stopColor="#f1f5f9" />
              <stop offset="55%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#1e293b" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="440" height="220" rx="10" fill={`url(#${uid}-bg)`} className="qv-space-bg" />
          {[[132, 24], [194, 42], [296, 26], [386, 40], [156, 192], [312, 196], [412, 168]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 2 === 0 ? 1.1 : 0.8} className="qv-space-star" opacity="0.55" />
          ))}

          {/* Penumbra + Umbra volumetric cones */}
          <polygon
            points={`${mx},${cy - mr} ${fx + 26},${cy - (isSolar ? 24 : 26)} ${fx + 26},${cy + (isSolar ? 24 : 26)} ${mx},${cy + mr}`}
            className="qv-shadow-penumbra"
            style={{ fill: 'rgba(203, 213, 225, 0.14)' }}
          />
          <polygon
            points={isSolar
              ? `${mx},${cy - mr} ${fx},${cy - 4} ${fx},${cy + 4} ${mx},${cy + mr}`
              : `${mx},${cy - mr} ${fx + 24},${cy - 8} ${fx + 24},${cy + 8} ${mx},${cy + mr}`}
            className="qv-shadow-umbra"
            style={{ fill: 'rgba(2, 6, 23, 0.72)' }}
          />
          <line x1={sx} y1={cy - sr} x2={fx} y2={cy - (isSolar ? 4 : 11)} stroke="#fde047" strokeWidth="1.2" strokeDasharray="5 4" strokeOpacity="0.8" />
          <line x1={sx} y1={cy + sr} x2={fx} y2={cy + (isSolar ? 4 : 11)} stroke="#fde047" strokeWidth="1.2" strokeDasharray="5 4" strokeOpacity="0.8" />

          {/* 3D Celestial Spheres */}
          <circle cx={sx} cy={cy} r={sr + 16} fill={`url(#${uid}-corona)`} className="qv-space-glow" />
          <circle cx={sx} cy={cy} r={sr} fill={`url(#${uid}-sun)`} className="qv-sun" />
          <circle cx={mx} cy={cy} r={mr} fill={`url(#${uid}-${isSolar ? 'moon' : 'earth'})`} stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" />
          <circle cx={fx} cy={cy} r={fr} fill={`url(#${uid}-${isSolar ? 'earth' : 'moon'})`} stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" />

          <text x={sx} y={cy + 62} textAnchor="middle" className="qv-space-label" style={{ fontSize: '11px', fontWeight: 700 }}>{sLbl}</text>
          <text x={mx} y={cy + 62} textAnchor="middle" className="qv-space-label" style={{ fontSize: '11px', fontWeight: 700 }}>{mLbl || defaultMid}</text>
          <text x={fx} y={cy + 62} textAnchor="middle" className="qv-space-label" style={{ fontSize: '11px', fontWeight: 700 }}>{fLbl || defaultFar}</text>
          <text x={(mx + fx) / 2} y={cy - 24} textAnchor="middle" className="qv-space-label" style={{ fontSize: '10px', fontWeight: 600 }}>{shLbl}</text>
          <text x="220" y="22" textAnchor="middle" className="qv-space-label" style={{ fontSize: '11px', opacity: 0.85 }}>{isSolar ? 'Solar Eclipse (3D View)' : 'Lunar Eclipse (3D View)'}</text>
        </g>
      );
    }

    // refraction
    const {
      medium_1: m1 = 'Air',
      medium_2: m2 = 'Glass',
      angle_i: ai = 45,
      angle_r: ar = 28,
      angle_i_label: aiLbl,
      angle_r_label: arLbl,
      normal_label: nLbl = 'Normal',
    } = visual;
    const ox = 220;
    const oy = 112;
    const rayLen = 88;
    const radI = (ai * Math.PI) / 180;
    const radR = (ar * Math.PI) / 180;
    const ix = ox - Math.sin(radI) * rayLen;
    const iy = oy - Math.cos(radI) * rayLen;
    const rx = ox + Math.sin(radR) * rayLen;
    const ry = oy + Math.cos(radR) * rayLen;
    const arcR = 28;
    return (
      <g>
        {/* Dense medium bottom block */}
        <rect x="44" y={oy} width="352" height="94" className="qv-medium-dense" />
        {/* Boundary & Normal */}
        <line x1="44" y1={oy} x2="396" y2={oy} className="qv-axis" />
        <line x1={ox} y1="18" x2={ox} y2="206" className="qv-dashed" />
        <text x={ox + 6} y="28" textAnchor="start" className="qv-tick">{nLbl}</text>

        {/* Media labels */}
        <text x="58" y="34" textAnchor="start" className="qv-label-bold" style={{ fontSize: '11px' }}>{m1}</text>
        <text x="58" y={oy + 22} textAnchor="start" className="qv-label-bold" style={{ fontSize: '11px' }}>{m2}</text>

        {/* Incident & refracted rays */}
        <line x1={ix} y1={iy} x2={ox} y2={oy} className="qv-line-solid" markerEnd={`url(#${uid}-arrow)`} />
        <line x1={ox} y1={oy} x2={rx} y2={ry} className="qv-line-solid" markerEnd={`url(#${uid}-arrow)`} />

        {/* Angle arcs */}
        <path
          d={`M ${ox} ${oy - arcR} A ${arcR} ${arcR} 0 0 0 ${ox - Math.sin(radI) * arcR} ${oy - Math.cos(radI) * arcR}`}
          fill="none" stroke="currentColor" strokeWidth="1.4"
        />
        <text x={ox - Math.sin(radI / 2) * (arcR + 15)} y={oy - Math.cos(radI / 2) * (arcR + 12)} textAnchor="middle" className="qv-angle-text">
          {aiLbl || `${ai}°`}
        </text>
        <path
          d={`M ${ox} ${oy + arcR} A ${arcR} ${arcR} 0 0 0 ${ox + Math.sin(radR) * arcR} ${oy + Math.cos(radR) * arcR}`}
          fill="none" stroke="currentColor" strokeWidth="1.4"
        />
        <text x={ox + Math.sin(radR / 2) * (arcR + 18)} y={oy + Math.cos(radR / 2) * (arcR + 15)} textAnchor="middle" className="qv-angle-text">
          {arLbl || `${ar}°`}
        </text>
      </g>
    );
  };

  return (
    <figure className="question-visual">
      {title && <figcaption className="question-visual-title">{title}</figcaption>}
      <svg
        className="question-visual-svg question-visual-optics"
        viewBox="0 0 440 220"
        role="img"
        aria-label={title ? `Optics ray diagram: ${title}` : `Optics diagram: ${variant}`}
      >
        <defs>
          <marker id={`${uid}-arrow`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" className="qv-arrow-head" />
          </marker>
        </defs>
        {renderContent()}
      </svg>
    </figure>
  );
}
