import { useId } from 'react';

const GAS_PARTICLES = [
  { x: 24, y: 24, vx: 12, vy: 8 },
  { x: 74, y: 28, vx: -10, vy: 11 },
  { x: 46, y: 64, vx: 13, vy: -7 },
  { x: 86, y: 78, vx: -9, vy: -12 },
  { x: 22, y: 94, vx: 11, vy: -9 },
  { x: 64, y: 102, vx: -12, vy: 6 },
];

const LIQUID_PARTICLES = [
  [18, 102], [35, 104], [52, 100], [69, 104], [86, 101], [98, 96],
  [24, 84], [42, 87], [59, 83], [77, 86], [92, 81],
  [17, 67], [34, 70], [51, 66], [68, 70], [85, 68],
];

export default function ParticleModelVisual({ visual }) {
  const rawUid = useId();
  const uid = `pm-${rawUid.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const { title, panels = [] } = visual;
  const n = panels.length;
  const boxW = 114;
  const boxH = 118;
  const gapX = 24;
  const gapY = 38;
  const padX = 24;
  const padY = 14;
  const cols = n === 4 ? 2 : n;
  const rows = n === 4 ? 2 : 1;
  const width = padX * 2 + cols * boxW + (cols - 1) * gapX;
  const height = padY + rows * (boxH + 34) + (rows - 1) * (gapY - 12);

  return (
    <figure className="question-visual">
      {title && <figcaption className="question-visual-title">{title}</figcaption>}
      <svg
        className="question-visual-svg question-visual-particles"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title ? `Particle model: ${title}` : 'States of matter particle model'}
      >
        <defs>
          <marker id={`${uid}-arrow`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" className="qv-arrow-head" />
          </marker>
        </defs>
        {panels.map((panel, pi) => {
          const col = n === 4 ? pi % 2 : pi;
          const row = n === 4 ? Math.floor(pi / 2) : 0;
          const ox = padX + col * (boxW + gapX);
          const oy = padY + row * (boxH + gapY + 12);
          const showArrows = panel.show_motion_arrows ?? panel.state === 'gas';
          return (
            <g key={pi} transform={`translate(${ox}, ${oy})`}>
              <rect x="0" y="0" width={boxW} height={boxH} rx="6" className="qv-frame" />
              {panel.state === 'solid' &&
                Array.from({ length: 4 }, (_, r) =>
                  Array.from({ length: 4 }, (_, c) => (
                    <circle
                      key={`${r}-${c}`}
                      cx={30 + c * 18}
                      cy={42 + r * 18}
                      r="7.8"
                      className="qv-shaded-strong"
                      stroke="currentColor"
                      strokeWidth="1.4"
                    />
                  )),
                )}
              {panel.state === 'liquid' &&
                LIQUID_PARTICLES.map(([px, py], i) => (
                  <circle key={i} cx={px} cy={py} r="7" className="qv-shaded-accent" stroke="currentColor" strokeWidth="1.4" />
                ))}
              {panel.state === 'gas' &&
                GAS_PARTICLES.map((pt, i) => (
                  <g key={i}>
                    {showArrows && (
                      <line
                        x1={pt.x}
                        y1={pt.y}
                        x2={pt.x + pt.vx}
                        y2={pt.y + pt.vy}
                        className="qv-line-solid"
                        style={{ strokeWidth: 1.4 }}
                        markerEnd={`url(#${uid}-arrow)`}
                      />
                    )}
                    <circle cx={pt.x} cy={pt.y} r="6.5" className="qv-component-fill" />
                  </g>
                ))}
              <text x={boxW / 2} y={boxH + 22} textAnchor="middle" className="qv-label-bold" style={{ fontSize: '12px' }}>
                {panel.label}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
