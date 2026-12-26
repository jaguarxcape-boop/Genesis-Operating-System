import {
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { isValidQuestionVisual } from './questionVisual.js';

export const PRINT_SVG_STYLE = `
  svg { font-family: Arial, Helvetica, sans-serif; color: #111827; background: #ffffff; }
  text { fill: #111827; }
  .qv-frame, .qv-circle-outline { fill: none; stroke: #111827; stroke-width: 1.75; }
  .qv-shape-fill, .qv-face-front { fill: #ffffff; stroke: #111827; stroke-width: 2; stroke-linejoin: round; }
  .qv-face-top, .qv-shaded-soft { fill: #f3f4f6; stroke: #111827; stroke-width: 2; stroke-linejoin: round; }
  .qv-face-side, .qv-shaded-accent { fill: #e5e7eb; stroke: #111827; stroke-width: 2; stroke-linejoin: round; }
  .qv-shaded-strong { fill: #d1d5db; }
  .qv-shape-stroke, .qv-axis, .qv-line-solid { stroke: #111827; stroke-width: 2; stroke-linecap: round; fill: none; }
  .qv-curve-2 { fill: none; stroke: #374151; stroke-width: 2.5; stroke-linecap: round; stroke-dasharray: 8 4; }
  .qv-curve-3 { fill: none; stroke: #4b5563; stroke-width: 2.25; stroke-linecap: round; stroke-dasharray: 2 3; }
  .qv-line-solid.is-dashed, .qv-curve-2.is-dashed, .qv-curve-3.is-dashed { stroke-dasharray: 6 4; }
  .qv-asymptote { fill: none; stroke: #6b7280; stroke-width: 1.5; stroke-dasharray: 5 4; }
  .qv-dashed, .qv-dashed-accent, .qv-line-dashed { stroke: #111827; stroke-width: 1.5; stroke-dasharray: 5 4; fill: none; }
  .qv-angle-box { fill: none; stroke: #111827; stroke-width: 1.5; }
  .qv-grid-line { stroke: #d1d5db; stroke-width: 1; }
  .qv-point { fill: #111827; stroke: #ffffff; stroke-width: 1.5; }
  .qv-point-open { fill: #ffffff; stroke: #111827; stroke-width: 2.25; }
  .qv-label, .qv-tick { font-size: 11px; }
  .qv-label-bold, .qv-axis-name { font-size: 12px; font-weight: 700; }
  .qv-value, .qv-angle-text { font-size: 12px; font-weight: 600; }
  .qv-label-bg { font-size: 12px; font-weight: 600; paint-order: stroke; stroke: #ffffff; stroke-width: 4px; }
  .question-visual-grid rect { fill: #ffffff; stroke: #111827; stroke-width: 1.5; }
  .question-visual-grid rect.is-shaded { fill: #4b5563; }
  .question-visual-grid rect.qv-bar-outline { fill: none; stroke: #111827; stroke-width: 2.25; }
  .question-visual-number-line line { stroke: #111827; stroke-width: 2; }
  .question-visual-number-line line.qv-ineq-ray { stroke: #111827; stroke-width: 3.5; stroke-linecap: round; }
  .question-visual-number-line polygon.qv-ineq-arrow { fill: #111827; }
  .question-visual-number-line circle, .question-visual-number-line circle.qv-point-closed { fill: #111827; stroke: #111827; stroke-width: 2; }
  .question-visual-number-line circle.qv-point-open { fill: #ffffff; stroke: #111827; stroke-width: 2.5; }
  .qv-pie-slice { stroke: #111827; stroke-width: 1.5; }
  .qv-pie-text { font-size: 11px; font-weight: 700; fill: #111827; }
  .qv-slice-0 { fill: #ffffff; }
  .qv-slice-1 { fill: #e5e7eb; }
  .qv-slice-2 { fill: #d1d5db; }
  .qv-slice-3 { fill: #9ca3af; }
  .qv-slice-4 { fill: #f3f4f6; }
  .qv-slice-5 { fill: #cbd5e1; }
  .qv-slice-6 { fill: #e2e8f0; }
  .qv-slice-7 { fill: #d4d4d8; }
  .qv-bar-group-0 { fill: #1f2937; stroke: #111827; stroke-width: 1; }
  .qv-bar-group-1 { fill: #6b7280; stroke: #111827; stroke-width: 1; }
  .qv-bar-group-2 { fill: #d1d5db; stroke: #111827; stroke-width: 1; }
  .qv-bar-group-3 { fill: #9ca3af; stroke: #111827; stroke-width: 1; }
  .qv-bar-value { font-size: 10px; font-weight: 600; fill: #111827; }
  .qv-arrow-head { fill: #111827; }
  .qv-wire { stroke: #111827; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; fill: none; }
  .qv-component-mask { fill: #ffffff; stroke: none; }
  .qv-component-fill { fill: #ffffff; stroke: #111827; stroke-width: 2; }
  .qv-stage-box { fill: #f3f4f6; stroke: #111827; stroke-width: 1.75; }
  .qv-electron { fill: #111827; stroke: #ffffff; stroke-width: 1; }
  .qv-electron-cross { stroke: #111827; stroke-width: 2; stroke-linecap: round; }
  .qv-nucleus { fill: #d1d5db; }
  .qv-sun { fill: #e5e7eb; stroke: #111827; stroke-width: 1.5; }
  .qv-shadow-umbra { fill: #9ca3af; stroke: none; }
  .qv-shadow-penumbra { fill: #e5e7eb; stroke: none; }
  .qv-medium-dense { fill: #f3f4f6; stroke: none; }
  .qv-magnet-n { fill: #d1d5db; }
  .qv-magnet-s { fill: #f3f4f6; }
  .qv-space-bg { fill: #ffffff !important; stroke: #111827; stroke-width: 1; }
  .qv-space-star, .qv-space-glow { display: none; }
  .qv-space-label { fill: #111827 !important; }
  .qv-orbit-arc { stroke: #6b7280; stroke-width: 1.2; stroke-dasharray: 4 4; fill: none; }
  .qv-leader-line { stroke: #111827; stroke-width: 1.3; fill: none; }
  .qv-leader-line--hl { stroke: #111827; stroke-width: 2; fill: none; }
  .qv-pin-dot, .qv-pin-dot--hl { fill: #111827; stroke: #ffffff; stroke-width: 1.2; }
  .qv-callout-box { fill: #ffffff; stroke: #111827; stroke-width: 1.1; }
  .qv-callout-box--hl { fill: #f3f4f6; stroke: #111827; stroke-width: 2; }
  .qv-bio-leaf, .qv-bio-organ, .qv-bio-tissue { fill: #e5e7eb; stroke: #111827; stroke-width: 1.6; }
  .qv-lab-glass { fill: #ffffff; stroke: #111827; stroke-width: 1.8; }
  .qv-lab-liquid { fill: #e5e7eb; stroke: none; }
  .qv-lab-flame { fill: #d1d5db; stroke: #111827; stroke-width: 1.2; }
`;

async function renderSvgVisualToPngBytes(visual) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  try {
    const [{ createElement }, { renderToStaticMarkup }, { default: QuestionVisual }] = await Promise.all([
      import('react'),
      import('react-dom/server'),
      import('./QuestionVisual.jsx'),
    ]);
    const markup = renderToStaticMarkup(createElement(QuestionVisual, { visual }));
    const match = markup.match(/<svg[\s\S]*<\/svg>/i);
    if (!match) return null;

    const svgWithStyle = match[0].replace(
      /<svg([^>]*)>/i,
      (full, attrs) => {
        const hasXmlns = /xmlns=/.test(attrs);
        return `<svg${attrs}${hasXmlns ? '' : ' xmlns="http://www.w3.org/2000/svg"'}><style>${PRINT_SVG_STYLE}</style>`;
      },
    );

    const viewBoxMatch = svgWithStyle.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/i);
    const vbW = viewBoxMatch ? Number(viewBoxMatch[1]) : 360;
    const vbH = viewBoxMatch ? Number(viewBoxMatch[2]) : 240;

    const blob = new Blob([svgWithStyle], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = url;
      });
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vbW * scale);
      canvas.height = Math.round(vbH * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!pngBlob) return null;
      const maxWidth = vbW >= 500 ? 480 : 420;
      return {
        bytes: new Uint8Array(await pngBlob.arrayBuffer()),
        width: Math.min(maxWidth, Math.round(vbW)),
        height: Math.round((Math.min(maxWidth, vbW) / vbW) * vbH),
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

function buildVisualCaptions(visual) {
  const titleParagraphs = [];
  const footerParagraphs = [];
  const titledTypes = new Set([
    'function_graph', 'coordinate_graph', 'line_graph', 'venn_diagram', 'bar_chart',
    'cycle_diagram', 'circuit_diagram', 'force_diagram', 'solar_system_diagram',
    'optics_ray_diagram', 'food_web_pyramid', 'atom_bohr_diagram', 'particle_model',
    'labeled_diagram',
  ]);

  if (titledTypes.has(visual.type) && visual.title) {
    titleParagraphs.push(
      new Paragraph({
        children: [new TextRun({ text: visual.title, bold: true })],
        indent: { left: 360 },
        spacing: { before: 60, after: 40 },
        keepNext: true,
      }),
    );
  }

  if (visual.type === 'bar_chart' && Array.isArray(visual.bars)) {
    const groups = Array.from(
      new Set(visual.bars.map((b) => b?.group).filter((g) => typeof g === 'string' && g.trim())),
    );
    const legendLabels = Array.isArray(visual.legend) && visual.legend.length > 0 ? visual.legend : groups;
    if (legendLabels.length > 0 && groups.length > 0) {
      footerParagraphs.push(
        new Paragraph({
          children: [
            new TextRun({ text: 'Legend: ', bold: true }),
            new TextRun({ text: legendLabels.join(', ') }),
          ],
          indent: { left: 360 },
          spacing: { after: 80 },
        }),
      );
    }
  }

  if (visual.type === 'pie_chart') {
    footerParagraphs.push(
      new Paragraph({
        text: `${visual.title}: ${visual.slices.map((s) => `${s.label} (${s.display || s.value})`).join(', ')}`,
        indent: { left: 360 },
        spacing: { after: 80 },
      }),
    );
  }

  if (visual.type === 'function_graph' && Array.isArray(visual.curves)) {
    const labels = visual.curves.map((c) => c?.label).filter(Boolean);
    if (labels.length > 0) {
      footerParagraphs.push(
        new Paragraph({
          children: [
            new TextRun({ text: 'Curves: ', bold: true }),
            new TextRun({ text: labels.join(', ') }),
          ],
          indent: { left: 360 },
          spacing: { after: 80 },
        }),
      );
    }
  }

  if (visual.type === 'triangle_diagram') {
    const hasSecond = Boolean(visual.second_triangle && typeof visual.second_triangle === 'object');
    const isLabeledScalene =
      visual.variant === 'scalene' && Object.keys(visual.sides || {}).length > 0;
    if (hasSecond || isLabeledScalene) {
      footerParagraphs.push(
        new Paragraph({
          children: [new TextRun({ text: 'Not drawn to scale', italics: true })],
          indent: { left: 360 },
          spacing: { after: 80 },
        }),
      );
    }
  }

  return { titleParagraphs, footerParagraphs };
}

function buildWordTable(visual) {
  const border = { style: BorderStyle.SINGLE, size: 4, color: '9CA3AF' };
  const borders = {
    top: border,
    bottom: border,
    left: border,
    right: border,
    insideHorizontal: border,
    insideVertical: border,
  };
  const cellMargins = { top: 60, bottom: 60, left: 100, right: 100 };

  const hasHeaders = visual.headers.some((h) => String(h).trim().length > 0);
  const headerRow = hasHeaders
    ? new TableRow({
        tableHeader: true,
        children: visual.headers.map(
          (header) =>
            new TableCell({
              shading: { type: ShadingType.CLEAR, fill: 'F3F4F6' },
              margins: cellMargins,
              children: [
                new Paragraph({
                  children: [new TextRun({ text: String(header), bold: true })],
                  spacing: { after: 0 },
                }),
              ],
            }),
        ),
      })
    : null;

  const dataRows = visual.rows.map(
    (row) =>
      new TableRow({
        children: row.map(
          (cell) =>
            new TableCell({
              margins: cellMargins,
              children: [
                new Paragraph({
                  text: String(cell),
                  spacing: { after: 0 },
                }),
              ],
            }),
        ),
      }),
  );

  return [
    ...(visual.title
      ? [
          new Paragraph({
            children: [new TextRun({ text: String(visual.title), bold: true })],
            indent: { left: 360 },
            spacing: { before: 60, after: 40 },
            keepNext: true,
          }),
        ]
      : []),
    new Table({
      width: { size: 85, type: WidthType.PERCENTAGE },
      indent: { size: 360, type: WidthType.DXA },
      borders,
      rows: headerRow ? [headerRow, ...dataRows] : dataRows,
    }),
    ...(visual.footnote
      ? [
          new Paragraph({
            children: [new TextRun({ text: String(visual.footnote), italics: true })],
            indent: { left: 360 },
            spacing: { before: 40, after: 80 },
          }),
        ]
      : [new Paragraph({ text: '', spacing: { after: 80 } })]),
  ];
}

async function visualParagraphs(visual) {
  if (!isValidQuestionVisual(visual)) return [];

  if (visual.type === 'table') {
    return buildWordTable(visual);
  }
  if (visual.type === 'bar_chart') {
    const { titleParagraphs, footerParagraphs } = buildVisualCaptions(visual);
    const png = await renderSvgVisualToPngBytes(visual);
    if (png) {
      return [
        ...titleParagraphs,
        new Paragraph({
          children: [
            new ImageRun({
              data: png.bytes,
              transformation: { width: png.width, height: png.height },
              type: 'png',
            }),
          ],
          indent: { left: 360 },
          spacing: { before: 80, after: 80 },
        }),
        ...footerParagraphs,
      ];
    }
    return [
      new Paragraph({ text: `${visual.title} (${visual.value_label})`, bold: true, indent: { left: 360 }, spacing: { before: 60, after: 40 } }),
      ...visual.bars.map((bar) => new Paragraph({
        text: bar.group ? `${bar.label} (${bar.group}): ${bar.value}` : `${bar.label}: ${bar.value}`,
        indent: { left: 540 },
        spacing: { after: 30 },
      })),
    ];
  }
  if (visual.type === 'sequence') {
    return [
      new Paragraph({ text: `Sequence: ${visual.steps.join(' -> ')}`, indent: { left: 360 }, spacing: { before: 60, after: 80 } }),
    ];
  }

  const { titleParagraphs, footerParagraphs } = buildVisualCaptions(visual);
  const png = await renderSvgVisualToPngBytes(visual);
  if (png) {
    return [
      ...titleParagraphs,
      new Paragraph({
        children: [
          new ImageRun({
            data: png.bytes,
            transformation: { width: png.width, height: png.height },
            type: 'png',
          }),
        ],
        indent: { left: 360 },
        spacing: { before: 80, after: 80 },
      }),
      ...footerParagraphs,
    ];
  }

  return [
    ...titleParagraphs,
    new Paragraph({
      text: `[Diagram: ${visual.type.replace(/_/g, ' ')}]`,
      indent: { left: 360 },
      spacing: { after: 80 },
    }),
    ...footerParagraphs,
  ];
}

function subjectivePromptParagraphs(part, depth = 0) {
  const children = Array.isArray(part.sub_questions) ? part.sub_questions : [];
  return [
    new Paragraph({
      children: [new TextRun({ text: `(${part.label}) ${part.prompt_text}`, bold: true })],
      indent: { left: 360 * (depth + 1) },
      spacing: { before: 120, after: 60 },
      keepNext: children.length > 0,
    }),
    ...(part.requires_diagram && part.diagram_spec
      ? [new Paragraph({ text: `[Diagram: ${part.diagram_spec}]`, indent: { left: 360 * (depth + 1) }, spacing: { after: 60 } })]
      : []),
    ...children.flatMap((child) => subjectivePromptParagraphs(child, depth + 1)),
  ];
}

function subjectiveMarkingParagraphs(part, depth = 0) {
  const children = Array.isArray(part.sub_questions) ? part.sub_questions : [];
  if (children.length) {
    return [
      new Paragraph({ text: `(${part.label}) ${part.prompt_text}`, bold: true, indent: { left: 360 * (depth + 1) }, spacing: { before: 100, after: 60 } }),
      ...children.flatMap((child) => subjectiveMarkingParagraphs(child, depth + 1)),
    ];
  }
  return [
    new Paragraph({ text: `(${part.label}) Model answer: ${part.model_answer}`, bold: true, indent: { left: 360 * (depth + 1) }, spacing: { before: 100, after: 60 } }),
    ...(part.marking_guidance?.steps || []).map((step) => new Paragraph({
      text: step.description,
      indent: { left: 360 * (depth + 2) },
      spacing: { after: 60 },
    })),
  ];
}

export async function createQuestionDocument(batch) {
  if (batch.question_format === 'subjective') {
    const metadata = batch.exam_metadata || {};
    const paper = [
      new Paragraph({ text: 'Mathematics question paper', heading: HeadingLevel.TITLE }),
      new Paragraph({
        text: [metadata.class_level || batch.indicator.level, metadata.subject || 'Mathematics'].filter(Boolean).join(' | '),
        spacing: { after: 180 },
      }),
      new Paragraph({ text: metadata.instructions || 'Answer all questions.', spacing: { after: 260 } }),
      ...batch.questions.flatMap((question, index) => [
        new Paragraph({ text: `${index + 1}. ${question.strand || 'Mathematics'}`, heading: HeadingLevel.HEADING_1, spacing: { before: 200, after: 100 } }),
        ...question.sub_questions.flatMap((part) => subjectivePromptParagraphs(part)),
      ]),
      new Paragraph({ text: 'Teacher marking guide', heading: HeadingLevel.TITLE, pageBreakBefore: true }),
      ...batch.questions.flatMap((question, index) => [
        new Paragraph({ text: `${index + 1}. ${question.strand || 'Mathematics'}`, heading: HeadingLevel.HEADING_1, spacing: { before: 160, after: 100 } }),
        ...question.sub_questions.flatMap((part) => subjectiveMarkingParagraphs(part)),
      ]),
    ];
    return Packer.toBlob(new Document({ sections: [{ children: paper }] }));
  }

  const questionBlocks = await Promise.all(
    batch.questions.map(async (question, index) => [
      new Paragraph({
        children: [new TextRun({ text: `${index + 1}. ${question.question_text}`, bold: true })],
        spacing: { before: 200, after: 100 },
        keepNext: true,
      }),
      ...(await visualParagraphs(question.visual)),
      ...Object.entries(question.options).map(([key, value]) => new Paragraph({
        text: `${key}. ${value}`,
        indent: { left: 360 },
        spacing: { after: 60 },
      })),
    ]),
  );

  const children = [
    new Paragraph({ text: 'Question paper', heading: HeadingLevel.TITLE }),
    new Paragraph({
      text: [batch.indicator.subject, batch.indicator.level, batch.indicator.code].filter(Boolean).join(' | '),
      spacing: { after: 320 },
    }),
    ...questionBlocks.flat(),
    new Paragraph({ text: 'Answer key', heading: HeadingLevel.HEADING_1, pageBreakBefore: true }),
    ...batch.questions.map((question, index) => new Paragraph({
      children: [
        new TextRun({ text: `${index + 1}. ${question.correct_answer}`, bold: true }),
        ...(question.explanation ? [new TextRun({ text: ` - ${question.explanation}` })] : []),
      ],
      spacing: { after: 140 },
    })),
  ];

  return Packer.toBlob(new Document({ sections: [{ children }] }));
}

export async function downloadQuestionDocument(batch) {
  const blob = await createQuestionDocument(batch);
  const subject = (batch.indicator.subject || 'questions').replace(/[<>:"/\\|?*]/g, '-').trim();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${subject || 'questions'}-${batch.question_format === 'subjective' ? 'subjective-paper' : 'questions'}.docx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
