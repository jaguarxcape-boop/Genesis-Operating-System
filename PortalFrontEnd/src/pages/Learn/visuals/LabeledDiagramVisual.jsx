import { useId } from 'react';
import { BIOLOGY_CELL_AND_PLANT_TEMPLATES } from './templates/biologyCellAndPlantTemplates';
import { HUMAN_SYSTEMS_TEMPLATES } from './templates/humanSystemsTemplates';
import { CHEMISTRY_AND_PHYSICS_LAB_TEMPLATES } from './templates/chemistryAndPhysicsLabTemplates';

const ALL_TEMPLATES = {
  ...BIOLOGY_CELL_AND_PLANT_TEMPLATES,
  ...HUMAN_SYSTEMS_TEMPLATES,
  ...CHEMISTRY_AND_PHYSICS_LAB_TEMPLATES,
};

const ROMAN_RE = /^(?:I|II|III|IV|V|VI|VII|VIII)$/i;

function formatCalloutLabel(pin, rawText) {
  const t = String(rawText || '').trim();
  if (!t || t === '?') return `${pin}: ?`;
  const upperPin = pin.toUpperCase();
  const upperT = t.toUpperCase();
  if (
    upperT === upperPin
    || upperT === `PART ${upperPin}`
    || upperT.startsWith(`${upperPin}:`)
    || upperT.startsWith(`${upperPin}.`)
    || upperT.startsWith(`${upperPin} `)
    || ROMAN_RE.test(t)
  ) {
    return t;
  }
  return `${pin}: ${t}`;
}

function wrapCallout(str, maxChars = 22) {
  const text = String(str || '').trim();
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

function spaceCallouts(items, minGap = 38, minY = 24, maxY = 276) {
  const sorted = [...items].sort((a, b) => a.ly - b.ly);
  sorted.forEach((it) => {
    it.y = it.ly;
  });
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].y - sorted[i - 1].y < minGap) {
      sorted[i].y = sorted[i - 1].y + minGap;
    }
  }
  if (sorted.length > 0 && sorted[sorted.length - 1].y > maxY) {
    const shift = sorted[sorted.length - 1].y - maxY;
    sorted.forEach((it) => {
      it.y -= shift;
    });
  }
  sorted.forEach((it) => {
    it.y = Math.max(minY, Math.min(maxY, it.y));
  });
  return sorted;
}

export default function LabeledDiagramVisual({ visual }) {
  const rawUid = useId();
  const uid = `ld-${rawUid.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const { template, title, labels = {}, highlight } = visual;
  const tpl = ALL_TEMPLATES[template];
  if (!tpl) return null;

  const activeEntries = Object.entries(labels)
    .filter(([pin]) => Boolean(tpl.pins[pin]))
    .map(([pin, text]) => ({ pin, rawText: String(text), ...tpl.pins[pin] }));

  const leftItems = spaceCallouts(activeEntries.filter((e) => e.side === 'left'));
  const rightItems = spaceCallouts(activeEntries.filter((e) => e.side !== 'left'));
  const allPlaced = [...leftItems, ...rightItems];

  const svgW = 580;
  const artShiftX = 40;
  const boxW = 142;

  return (
    <figure className="question-visual">
      {title && <figcaption className="question-visual-title">{title}</figcaption>}
      <svg
        className="question-visual-svg question-visual-labeled"
        viewBox={`0 0 ${svgW} 300`}
        role="img"
        aria-label={title ? `Labeled diagram: ${title}` : `Labeled ${template.replace(/_/g, ' ')} diagram`}
      >
        {/* Curated textbook artwork shifted +40 so it lives in x: 160..420 */}
        <g transform={`translate(${artShiftX}, 0)`}>{tpl.render(uid)}</g>

        {/* Dynamic A–H leader lines and wider 1–2 line callout badges */}
        {allPlaced.map((item) => {
          const isLeft = item.side === 'left';
          const isQuestion = item.rawText.trim() === '?';
          const isHl = item.pin === highlight || isQuestion;
          const ax = item.ax + artShiftX;
          const boxX = isLeft ? 6 : svgW - 6 - boxW;
          const anchorX = isLeft ? boxX + boxW : boxX;
          const elbowX = isLeft ? 158 : 422;
          const formatted = formatCalloutLabel(item.pin, item.rawText);
          const lines = wrapCallout(formatted, 22);
          const boxH = lines.length > 1 ? 34 : 26;
          return (
            <g key={item.pin}>
              <polyline
                points={`${anchorX},${item.y} ${elbowX},${item.y} ${ax},${item.ay}`}
                fill="none"
                className={isHl ? 'qv-leader-line qv-leader-line--hl' : 'qv-leader-line'}
              />
              <circle cx={ax} cy={item.ay} r="3.4" className={isHl ? 'qv-pin-dot qv-pin-dot--hl' : 'qv-pin-dot'} />
              <rect
                x={boxX}
                y={item.y - boxH / 2}
                width={boxW}
                height={boxH}
                rx="6"
                className={isHl ? 'qv-callout-box qv-callout-box--hl' : 'qv-callout-box'}
              />
              <text
                x={boxX + boxW / 2}
                y={item.y + 3.5}
                textAnchor="middle"
                className={isHl ? 'qv-label-bold' : 'qv-label'}
                style={{ fontSize: isQuestion ? '11.5px' : '9.5px', fontWeight: isHl ? 700 : 600 }}
              >
                {lines.map((line, li) => (
                  <tspan key={li} x={boxX + boxW / 2} dy={li === 0 ? (lines.length > 1 ? -5.5 : 0) : 12}>
                    {line}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
