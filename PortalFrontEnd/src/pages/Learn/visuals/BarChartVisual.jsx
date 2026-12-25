import MathContent from '../MathContent';

function computeNiceAxis(maxVal) {
  const safeMax = Math.max(1e-6, maxVal);
  if (safeMax <= 1) {
    const step = safeMax <= 0.25 ? 0.05 : safeMax <= 0.5 ? 0.1 : 0.2;
    return { axisMax: Math.ceil(safeMax / step) * step, step };
  }
  const rawStep = safeMax / 5;
  const pow = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / pow;
  const mult = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = mult * pow;
  const axisMax = Math.ceil(safeMax / step) * step;
  return { axisMax, step };
}

function formatTick(v) {
  const cleaned = Math.abs(v) < 1e-9 ? 0 : Math.round(v * 1000) / 1000;
  return Math.abs(cleaned) >= 1000 ? cleaned.toLocaleString('en-US') : String(cleaned);
}

function formatBarVal(v) {
  const cleaned = Math.abs(v) < 1e-9 ? 0 : Number(Number(v).toFixed(4));
  return Math.abs(cleaned) >= 1000 ? cleaned.toLocaleString('en-US') : String(cleaned);
}

function wrapLabel(label, maxChars) {
  const text = String(label || '').trim();
  if (text.length <= maxChars) return [text];
  const words = text.split(/\s+/);
  if (words.length >= 2) {
    let line1 = '';
    let idx = 0;
    while (idx < words.length) {
      const next = line1 ? `${line1} ${words[idx]}` : words[idx];
      if (next.length > maxChars && line1) break;
      line1 = next;
      idx += 1;
    }
    const line2 = words.slice(idx).join(' ');
    if (line2) {
      return [line1, line2.length > maxChars + 2 ? `${line2.slice(0, maxChars)}…` : line2];
    }
  }
  const mid = Math.ceil(text.length / 2);
  const tail = text.slice(mid);
  return [text.slice(0, mid), tail.length > maxChars + 2 ? `${tail.slice(0, maxChars)}…` : tail];
}

export default function BarChartVisual({ visual }) {
  const { title, value_label: valueLabel, bars = [], legend } = visual;

  const isGrouped = bars.some((b) => typeof b.group === 'string' && b.group.trim().length > 0);
  const categories = [];
  const catSeen = new Set();
  const groupKeys = [];
  const groupMap = new Map();

  for (const bar of bars) {
    const lKey = bar.label.trim().toLowerCase();
    if (!catSeen.has(lKey)) {
      catSeen.add(lKey);
      categories.push({ key: lKey, label: bar.label });
    }
    if (isGrouped) {
      const gKey = bar.group.trim().toLowerCase();
      if (!groupMap.has(gKey)) {
        groupKeys.push(gKey);
        groupMap.set(gKey, bar.group);
      }
    }
  }

  const orderedGroups = isGrouped
    ? (Array.isArray(legend) && legend.length === groupKeys.length
        ? legend.map((item) => {
            const k = item.trim().toLowerCase();
            return groupMap.has(k) ? { key: k, label: item } : null;
          })
        : []).every(Boolean) && Array.isArray(legend) && legend.length === groupKeys.length
      ? legend.map((item) => ({ key: item.trim().toLowerCase(), label: item }))
      : groupKeys.map((k) => ({ key: k, label: groupMap.get(k) }))
    : [{ key: null, label: null }];

  const valueLookup = new Map();
  let rawMax = 0;
  for (const bar of bars) {
    if (bar.value > rawMax) rawMax = bar.value;
    const lKey = bar.label.trim().toLowerCase();
    const gKey = isGrouped ? bar.group.trim().toLowerCase() : null;
    valueLookup.set(`${lKey}\0${gKey ?? ''}`, bar.value);
  }

  const { axisMax, step } = computeNiceAxis(rawMax);
  const ticks = [];
  for (let v = 0; v <= axisMax + step * 1e-4; v += step) {
    ticks.push(v);
  }

  const maxChars = categories.length <= 3 ? 16 : categories.length === 4 ? 13 : categories.length === 5 ? 11 : 8;
  const wrappedCats = categories.map((cat) => wrapLabel(cat.label, maxChars));
  const hasWrappedLabels = wrappedCats.some((lines) => lines.length > 1);

  const maxTickLen = Math.max(...ticks.map((t) => formatTick(t).length));
  const width = 440;
  const height = 280;
  const padL = Math.max(52, 16 + maxTickLen * 6.5);
  const padR = 20;
  const padT = 30;
  const padB = hasWrappedLabels ? 62 : 46;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const baseY = padT + plotH;

  const toY = (val) => baseY - (val / axisMax) * plotH;

  const slotW = plotW / Math.max(1, categories.length);
  const nGroups = orderedGroups.length;
  const innerGroupGap = nGroups > 1 ? 2 : 0;
  const clusterW = slotW * (nGroups > 1 ? 0.72 : 0.56);
  const barW = Math.max(6, (clusterW - innerGroupGap * (nGroups - 1)) / nGroups);
  const actualClusterW = barW * nGroups + innerGroupGap * (nGroups - 1);
  const valFontSize = nGroups >= 3 || categories.length >= 7 ? 8.5 : nGroups === 2 || categories.length >= 5 ? 9.5 : 10;

  return (
    <figure className="question-visual">
      <figcaption className="question-visual-title">
        <MathContent>{title}</MathContent>
      </figcaption>
      <svg
        className="question-visual-svg question-visual-bar-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${title} bar chart showing ${valueLabel}`}
      >
        {/* Y-axis label top-left */}
        <text x={padL - 8} y={padT - 12} textAnchor="start" className="qv-axis-name">
          {valueLabel}
        </text>

        {/* Horizontal gridlines and y-ticks */}
        {ticks.map((t, i) => {
          const y = toY(t);
          return (
            <g key={`yt-${i}`}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} className={i === 0 ? 'qv-axis' : 'qv-grid-line'} />
              <text x={padL - 8} y={y + 4} textAnchor="end" className="qv-tick">
                {formatTick(t)}
              </text>
            </g>
          );
        })}

        {/* Y-axis line */}
        <line x1={padL} y1={padT} x2={padL} y2={baseY} className="qv-axis" />

        {/* Bars per category */}
        {categories.map((cat, cIdx) => {
          const slotCenter = padL + cIdx * slotW + slotW / 2;
          const clusterStart = slotCenter - actualClusterW / 2;
          const lines = wrappedCats[cIdx];
          return (
            <g key={`cat-${cat.key}`}>
              {orderedGroups.map((grp, gIdx) => {
                const key = `${cat.key}\0${grp.key ?? ''}`;
                if (!valueLookup.has(key)) return null;
                const val = valueLookup.get(key);
                const bx = clusterStart + gIdx * (barW + innerGroupGap);
                const by = toY(val);
                const bh = Math.max(0, baseY - by);
                const labelY = Math.max(padT + 10, by - 5);
                return (
                  <g key={`bar-${cat.key}-${gIdx}`}>
                    <rect
                      x={bx}
                      y={by}
                      width={barW}
                      height={bh}
                      rx="2"
                      className={`qv-bar-rect qv-bar-group-${gIdx % 4}`}
                    />
                    <text
                      x={bx + barW / 2}
                      y={labelY}
                      textAnchor="middle"
                      className="qv-bar-value"
                      style={{ fontSize: `${valFontSize}px` }}
                    >
                      {formatBarVal(val)}
                    </text>
                  </g>
                );
              })}

              {/* X-axis category label */}
              <text x={slotCenter} y={baseY + 16} textAnchor="middle" className="qv-tick">
                {lines.map((line, lIdx) => (
                  <tspan key={lIdx} x={slotCenter} dy={lIdx === 0 ? 0 : 12}>
                    {line}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}
      </svg>

      {isGrouped && (
        <ul className="question-visual-bar-legend">
          {orderedGroups.map((grp, idx) => (
            <li key={`lg-${grp.key}`}>
              <span className={`qv-bar-swatch qv-bar-swatch-${idx % 4}`} aria-hidden="true" />
              <span><MathContent>{grp.label}</MathContent></span>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
