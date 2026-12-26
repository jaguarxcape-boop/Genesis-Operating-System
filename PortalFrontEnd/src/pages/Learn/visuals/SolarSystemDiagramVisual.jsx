import { useId } from 'react';

const STARS = [
  [36, 26, 1.1], [88, 18, 0.8], [142, 34, 1.3], [198, 22, 0.9], [254, 40, 1.1],
  [316, 20, 0.8], [372, 32, 1.2], [430, 24, 1.0], [458, 56, 0.8], [122, 74, 0.7],
  [394, 78, 1.1], [442, 118, 0.8], [164, 212, 1.0], [82, 198, 0.9], [344, 224, 1.2],
  [412, 208, 0.8], [268, 232, 0.9], [460, 234, 1.1], [194, 182, 0.7], [308, 66, 0.8],
];

const PLANET_PALETTES = {
  mercury: { hi: '#e2e8f0', mid: '#94a3b8', lo: '#334155', r: 6.5 },
  venus: { hi: '#fef3c7', mid: '#d9a45c', lo: '#784819', r: 8.5 },
  earth: { hi: '#7dd3fc', mid: '#2563eb', lo: '#0f295c', r: 9.5 },
  mars: { hi: '#fdba74', mid: '#c2410c', lo: '#431407', r: 8.0 },
  jupiter: { hi: '#fde68a', mid: '#b47441', lo: '#4a2511', r: 14.5 },
  saturn: { hi: '#fef9c3', mid: '#c8a96e', lo: '#57431f', r: 12.5 },
  uranus: { hi: '#cffafe', mid: '#22d3ee', lo: '#164e63', r: 10.5 },
  neptune: { hi: '#93c5fd', mid: '#2563eb', lo: '#172554', r: 10.5 },
};

function paletteForPlanet(name) {
  const key = String(name || '').trim().toLowerCase();
  for (const [planet, pal] of Object.entries(PLANET_PALETTES)) {
    if (key.includes(planet)) return { key: planet, ...pal };
  }
  return { key: 'unknown', hi: '#c7d2fe', mid: '#6366f1', lo: '#1e1b4b', r: 9.5 };
}

function SpaceBackdrop({ width, height, uid }) {
  return (
    <g>
      <defs>
        <radialGradient id={`${uid}-space`} cx="18%" cy="50%" r="85%">
          <stop offset="0%" stopColor="#1e2948" />
          <stop offset="55%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#070b14" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width={width} height={height} rx="10" fill={`url(#${uid}-space)`} className="qv-space-bg" />
      {STARS.filter(([sx, sy]) => sx < width - 8 && sy < height - 8).map(([sx, sy, sr], idx) => (
        <circle key={idx} cx={sx} cy={sy} r={sr} className="qv-space-star" opacity={0.45 + (idx % 4) * 0.14} />
      ))}
    </g>
  );
}

export default function SolarSystemDiagramVisual({ visual }) {
  const rawUid = useId();
  const uid = `ss-${rawUid.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const { title, variant, sun_label: sunLbl = 'Sun' } = visual;

  if (variant === 'day_night') {
    const { earth_label: earthLbl = 'Earth', points = [] } = visual;
    const width = 460;
    const height = 256;
    const ex = 296;
    const ey = 128;
    const r = 62;

    const dayPts = points.filter((pt) => pt.side === 'day');
    const nightPts = points.filter((pt) => pt.side !== 'day');
    const placeSidePts = (list, isDay) =>
      list.map((pt, i) => {
        const span = list.length <= 1 ? 0 : Math.min(72, (list.length - 1) * 30);
        const dy = list.length <= 1 ? 0 : -span / 2 + (i / (list.length - 1)) * span;
        const py = ey + dy;
        const maxDx = Math.sqrt(Math.max(0, r * r - dy * dy)) * 0.56;
        const px = isDay ? ex - Math.max(18, maxDx) : ex + Math.max(18, maxDx);
        return { ...pt, px, py, isDay };
      });
    const placedPoints = [...placeSidePts(dayPts, true), ...placeSidePts(nightPts, false)];

    return (
      <figure className="question-visual">
        {title && <figcaption className="question-visual-title">{title}</figcaption>}
        <svg
          className="question-visual-svg question-visual-solar"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={title ? `3D Day and night diagram: ${title}` : '3D Day and night diagram'}
        >
          <defs>
            <radialGradient id={`${uid}-corona`} cx="50%" cy="50%" r="50%">
              <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${uid}-sun`} cx="62%" cy="38%" r="65%">
              <stop offset="0%" stopColor="#fef9c3" />
              <stop offset="40%" stopColor="#fbbf24" />
              <stop offset="82%" stopColor="#ea580c" />
              <stop offset="100%" stopColor="#9a3412" />
            </radialGradient>
            <linearGradient id={`${uid}-beam`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#fde047" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#fde047" stopOpacity="0.02" />
            </linearGradient>
            <radialGradient id={`${uid}-earth`} cx="26%" cy="40%" r="72%">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="45%" stopColor="#2563eb" />
              <stop offset="78%" stopColor="#1e3a8a" />
              <stop offset="100%" stopColor="#081229" />
            </radialGradient>
            <linearGradient id={`${uid}-night`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#020617" stopOpacity="0" />
              <stop offset="44%" stopColor="#020617" stopOpacity="0.18" />
              <stop offset="54%" stopColor="#020617" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#020617" stopOpacity="0.9" />
            </linearGradient>
            <clipPath id={`${uid}-bg-clip`}>
              <rect x="0" y="0" width={width} height={height} rx="10" />
            </clipPath>
            <clipPath id={`${uid}-earth-clip`}>
              <circle cx={ex} cy={ey} r={r} />
            </clipPath>
            <marker id={`${uid}-ray`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#fde047" />
            </marker>
            <marker id={`${uid}-rot`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#e2e8f0" />
            </marker>
          </defs>

          <SpaceBackdrop width={width} height={height} uid={uid} />

          <g clipPath={`url(#${uid}-bg-clip)`}>
          {/* Sun light cone */}
          <polygon points={`76,${ey - 54} ${ex - 4},${ey - r} ${ex - 4},${ey + r} 76,${ey + 54}`} fill={`url(#${uid}-beam)`} className="qv-space-glow" />

          {/* 3D Sun + Corona */}
          <circle cx="18" cy={ey} r="84" fill={`url(#${uid}-corona)`} className="qv-space-glow" />
          <circle cx="18" cy={ey} r="60" fill={`url(#${uid}-sun)`} className="qv-sun" />
          <text x="36" y={ey + 4} textAnchor="middle" className="qv-label-bold" style={{ fontSize: '12px', fill: '#451a03' }}>
            {sunLbl}
          </text>
          </g>

          {/* Parallel rays */}
          {[ey - 38, ey, ey + 38].map((ry, i) => (
            <line key={i} x1="94" y1={ry} x2={ex - r - 12} y2={ry} stroke="#fde047" strokeWidth="1.6" strokeDasharray="5 4" markerEnd={`url(#${uid}-ray)`} />
          ))}

          {/* Tilted 3D Earth Globe */}
          <g clipPath={`url(#${uid}-earth-clip)`}>
            <circle cx={ex} cy={ey} r={r} fill={`url(#${uid}-earth)`} className="qv-shape-fill" />
            {/* Stylized continents */}
            <path d={`M ${ex - 36} ${ey - 22} Q ${ex - 16} ${ey - 36} ${ex - 6} ${ey - 12} Q ${ex - 2} ${ey + 6} ${ex - 18} ${ey + 20} Q ${ex - 34} ${ey + 8} ${ex - 36} ${ey - 22} Z`} fill="#22c55e" opacity="0.68" />
            <path d={`M ${ex + 10} ${ey - 32} Q ${ex + 38} ${ey - 28} ${ex + 44} ${ey - 6} Q ${ex + 32} ${ey + 14} ${ex + 18} ${ey + 4} Q ${ex + 4} ${ey - 12} ${ex + 10} ${ey - 32} Z`} fill="#16a34a" opacity="0.58" />
            <path d={`M ${ex + 2} ${ey + 18} Q ${ex + 26} ${ey + 22} ${ex + 20} ${ey + 46} Q ${ex - 4} ${ey + 44} ${ex + 2} ${ey + 18} Z`} fill="#15803d" opacity="0.55" />
            {/* 3D spherical latitude/longitude graticule */}
            <g transform={`rotate(-23.5 ${ex} ${ey})`} fill="none" stroke="#dbeafe" strokeOpacity="0.28" strokeWidth="1">
              <ellipse cx={ex} cy={ey} rx={r} ry="15" />
              <ellipse cx={ex} cy={ey - 28} rx={r * 0.86} ry="9" />
              <ellipse cx={ex} cy={ey + 28} rx={r * 0.86} ry="9" />
              <ellipse cx={ex} cy={ey} rx="24" ry={r} />
            </g>
            {/* Curved 3D terminator shadow */}
            <rect x={ex - r} y={ey - r} width={r * 2} height={r * 2} fill={`url(#${uid}-night)`} className="qv-shadow-umbra" style={{ opacity: 0.92 }} />
            <path d={`M ${ex} ${ey - r} A 18 ${r} 0 0 1 ${ex} ${ey + r} A ${r} ${r} 0 0 0 ${ex} ${ey - r} Z`} fill="#020617" opacity="0.48" className="qv-shadow-umbra" />
            {/* Sunlit atmospheric rim */}
            <circle cx={ex - 2} cy={ey} r={r - 1} fill="none" stroke="#bae6fd" strokeWidth="2.2" strokeOpacity="0.6" />
          </g>
          <circle cx={ex} cy={ey} r={r} fill="none" stroke="currentColor" strokeWidth="1.6" />

          {/* Tilted rotation axis + curved 3D rotation arrow */}
          <line x1={ex - 30} y1={ey + r + 14} x2={ex + 30} y2={ey - r - 18} stroke="#e2e8f0" strokeWidth="1.6" strokeDasharray="4 3" />
          <path
            d={`M ${ex + 10} ${ey - r - 14} A 22 7 0 1 1 ${ex + 36} ${ey - r - 6}`}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="1.5"
            markerEnd={`url(#${uid}-rot)`}
          />
          <text x={ex} y={ey + r + 36} textAnchor="middle" className="qv-space-label" style={{ fontSize: '12px', fontWeight: 700 }}>
            {earthLbl}
          </text>
          <text x={ex - 38} y={ey - r - 10} textAnchor="middle" className="qv-space-label" style={{ fontSize: '10.5px' }}>Day</text>
          <text x={ex + 62} y={ey - r - 4} textAnchor="middle" className="qv-space-label" style={{ fontSize: '10.5px' }}>Night</text>

          {/* Well-spaced hemisphere location markers */}
          {placedPoints.map((pt, i) => (
            <g key={i}>
              <circle cx={pt.px} cy={pt.py} r="4.8" fill={pt.isDay ? '#fef08a' : '#f8fafc'} stroke="#0f172a" strokeWidth="1.6" />
              <text
                x={pt.isDay ? pt.px - 9 : pt.px + 9}
                y={pt.py + 4}
                textAnchor={pt.isDay ? 'end' : 'start'}
                className="qv-space-label"
                style={{ fontSize: '11.5px', fontWeight: 700 }}
              >
                {pt.label}
              </text>
            </g>
          ))}
        </svg>
      </figure>
    );
  }

  // 3D Oblique Perspective Solar System Orbits
  const { planets = [] } = visual;
  const n = planets.length;
  const width = 480;
  const height = 264;
  const sunCx = n <= 4 ? 54 : 38;
  const sunCy = 136;
  const sunR = n <= 4 ? 32 : 28;
  const sorted = [...planets].sort((a, b) => (a.orbit ?? 0) - (b.orbit ?? 0));
  const minX = n <= 4 ? 132 : 102;
  const maxX = 436;

  const placed = sorted.map((p, idx) => {
    const t = n === 1 ? 0.5 : idx / (n - 1);
    const orbitRx = (minX + t * (maxX - minX)) - sunCx;
    const orbitRy = orbitRx * 0.36;
    const pal = paletteForPlanet(p.name);
    const pr = p.highlight ? Math.max(pal.r, 11.5) : (n >= 7 ? pal.r * 0.86 : pal.r);
    // Position planets along the right oblique 3D arc so orbits visibly curve around the Sun
    const theta = (idx % 2 === 0 ? -0.34 : 0.32) + (idx === n - 1 ? -0.04 : 0);
    const px = sunCx + Math.cos(theta) * orbitRx;
    const py = sunCy + Math.sin(theta) * orbitRy;
    const isTop = idx % 2 === 0;
    const lblY = isTop ? Math.max(24, py - pr - 22) : Math.min(height - 16, py + pr + 26);
    const ringRx = pr * 2.05;
    const ringRy = pr * 0.55;
    return { ...p, idx, orbitRx, orbitRy, pal, pr, px, py, isTop, lblY, ringRx, ringRy };
  });

  return (
    <figure className="question-visual">
      {title && <figcaption className="question-visual-title">{title}</figcaption>}
      <svg
        className="question-visual-svg question-visual-solar"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title ? `3D Solar system diagram: ${title}` : '3D Solar system orbits'}
      >
        <defs>
          <radialGradient id={`${uid}-corona`} cx="50%" cy="50%" r="50%">
            <stop offset="50%" stopColor="#fbbf24" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#ea580c" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-sun`} cx="60%" cy="38%" r="65%">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="45%" stopColor="#fbbf24" />
            <stop offset="85%" stopColor="#ea580c" />
            <stop offset="100%" stopColor="#9a3412" />
          </radialGradient>
          {placed.map((p) => (
            <radialGradient key={`grad-${p.idx}`} id={`${uid}-p-${p.idx}`} cx="28%" cy="36%" r="72%">
              <stop offset="0%" stopColor={p.pal.hi} />
              <stop offset="52%" stopColor={p.pal.mid} />
              <stop offset="100%" stopColor={p.pal.lo} />
            </radialGradient>
          ))}
          <clipPath id={`${uid}-bg-clip`}>
            <rect x="0" y="0" width={width} height={height} rx="10" />
          </clipPath>
          {placed.map((p) => (
            <clipPath key={`clip-${p.idx}`} id={`${uid}-pc-${p.idx}`}>
              <circle cx={p.px} cy={p.py} r={p.pr} />
            </clipPath>
          ))}
        </defs>

        <SpaceBackdrop width={width} height={height} uid={uid} />

        {/* Back/full 3D foreshortened elliptical orbits */}
        {placed.map((p) => (
          <path
            key={`orb-${p.idx}`}
            d={`M ${sunCx + p.orbitRx * 0.45} ${sunCy - p.orbitRy * 0.89} A ${p.orbitRx} ${p.orbitRy} 0 0 1 ${sunCx + p.orbitRx * 0.45} ${sunCy + p.orbitRy * 0.89}`}
            fill="none"
            className="qv-orbit-arc"
          />
        ))}

        {/* 3D Sun */}
        <g clipPath={`url(#${uid}-bg-clip)`}>
          <circle cx={sunCx} cy={sunCy} r={sunR + 22} fill={`url(#${uid}-corona)`} className="qv-space-glow" />
          <circle cx={sunCx} cy={sunCy} r={sunR} fill={`url(#${uid}-sun)`} className="qv-sun" />
          <text x={sunCx} y={sunCy + 4} textAnchor="middle" className="qv-label-bold" style={{ fontSize: '11px', fill: '#451a03' }}>
            {sunLbl}
          </text>
        </g>

        {/* 3D Planets */}
        {placed.map((p) => (
          <g key={`pl-${p.idx}`}>
            {/* Back half of 3D ring (behind sphere) */}
            {p.ring && (
              <path
                d={`M ${p.px - p.ringRx} ${p.py} A ${p.ringRx} ${p.ringRy} 0 0 1 ${p.px + p.ringRx} ${p.py}`}
                transform={`rotate(-18 ${p.px} ${p.py})`}
                fill="none"
                stroke={p.pal.key === 'uranus' ? '#bae6fd' : '#e7d5a8'}
                strokeWidth={p.pal.key === 'uranus' ? 1.8 : 3.4}
                strokeOpacity="0.65"
              />
            )}

            {/* Highlight outer halo if selected */}
            {p.highlight && (
              <circle cx={p.px} cy={p.py} r={p.pr + 5} fill="none" stroke="#38bdf8" strokeWidth="1.6" strokeDasharray="3 2" />
            )}

            {/* 3D Sphere body */}
            <g clipPath={`url(#${uid}-pc-${p.idx})`}>
              <circle cx={p.px} cy={p.py} r={p.pr} fill={`url(#${uid}-p-${p.idx})`} className="qv-shaded-accent" />
              {p.pal.key === 'jupiter' && (
                <g opacity="0.5">
                  <rect x={p.px - p.pr} y={p.py - 6} width={p.pr * 2} height="3" fill="#fef3c7" />
                  <rect x={p.px - p.pr} y={p.py + 1} width={p.pr * 2} height="3.5" fill="#92400e" />
                  <rect x={p.px - p.pr} y={p.py + 6.5} width={p.pr * 2} height="2" fill="#fde68a" />
                </g>
              )}
              {p.pal.key === 'earth' && (
                <ellipse cx={p.px - 2} cy={p.py - 2} rx={p.pr * 0.45} ry={p.pr * 0.28} fill="#22c55e" opacity="0.72" />
              )}
            </g>
            <circle cx={p.px} cy={p.py} r={p.pr} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="0.9" />

            {/* Front half of 3D ring (in front of sphere) */}
            {p.ring && (
              <path
                d={`M ${p.px + p.ringRx} ${p.py} A ${p.ringRx} ${p.ringRy} 0 0 1 ${p.px - p.ringRx} ${p.py}`}
                transform={`rotate(-18 ${p.px} ${p.py})`}
                fill="none"
                stroke={p.pal.key === 'uranus' ? '#e0f2fe' : '#f5e6bf'}
                strokeWidth={p.pal.key === 'uranus' ? 1.8 : 3.6}
                strokeOpacity="0.92"
              />
            )}

            {/* Optional 3D Moon */}
            {p.moon && (
              <g>
                <ellipse cx={p.px} cy={p.py} rx={p.pr + 9} ry={(p.pr + 9) * 0.42} fill="none" stroke="#cbd5e1" strokeWidth="0.7" strokeOpacity="0.45" />
                <circle cx={p.px + p.pr + 7} cy={p.py - 4} r="3" fill="#e2e8f0" stroke="#475569" strokeWidth="0.7" />
              </g>
            )}

            {/* Leader tick & high-contrast label */}
            <line
              x1={p.px}
              y1={p.isTop ? p.py - p.pr - 3 : p.py + p.pr + 3}
              x2={p.px}
              y2={p.isTop ? p.lblY + 5 : p.lblY - 12}
              stroke="#cbd5e1"
              strokeWidth="0.9"
              strokeOpacity="0.65"
            />
            <text
              x={p.px}
              y={p.lblY}
              textAnchor="middle"
              className="qv-space-label"
              style={{ fontSize: n >= 6 ? '10px' : '11px', fontWeight: p.highlight ? 700 : 600 }}
            >
              {p.name}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}
