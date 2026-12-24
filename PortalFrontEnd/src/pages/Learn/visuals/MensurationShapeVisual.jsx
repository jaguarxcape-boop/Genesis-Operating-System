export default function MensurationShapeVisual({ visual }) {
  const { shape, shaded = false } = visual;
  const d = visual.dimensions || {};
  const fillClass = shaded ? 'qv-shaded-accent' : 'qv-shape-fill';

  const renderShape = () => {
    switch (shape) {
      case 'rectangle':
      case 'square': {
        const w = shape === 'square' ? 140 : 210;
        const h = shape === 'square' ? 140 : 120;
        const x = (360 - w) / 2;
        const y = (230 - h) / 2;
        const lenLabel = d.length || d.side || d.base;
        const widLabel = d.width || d.breadth || d.height;
        return (
          <>
            <rect x={x} y={y} width={w} height={h} className={fillClass} />
            {lenLabel && <text x="180" y={y + h + 24} textAnchor="middle" className="qv-value">{lenLabel}</text>}
            {widLabel && shape !== 'square' && (
              <text x={x + w + 14} y={y + h / 2 + 5} textAnchor="start" className="qv-value">{widLabel}</text>
            )}
          </>
        );
      }
      case 'parallelogram': {
        const base = d.base || d.length;
        const height = d.height;
        const slant = d.slant || d.side;
        return (
          <>
            <polygon points="105,60 285,60 245,175 65,175" className={fillClass} />
            {height && (
              <>
                <line x1="105" y1="60" x2="105" y2="175" className="qv-dashed" />
                <polyline points="105,163 117,163 117,175" className="qv-angle-box" />
                <text x="114" y="122" textAnchor="start" className="qv-value">{height}</text>
              </>
            )}
            {base && <text x="155" y="198" textAnchor="middle" className="qv-value">{base}</text>}
            {slant && <text x="275" y="122" textAnchor="start" className="qv-value">{slant}</text>}
          </>
        );
      }
      case 'trapezium': {
        const top = d.top || d.a;
        const bottom = d.bottom || d.b || d.base;
        const height = d.height || d.h;
        return (
          <>
            <polygon points="115,60 245,60 295,175 65,175" className={fillClass} />
            {top && <text x="180" y="48" textAnchor="middle" className="qv-value">{top}</text>}
            {bottom && <text x="180" y="198" textAnchor="middle" className="qv-value">{bottom}</text>}
            {height && (
              <>
                <line x1="115" y1="60" x2="115" y2="175" className="qv-dashed" />
                <polyline points="115,163 127,163 127,175" className="qv-angle-box" />
                <text x="124" y="122" textAnchor="start" className="qv-value">{height}</text>
              </>
            )}
          </>
        );
      }
      case 'circle': {
        const cx = 180;
        const cy = 115;
        const r = 78;
        const hasDiameter = Boolean(d.diameter);
        const label = d.radius || d.diameter || d.r || d.d;
        const showCenter = Boolean(label || d.center);
        return (
          <>
            <circle cx={cx} cy={cy} r={r} className={fillClass} />
            {showCenter && <circle cx={cx} cy={cy} r="3.5" className="qv-point" />}
            {d.center && <text x={cx - 10} y={cy - 8} className="qv-label-bold">{d.center}</text>}
            {label && (hasDiameter ? (
              <line x1={cx - r} y1={cy} x2={cx + r} y2={cy} className="qv-shape-stroke" />
            ) : (
              <line x1={cx} y1={cy} x2={cx + r} y2={cy} className="qv-shape-stroke" />
            ))}
            {label && (
              <text x={hasDiameter ? cx : cx + r / 2} y={cy - 10} textAnchor="middle" className="qv-value">
                {label}
              </text>
            )}
          </>
        );
      }
      case 'sector': {
        const cx = 160;
        const cy = 165;
        const r = 105;
        const rad = (70 * Math.PI) / 180;
        const x2 = cx + r * Math.cos(rad);
        const y2 = cy - r * Math.sin(rad);
        return (
          <>
            <path
              d={`M ${cx} ${cy} L ${cx + r} ${cy} A ${r} ${r} 0 0 0 ${x2} ${y2} Z`}
              className={shaded ? 'qv-shaded-accent' : 'qv-shape-fill'}
            />
            <path d={`M ${cx + 28} ${cy} A 28 28 0 0 0 ${cx + 28 * Math.cos(rad)} ${cy - 28 * Math.sin(rad)}`} className="qv-angle-box" />
            {d.angle && <text x={cx + 42} y={cy - 18} className="qv-angle-text">{d.angle}</text>}
            {(d.radius || d.r) && (
              <text x={cx + r / 2} y={cy + 22} textAnchor="middle" className="qv-value">{d.radius || d.r}</text>
            )}
          </>
        );
      }
      case 'cube':
      case 'cuboid': {
        const w = shape === 'cube' ? 115 : 155;
        const h = shape === 'cube' ? 115 : 100;
        const dx = 48;
        const dy = -34;
        const x0 = 85;
        const y0 = 75;
        const lenLabel = d.length || d.side || d.l;
        const widLabel = d.width || d.breadth || d.w;
        const hgtLabel = d.height || d.h;
        return (
          <>
            {/* Hidden back edges */}
            <line x1={x0} y1={y0 + h} x2={x0 + dx} y2={y0 + h + dy} className="qv-dashed" />
            <line x1={x0 + dx} y1={y0 + h + dy} x2={x0 + w + dx} y2={y0 + h + dy} className="qv-dashed" />
            <line x1={x0 + dx} y1={y0 + dy} x2={x0 + dx} y2={y0 + h + dy} className="qv-dashed" />
            {/* Front, top, right faces */}
            <polygon points={`${x0},${y0} ${x0 + dx},${y0 + dy} ${x0 + w + dx},${y0 + dy} ${x0 + w},${y0}`} className="qv-face-top" />
            <polygon points={`${x0 + w},${y0} ${x0 + w + dx},${y0 + dy} ${x0 + w + dx},${y0 + h + dy} ${x0 + w},${y0 + h}`} className="qv-face-side" />
            <rect x={x0} y={y0} width={w} height={h} className="qv-face-front" />
            {lenLabel && <text x={x0 + w / 2} y={y0 + h + 22} textAnchor="middle" className="qv-value">{lenLabel}</text>}
            {widLabel && shape !== 'cube' && (
              <text x={x0 + w + dx / 2 + 16} y={y0 + h + dy / 2 + 12} textAnchor="start" className="qv-value">{widLabel}</text>
            )}
            {hgtLabel && shape !== 'cube' && (
              <text x={x0 - 12} y={y0 + h / 2 + 4} textAnchor="end" className="qv-value">{hgtLabel}</text>
            )}
          </>
        );
      }
      case 'cylinder': {
        const cx = 180;
        const rx = 64;
        const ry = 20;
        const topY = 58;
        const botY = 178;
        const rLabel = d.radius || d.diameter || d.r || d.d;
        const hLabel = d.height || d.h;
        return (
          <>
            {/* Body */}
            <path d={`M ${cx - rx} ${topY} L ${cx - rx} ${botY} A ${rx} ${ry} 0 0 0 ${cx + rx} ${botY} L ${cx + rx} ${topY}`} className="qv-face-front" />
            {/* Hidden back arc of bottom base */}
            <path d={`M ${cx - rx} ${botY} A ${rx} ${ry} 0 0 1 ${cx + rx} ${botY}`} className="qv-dashed" />
            {/* Top ellipse */}
            <ellipse cx={cx} cy={topY} rx={rx} ry={ry} className="qv-face-top" />
            {/* Radius/diameter line */}
            {rLabel && (
              <>
                <circle cx={cx} cy={topY} r="3" className="qv-point" />
                <line
                  x1={d.diameter ? cx - rx : cx}
                  y1={topY}
                  x2={cx + rx}
                  y2={topY}
                  className="qv-shape-stroke"
                />
                <text x={d.diameter ? cx : cx + rx / 2} y={topY - 8} textAnchor="middle" className="qv-value">{rLabel}</text>
              </>
            )}
            {hLabel && (
              <text x={cx + rx + 14} y={(topY + botY) / 2 + 4} textAnchor="start" className="qv-value">{hLabel}</text>
            )}
          </>
        );
      }
      case 'cone': {
        const cx = 180;
        const topY = 38;
        const botY = 182;
        const rx = 74;
        const ry = 22;
        const rLabel = d.radius || d.diameter || d.r || d.d;
        const hLabel = d.height || d.h;
        const sLabel = d.slant || d.l;
        return (
          <>
            <path d={`M ${cx} ${topY} L ${cx - rx} ${botY} A ${rx} ${ry} 0 0 0 ${cx + rx} ${botY} Z`} className="qv-face-front" />
            <path d={`M ${cx - rx} ${botY} A ${rx} ${ry} 0 0 1 ${cx + rx} ${botY}`} className="qv-dashed" />
            {hLabel && (
              <>
                <line x1={cx} y1={topY} x2={cx} y2={botY} className="qv-dashed" />
                <polyline points={`${cx},${botY - 12} ${cx + 12},${botY - 12} ${cx + 12},${botY}`} className="qv-angle-box" />
                <text x={cx - 10} y={(topY + botY) / 2 + 6} textAnchor="end" className="qv-value">{hLabel}</text>
              </>
            )}
            {rLabel && (
              <>
                <circle cx={cx} cy={botY} r="3" className="qv-point" />
                <line x1={d.diameter ? cx - rx : cx} y1={botY} x2={cx + rx} y2={botY} className="qv-shape-stroke" />
                <text x={d.diameter ? cx : cx + rx / 2} y={botY + 34} textAnchor="middle" className="qv-value">{rLabel}</text>
              </>
            )}
            {sLabel && (
              <text x={cx + rx / 2 + 16} y={(topY + botY) / 2} textAnchor="start" className="qv-value">{sLabel}</text>
            )}
          </>
        );
      }
      case 'triangular_prism': {
        const baseLabel = d.base || d.b;
        const thLabel = d.triangle_height || d.height || d.h;
        const lenLabel = d.length || d.l;
        return (
          <>
            {/* Back triangle & hidden bottom-left to back edge */}
            <line x1="150" y1="55" x2="150" y2="145" className="qv-dashed" />
            <line x1="80" y1="185" x2="150" y2="145" className="qv-dashed" />
            <line x1="150" y1="145" x2="285" y2="145" className="qv-dashed" />
            {/* Visible top & side faces */}
            <polygon points="145,82 215,42 285,145 215,185" className="qv-face-side" />
            {/* Front triangle */}
            <polygon points="145,82 80,185 215,185" className="qv-face-front" />
            <line x1="145" y1="82" x2="215" y2="42" className="qv-shape-stroke" />
            {thLabel && (
              <>
                <line x1="145" y1="82" x2="145" y2="185" className="qv-dashed" />
                <text x="152" y="145" className="qv-value">{thLabel}</text>
              </>
            )}
            {baseLabel && <text x="148" y="206" textAnchor="middle" className="qv-value">{baseLabel}</text>}
            {lenLabel && <text x="262" y="176" textAnchor="start" className="qv-value">{lenLabel}</text>}
          </>
        );
      }
      case 'sphere': {
        const cx = 180;
        const cy = 115;
        const r = 74;
        const label = d.radius || d.diameter || d.r || d.d;
        return (
          <>
            <circle cx={cx} cy={cy} r={r} className="qv-face-front" />
            <path d={`M ${cx - r} ${cy} A ${r} 22 0 0 0 ${cx + r} ${cy}`} className="qv-shape-stroke" fill="none" />
            <path d={`M ${cx - r} ${cy} A ${r} 22 0 0 1 ${cx + r} ${cy}`} className="qv-dashed" fill="none" />
            {label && <circle cx={cx} cy={cy} r="3" className="qv-point" />}
            {label && (
              <>
                <line x1={d.diameter ? cx - r : cx} y1={cy} x2={cx + r} y2={cy} className="qv-shape-stroke" />
                <text x={d.diameter ? cx : cx + r / 2} y={cy - 10} textAnchor="middle" className="qv-value">{label}</text>
              </>
            )}
          </>
        );
      }
      default:
        return null;
    }
  };

  return (
    <figure className="question-visual">
      <svg
        className="question-visual-svg question-visual-mensuration"
        viewBox="0 0 360 230"
        role="img"
        aria-label={`${shape.replace('_', ' ')} diagram`}
      >
        {renderShape()}
      </svg>
    </figure>
  );
}
