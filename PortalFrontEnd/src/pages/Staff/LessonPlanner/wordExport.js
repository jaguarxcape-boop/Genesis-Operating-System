/**
 * Word (.docx) export and clipboard support for GES Lesson Plans and Learner Study Notes.
 *
 * Generates native Office Open XML (.docx) files using the `docx` library for 100%
 * fidelity across Microsoft Word (all versions), WPS Office, and Google Docs.
 * Also provides high-fidelity HTML clipboard copy for direct in-document pasting.
 */

import {
  Document,
  Footer,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  AlignmentType,
  ShadingType,
} from 'docx';

const SHEET_ID = 'printable-lesson-note';
const DOCX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

// Professional styling palette for Word documents
const FONT_FAMILY = 'Calibri';
const BORDER_COLOR = '94A3B8'; // Slate 400
const HEADER_BG = 'F1F5F9'; // Slate 100
const SECTION_BG = '1E293B'; // Slate 800
const HIGHLIGHT_BG = 'EFF6FF'; // Blue 50

const CELL_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: BORDER_COLOR,
};

const TABLE_BORDERS = {
  top: CELL_BORDER,
  bottom: CELL_BORDER,
  left: CELL_BORDER,
  right: CELL_BORDER,
  insideHorizontal: CELL_BORDER,
  insideVertical: CELL_BORDER,
};

const CELL_MARGINS = {
  top: 100, // dxa (approx 5pt)
  bottom: 100,
  left: 140, // approx 7pt
  right: 140,
};

const filenamePart = (value) =>
  String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

const filenameDate = (value) => {
  const text = String(value || '').trim();
  const isoDate = text.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  if (isoDate) return isoDate;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
};

export function buildPlanFilename({ planData, documentType, date, extension }) {
  const metadata = planData?.curriculum_metadata || {};
  const overview = planData?.lesson_overview || {};
  const datePart = filenameDate(date || overview.date || planData?.created_on) ||
    new Date().toISOString().slice(0, 10);
  const identity = metadata.indicator_code || overview.topic || metadata.sub_strand_name || 'plan';
  const parts = [
    'GenesisOs',
    documentType,
    metadata.level || 'Class',
    metadata.subject || 'Subject',
    identity,
    datePart,
  ].map(filenamePart).filter(Boolean);
  const safeExtension = extension === 'pdf' ? 'pdf' : 'docx';
  return `${parts.join('_')}.${safeExtension}`;
}

export function printSheetAsPdf(filename) {
  const previousTitle = document.title;
  const printTitle = String(filename || 'GenesisOs_LearnerPlan.pdf').replace(/\.pdf$/i, '');
  const restoreTitle = () => {
    document.title = previousTitle;
    window.removeEventListener('afterprint', restoreTitle);
  };

  document.title = printTitle;
  window.addEventListener('afterprint', restoreTitle, { once: true });
  try {
    window.print();
  } catch (error) {
    restoreTitle();
    throw error;
  }
}

/**
 * Normalises text and collapses invisible spaces.
 */
function cleanText(text) {
  return String(text || '').replace(/[\u00a0\u200b]/g, ' ').replace(/\s+/g, ' ');
}

/**
 * Converts inline DOM nodes into an array of docx TextRun objects.
 */
function extractTextRuns(element, inheritedStyle = {}) {
  const runs = [];

  function walk(node, style) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = cleanText(node.nodeValue);
      if (text) {
        runs.push(
          new TextRun({
            text,
            bold: style.bold || false,
            italics: style.italic || false,
            underline: style.underline ? {} : undefined,
            font: FONT_FAMILY,
            size: style.size || 20, // 10pt
            color: style.color || '0F172A',
          }),
        );
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const tag = node.tagName.toLowerCase();
    const nextStyle = { ...style };

    if (tag === 'b' || tag === 'strong' || node.classList.contains('font-bold')) {
      nextStyle.bold = true;
    }
    if (tag === 'i' || tag === 'em') {
      nextStyle.italic = true;
    }
    if (tag === 'u') {
      nextStyle.underline = true;
    }
    if (tag === 'br') {
      runs.push(new TextRun({ break: 1 }));
      return;
    }

    // Skip hidden / chrome elements
    if (node.classList.contains('no-print') || node.hasAttribute('data-editor-chrome')) {
      return;
    }

    Array.from(node.childNodes).forEach((child) => walk(child, nextStyle));
  }

  walk(element, inheritedStyle);
  return runs.length > 0 ? runs : [new TextRun({ text: '', font: FONT_FAMILY, size: 20 })];
}

/**
 * Converts a table cell DOM element into a docx TableCell.
 */
function convertTableCell(cellEl, isHeader = false) {
  const colSpan = Number(cellEl.getAttribute('colspan') || 1);
  const rowSpan = Number(cellEl.getAttribute('rowspan') || 1);
  const isHighlight = cellEl.parentElement?.classList.contains('highlight-row');

  // Find all paragraphs or list items inside cell
  const children = [];
  const blockNodes = cellEl.querySelectorAll('p, ul, ol, div.activity-text, div.learner-note-line');

  if (blockNodes.length > 0) {
    cellEl.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = cleanText(child.nodeValue).trim();
        if (text) {
          children.push(
            new Paragraph({
              children: [new TextRun({ text, font: FONT_FAMILY, size: 19, bold: isHeader })],
              spacing: { after: 40, line: 240 },
            }),
          );
        }
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const tag = child.tagName.toLowerCase();
        if (tag === 'ul' || tag === 'ol') {
          const isOrdered = tag === 'ol';
          Array.from(child.querySelectorAll('li')).forEach((li, idx) => {
            const prefix = isOrdered ? `${idx + 1}. ` : '• ';
            children.push(
              new Paragraph({
                children: [
                  new TextRun({ text: prefix, bold: true, font: FONT_FAMILY, size: 19 }),
                  ...extractTextRuns(li, { size: 19, bold: isHeader }),
                ],
                indent: { left: 240 },
                spacing: { after: 30, line: 240 },
              }),
            );
          });
        } else {
          children.push(
            new Paragraph({
              children: extractTextRuns(child, { size: 19, bold: isHeader }),
              spacing: { after: 40, line: 240 },
            }),
          );
        }
      }
    });
  } else {
    // Single inline line
    children.push(
      new Paragraph({
        children: extractTextRuns(cellEl, { size: 19, bold: isHeader }),
        spacing: { after: 40, line: 240 },
      }),
    );
  }

  // Ensure at least one paragraph exists
  if (children.length === 0) {
    children.push(new Paragraph({ children: [new TextRun({ text: '', font: FONT_FAMILY, size: 19 })] }));
  }

  let fill = undefined;
  if (isHeader) {
    fill = HEADER_BG;
  } else if (isHighlight) {
    fill = HIGHLIGHT_BG;
  }

  return new TableCell({
    columnSpan: colSpan > 1 ? colSpan : undefined,
    rowSpan: rowSpan > 1 ? rowSpan : undefined,
    margins: CELL_MARGINS,
    borders: TABLE_BORDERS,
    shading: fill ? { fill, type: ShadingType.CLEAR } : undefined,
    children,
  });
}

/**
 * Converts an HTML Table into a native docx Table.
 */
function convertTable(tableEl) {
  const rows = [];
  const trElements = Array.from(tableEl.querySelectorAll('tr'));

  trElements.forEach((tr) => {
    const cells = [];
    Array.from(tr.children).forEach((cell) => {
      const tag = cell.tagName.toLowerCase();
      if (tag === 'th' || tag === 'td') {
        cells.push(convertTableCell(cell, tag === 'th'));
      }
    });
    if (cells.length > 0) {
      rows.push(new TableRow({ children: cells }));
    }
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TABLE_BORDERS,
    rows,
  });
}

/**
 * Converts the on-screen lesson sheet DOM into docx section children.
 */
function convertSheetToDocxChildren(sheet) {
  const children = [];
  const clone = sheet.cloneNode(true);
  clone.querySelectorAll('.no-print, [data-editor-chrome], script, style').forEach((n) => n.remove());

  // 1. Institutional Header
  const ministryTitle = clone.querySelector('.doc-ministry-title');
  if (ministryTitle) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 60, before: 0 },
        children: [
          new TextRun({
            text: cleanText(ministryTitle.innerText),
            bold: true,
            size: 26, // 13pt
            font: FONT_FAMILY,
            color: '0F172A',
          }),
        ],
      }),
    );
  }

  const subTitle = clone.querySelector('.doc-sub-title');
  if (subTitle) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 120 },
        children: [
          new TextRun({
            text: cleanText(subTitle.innerText),
            bold: true,
            size: 20, // 10pt
            font: FONT_FAMILY,
            color: '334155',
          }),
        ],
      }),
    );
  }

  // 2. Metadata strip (Academic Term, Curriculum, Subject, Class, Week)
  const metaStrip = clone.querySelector('.doc-meta-strip');
  if (metaStrip) {
    const metaSpans = Array.from(metaStrip.querySelectorAll('span'));
    const metaRuns = [];
    metaSpans.forEach((span, i) => {
      const text = cleanText(span.innerText);
      if (text) {
        metaRuns.push(
          new TextRun({
            text: text + (i < metaSpans.length - 1 ? '   |   ' : ''),
            size: 18,
            font: FONT_FAMILY,
            bold: span.querySelector('strong') !== null,
            color: '475569',
          }),
        );
      }
    });
    if (metaRuns.length > 0) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 160 },
          children: metaRuns,
        }),
      );
    }
  }

  // 3. Process all top-level sections in DOM order
  // Walk through the document sheet direct sections
  const walkNodes = Array.from(clone.children);

  walkNodes.forEach((node) => {
    const tag = node.tagName.toLowerCase();

    if (node.classList.contains('doc-footer')) return;

    // Already handled header
    if (node.classList.contains('doc-header')) return;

    // Tables
    if (tag === 'table' || node.classList.contains('ges-table')) {
      children.push(convertTable(tag === 'table' ? node : node.querySelector('table') || node));
      children.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
      return;
    }

    // Section headings (e.g. DETAILED LEARNER NOTES, STUDY NOTES)
    if (node.classList.contains('doc-section-heading') || tag === 'h3') {
      children.push(
        new Paragraph({
          spacing: { before: 180, after: 80 },
          children: [
            new TextRun({
              text: cleanText(node.innerText),
              bold: true,
              size: 20,
              font: FONT_FAMILY,
              color: '0F172A',
            }),
          ],
        }),
      );
      return;
    }

    // Learner delivery section or Study Notes sheet
    if (node.classList.contains('learner-delivery-section') || node.classList.contains('learner-notes-sheet')) {
      const subHeading = node.querySelector('.doc-section-heading');
      if (subHeading) {
        children.push(
          new Paragraph({
            spacing: { before: 180, after: 80 },
            children: [
              new TextRun({
                text: cleanText(subHeading.innerText),
                bold: true,
                size: 20,
                font: FONT_FAMILY,
                color: '0F172A',
              }),
            ],
          }),
        );
      }

      // Board Note / Sections
      const boardNote = node.querySelector('.board-note') || node;
      const noteTitle = boardNote.querySelector('.learner-note-title');
      if (noteTitle) {
        children.push(
          new Paragraph({
            spacing: { before: 80, after: 60 },
            children: [
              new TextRun({
                text: cleanText(noteTitle.innerText),
                bold: true,
                size: 22,
                font: FONT_FAMILY,
                color: '0F172A',
              }),
            ],
          }),
        );
      }

      const sections = Array.from(boardNote.querySelectorAll('.learner-note-section'));
      sections.forEach((sec) => {
        const secHeading = sec.querySelector('.learner-note-heading, h4');
        if (secHeading) {
          children.push(
            new Paragraph({
              spacing: { before: 120, after: 40 },
              children: [
                new TextRun({
                  text: cleanText(secHeading.innerText),
                  bold: true,
                  size: 20,
                  font: FONT_FAMILY,
                  color: '1E293B',
                }),
              ],
            }),
          );
        }

        // List items in section
        const lists = Array.from(sec.querySelectorAll('ol, ul'));
        lists.forEach((list) => {
          const isOrdered = list.tagName.toLowerCase() === 'ol';
          Array.from(list.querySelectorAll('li')).forEach((li, idx) => {
            const prefix = isOrdered ? `${idx + 1}. ` : '• ';
            children.push(
              new Paragraph({
                spacing: { after: 30, line: 240 },
                indent: { left: 360 },
                children: [
                  new TextRun({ text: prefix, bold: true, font: FONT_FAMILY, size: 20 }),
                  ...extractTextRuns(li, { size: 20 }),
                ],
              }),
            );
          });
        });

        // Direct lines / paragraphs
        const directLines = Array.from(sec.querySelectorAll('p.learner-note-line, p.learner-note-intro, p.learner-note-summary'));
        directLines.forEach((p) => {
          children.push(
            new Paragraph({
              spacing: { after: 60, line: 240 },
              children: extractTextRuns(p, { size: 20 }),
            }),
          );
        });
      });

      // Exercises
      const exercises = node.querySelector('.exercises-sheet');
      if (exercises) {
        const exTitle = exercises.querySelector('.exercises-title');
        if (exTitle) {
          children.push(
            new Paragraph({
              spacing: { before: 140, after: 60 },
              children: [
                new TextRun({
                  text: cleanText(exTitle.innerText),
                  bold: true,
                  size: 20,
                  font: FONT_FAMILY,
                  color: '15803D', // Emerald 700
                }),
              ],
            }),
          );
        }
        Array.from(exercises.querySelectorAll('li')).forEach((li, idx) => {
          children.push(
            new Paragraph({
              spacing: { after: 40, line: 240 },
              indent: { left: 360 },
              children: [
                new TextRun({ text: `${idx + 1}. `, bold: true, font: FONT_FAMILY, size: 20 }),
                ...extractTextRuns(li, { size: 20 }),
              ],
            }),
          );
        });
      }

      return;
    }

    // Signoff / Footer
    if (node.classList.contains('doc-signoff-section') || node.classList.contains('doc-provenance-note')) {
      children.push(
        new Paragraph({
          spacing: { before: 200, after: 60 },
          children: extractTextRuns(node, { size: 18, color: '64748B' }),
        }),
      );
    }
  });

  return children;
}

function convertSheetFooter(sheet) {
  const footer = sheet.querySelector('.doc-footer');
  if (!footer) return undefined;

  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        border: {
          top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_COLOR, space: 4 },
        },
        children: extractTextRuns(footer, { size: 16, color: '64748B' }),
      }),
    ],
  });
}

/**
 * Builds a clean HTML document for clipboard copy (pasting directly into Word).
 */
const WORD_CLIPBOARD_STYLES = `
  @page { size: A4 portrait; margin: 12mm 12mm; }
  body { font-family: "Calibri", "Arial", sans-serif; font-size: 10pt; color: #0f172a; line-height: 1.25; }
  table { border-collapse: collapse; width: 100%; margin-bottom: 10pt; }
  th, td { border: 1px solid #94a3b8; padding: 5pt 7pt; vertical-align: top; font-size: 9.5pt; }
  th { background-color: #f1f5f9; color: #0f172a; font-weight: bold; text-align: left; }
  p { margin: 0 0 4pt 0; }
  ul, ol { margin: 0 0 4pt 0; padding-left: 18pt; }
  li { margin-bottom: 2.5pt; }
  .doc-ministry-title { font-size: 13pt; font-weight: bold; text-align: center; margin: 0; color: #0f172a; }
  .doc-sub-title { font-size: 10.5pt; font-weight: bold; text-align: center; margin: 2pt 0 4pt 0; color: #334155; }
  .doc-header { text-align: center; margin-bottom: 8pt; }
  .doc-meta-strip { font-size: 9pt; color: #475569; text-align: center; margin-bottom: 8pt; }
  .doc-section-heading { background: #1e293b; color: #ffffff; font-size: 9.5pt; font-weight: bold; padding: 4pt 6pt; margin: 10pt 0 4pt 0; }
  .learner-note-title { font-size: 11pt; font-weight: bold; color: #0f172a; margin: 6pt 0 4pt 0; }
  .learner-note-heading { font-size: 10pt; font-weight: bold; color: #1e293b; margin: 6pt 0 2pt 0; }
  .learner-note-points { margin: 0 0 4pt 0; padding-left: 18pt; }
  .learner-note-line { margin: 0 0 3pt 0; font-size: 9.5pt; color: #1e293b; }
  .exercises-title { font-size: 10pt; font-weight: bold; color: #15803d; margin: 8pt 0 3pt 0; }
  .indicator-code-badge { font-weight: bold; margin-right: 4pt; }
  .highlight-row { background-color: #eff6ff; }
  .doc-footer { font-size: 8.5pt; color: #64748b; border-top: 1px solid #cbd5e1; padding-top: 4pt; margin-top: 12pt; }
`;

export function buildWordDocument(sheet, title) {
  const clone = sheet.cloneNode(true);
  clone.querySelectorAll('.no-print, [data-editor-chrome], script, style').forEach((node) => node.remove());

  return `<html xmlns:o="urn:schemas-microsoft-com:office:office"
     xmlns:w="urn:schemas-microsoft-com:office:word"
     xmlns="http://www.w3.org/TR/REC-html40">
  <head>
    <meta charset="utf-8" />
    <title>${title || 'Lesson Note'}</title>
    <!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->
    <style>${WORD_CLIPBOARD_STYLES}</style>
  </head>
  <body>${clone.innerHTML}</body>
</html>`;
}

function currentSheet() {
  const sheet = document.getElementById(SHEET_ID);
  if (!sheet) throw new Error('The document is not on screen yet.');
  return sheet;
}

/**
 * Copies the sheet to clipboard with high-fidelity Word styles.
 */
export async function copySheetToWordClipboard(title) {
  const sheet = currentSheet();
  const html = buildWordDocument(sheet, title);
  const text = sheet.innerText;

  if (typeof window.ClipboardItem === 'function' && navigator.clipboard?.write) {
    await navigator.clipboard.write([
      new window.ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      }),
    ]);
    return 'rich';
  }

  if (!navigator.clipboard?.writeText) {
    throw new Error('This browser does not allow clipboard access.');
  }
  await navigator.clipboard.writeText(text);
  return 'plain';
}

async function createSheetWordFile(title, filename) {
  const sheet = currentSheet();
  const children = convertSheetToDocxChildren(sheet);
  const footer = convertSheetFooter(sheet);

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: FONT_FAMILY,
            size: 20, // 10pt
            color: '0F172A',
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 680, // ~12mm
              bottom: 680,
              left: 680,
              right: 680,
            },
          },
        },
        footers: footer ? { default: footer } : undefined,
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);

  let safeFilename = filename || 'lesson-note.docx';
  safeFilename = safeFilename.replace(/[<>:"/\\|?*]/g, '-');
  if (safeFilename.endsWith('.doc')) {
    safeFilename = safeFilename.replace(/\.doc$/, '.docx');
  } else if (!safeFilename.endsWith('.docx')) {
    safeFilename = `${safeFilename}.docx`;
  }

  return new File([blob], safeFilename, { type: DOCX_MIME_TYPE });
}

function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Generates and downloads a native OpenXML (.docx) file. */
export async function downloadSheetAsWord(title, filename) {
  const file = await createSheetWordFile(title, filename);
  downloadFile(file);
}

/** Shares the native document when supported, otherwise downloads it to attach manually. */
export async function shareSheetAsWord(title, filename) {
  const file = await createSheetWordFile(title, filename);
  let fileSharingSupported = false;
  if (typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
    try {
      fileSharingSupported = navigator.canShare({ files: [file] });
    } catch {
      fileSharingSupported = false;
    }
  }

  if (fileSharingSupported) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      if (error?.name !== 'NotAllowedError') throw error;
    }
  }

  downloadFile(file);
  return 'downloaded';
}
