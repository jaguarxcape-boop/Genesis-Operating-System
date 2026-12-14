/**
 * Word (.docx) and PDF export plus clipboard support for GES Lesson Plans and Learner Study Notes.
 *
 * Generates native Office Open XML (.docx) files using the `docx` library for 100%
 * fidelity across Microsoft Word (all versions), WPS Office, and Google Docs.
 * Also provides high-fidelity HTML clipboard copy for direct in-document pasting.
 */

import {
  Document,
  Footer,
  Packer,
  PageBreak,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  AlignmentType,
  PageOrientation,
  ShadingType,
  TableLayoutType,
} from 'docx';

const SHEET_ID = 'printable-lesson-note';
const DOCX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const PDF_MIME_TYPE = 'application/pdf';

// Professional styling palette for Word documents
const FONT_FAMILY = 'Calibri';
const BORDER_COLOR = '94A3B8'; // Slate 400
const HEADER_BG = 'F1F5F9'; // Slate 100
const SECTION_BG = '1E293B'; // Slate 800
const HIGHLIGHT_BG = 'EFF6FF'; // Blue 50
const A4_PAGE_WIDTH = 11906;
const A4_PAGE_HEIGHT = 16838;
const PAGE_MARGIN = 680;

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
  top: 90,
  bottom: 90,
  left: 110,
  right: 110,
};

function sheetContentWidth(sheet) {
  const pageWidth = isWideLessonPlan(sheet)
    ? A4_PAGE_HEIGHT
    : A4_PAGE_WIDTH;
  return pageWidth - PAGE_MARGIN * 2;
}

function isWideLessonPlan(sheet) {
  if (sheet.dataset?.pageOrientation === 'portrait') return false;
  if (sheet.dataset?.pageOrientation === 'landscape') return true;
  if (sheet.classList.contains('weekly-plan-view--detailed')) return false;
  if (sheet.classList.contains('weekly-plan-view--consolidated')) return true;
  return Boolean(sheet.querySelector('.ges-activities-table'));
}

const MODERN_COLOR_FUNCTION = /\b(?:oklab|oklch|lab|lch|color-mix|color)\(/i;

function cssColorToHex(color) {
  if (!color || typeof color !== 'string') return null;
  const trimmed = color.trim();
  const hexMatch = trimmed.match(/^#([0-9a-f]{6})$/i);
  if (hexMatch) return hexMatch[1].toUpperCase();
  const rgbMatch = trimmed.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    const toHex = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
    return `${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`.toUpperCase();
  }
  return null;
}

function cssColorToRgba(color, canvasContext) {
  canvasContext.clearRect(0, 0, 1, 1);
  canvasContext.fillStyle = '#000000';
  canvasContext.fillStyle = color;
  canvasContext.fillRect(0, 0, 1, 1);
  const [red, green, blue, alpha] = canvasContext.getImageData(0, 0, 1, 1).data;
  return `rgba(${red}, ${green}, ${blue}, ${Number((alpha / 255).toFixed(3))})`;
}

function normalizeColorFunctions(value, canvasContext) {
  const functionStart = /\b(?:oklab|oklch|lab|lch|color-mix|color)\(/gi;
  let output = '';
  let cursor = 0;
  let match;

  while ((match = functionStart.exec(value))) {
    output += value.slice(cursor, match.index);
    let depth = 1;
    let end = functionStart.lastIndex;
    for (; end < value.length && depth > 0; end += 1) {
      if (value[end] === '(') depth += 1;
      else if (value[end] === ')') depth -= 1;
    }
    if (depth !== 0) {
      output += value.slice(match.index);
      return output;
    }

    output += cssColorToRgba(value.slice(match.index, end), canvasContext);
    cursor = end;
    functionStart.lastIndex = end;
  }

  return output + value.slice(cursor);
}

/** html2canvas cannot parse modern CSS color spaces, so flatten them in the PDF-only clone. */
function normalizePdfCloneColors(clonedDocument) {
  const sheet = clonedDocument.getElementById(SHEET_ID);
  const view = clonedDocument.defaultView;
  if (!sheet || !view) return;

  const staticExportStyles = clonedDocument.createElement('style');
  staticExportStyles.textContent = `#${SHEET_ID}, #${SHEET_ID} *, #${SHEET_ID} *::before, #${SHEET_ID} *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }`;
  clonedDocument.head.appendChild(staticExportStyles);

  const canvas = clonedDocument.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return;

  [sheet, ...sheet.querySelectorAll('*')].forEach((element) => {
    const computed = view.getComputedStyle(element);
    for (let index = 0; index < computed.length; index += 1) {
      const property = computed[index];
      const value = computed.getPropertyValue(property);
      if (!MODERN_COLOR_FUNCTION.test(value)) continue;

      const normalized = normalizeColorFunctions(value, context);
      element.style.setProperty(property, normalized, 'important');
    }
  });
}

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

async function createSheetPdfFile(filename) {
  const sheet = currentSheet();
  const clone = sheet.cloneNode(true);
  clone.querySelectorAll('.no-print, [data-editor-chrome], .plan-table-scroll-hint, button')
    .forEach((element) => element.remove());
  const safeFilename = String(filename || 'lesson-plan.pdf')
    .replace(/[<>:"/\\|?*]/g, '-')
    .replace(/\.docx?$/i, '.pdf');
  const isWide = isWideLessonPlan(sheet);
  const { default: html2pdf } = await import('html2pdf.js');
  const blob = await html2pdf()
    .set({
      filename: safeFilename,
      margin: [8, 8, 8, 8],
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        onclone: (clonedDocument) => normalizePdfCloneColors(clonedDocument),
      },
      jsPDF: { unit: 'mm', format: 'a4', orientation: isWide ? 'landscape' : 'portrait' },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['tr', '.ges-section'] },
    })
    .from(clone)
    .outputPdf('blob');
  return new File([blob], safeFilename, { type: PDF_MIME_TYPE });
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

    if ((tag === 'p' || tag === 'div') && runs.length > 0) {
      runs.push(new TextRun({ break: 1 }));
    }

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
function convertTableCell(cellEl, isHeader = false, width = undefined) {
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
  const customFill = cellEl.dataset?.docxFill?.replace(/^#/, '').trim();
  const inlineBg = cssColorToHex(cellEl.style?.backgroundColor);
  if (customFill && /^[0-9A-Fa-f]{6}$/.test(customFill)) {
    fill = customFill.toUpperCase();
  } else if (inlineBg && inlineBg !== 'FFFFFF') {
    fill = inlineBg;
  } else if (isHeader) {
    fill = HEADER_BG;
  } else if (isHighlight) {
    fill = HIGHLIGHT_BG;
  }

  return new TableCell({
    width: width ? { size: width, type: WidthType.DXA } : undefined,
    columnSpan: colSpan > 1 ? colSpan : undefined,
    rowSpan: rowSpan > 1 ? rowSpan : undefined,
    margins: CELL_MARGINS,
    verticalAlign: 'top',
    borders: TABLE_BORDERS,
    shading: fill ? { fill, type: ShadingType.CLEAR } : undefined,
    children,
  });
}

/**
 * Converts an HTML Table into a native docx Table.
 */
function convertTable(tableEl, availableWidth) {
  const rows = [];
  const trElements = Array.from(tableEl.querySelectorAll('tr'));
  const firstRowCells = Array.from(trElements[0]?.children || [])
    .filter((cell) => ['th', 'td'].includes(cell.tagName.toLowerCase()));
  const columnCount = Math.max(1, firstRowCells.reduce(
    (total, cell) => total + Math.max(1, Number(cell.getAttribute('colspan') || 1)),
    0,
  ));
  const colEls = Array.from(tableEl.querySelectorAll('colgroup > col'));
  const declaredWidths = [];
  if (colEls.length === columnCount) {
    colEls.forEach((col) => {
      const pctMatch = col.style.width?.match(/([\d.]+)%/);
      const pxMatch = col.style.width?.match(/([\d.]+)px/);
      declaredWidths.push(pctMatch ? Number(pctMatch[1]) : (pxMatch ? Number(pxMatch[1]) : null));
    });
  } else {
    firstRowCells.forEach((cell) => {
      const span = Math.max(1, Number(cell.getAttribute('colspan') || 1));
      const match = cell.style.width?.match(/([\d.]+)%/);
      const share = match ? Number(match[1]) / span : null;
      for (let index = 0; index < span; index += 1) declaredWidths.push(share);
    });
  }
  const knownTotal = declaredWidths.reduce((total, width) => total + (width || 0), 0);
  const missingCount = declaredWidths.filter((width) => !width).length;
  const missingShare = missingCount ? Math.max(0, 100 - knownTotal) / missingCount : 0;
  const normalizedWidths = declaredWidths.length === columnCount
    ? declaredWidths.map((width) => width || missingShare)
    : Array(columnCount).fill(100 / columnCount);
  const widthTotal = normalizedWidths.reduce((total, width) => total + width, 0) || 100;
  const columnWidths = normalizedWidths.map((width) => Math.round((width / widthTotal) * availableWidth));
  const widthRemainder = availableWidth - columnWidths.reduce((total, width) => total + width, 0);
  columnWidths[columnWidths.length - 1] += widthRemainder;

  trElements.forEach((tr) => {
    const cells = [];
    let columnIndex = 0;
    Array.from(tr.children).forEach((cell) => {
      const tag = cell.tagName.toLowerCase();
      if (tag === 'th' || tag === 'td') {
        const span = Math.max(1, Number(cell.getAttribute('colspan') || 1));
        const cellWidth = columnWidths.slice(columnIndex, columnIndex + span)
          .reduce((total, width) => total + width, 0);
        cells.push(convertTableCell(cell, tag === 'th', cellWidth));
        columnIndex += span;
      }
    });
    if (cells.length > 0) {
      rows.push(new TableRow({
        children: cells,
        cantSplit: true,
        tableHeader: tr.parentElement?.tagName.toLowerCase() === 'thead',
      }));
    }
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths,
    layout: TableLayoutType.FIXED,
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

  // 3. Process document content in DOM order. Tables and lesson sections often
  // sit inside screen-only scrolling/layout wrappers, so direct children alone
  // silently omitted them from the exported file.
  const walkNodes = Array.from(clone.querySelectorAll(
    '.weekly-learner-detail-sheet, .weekly-learner-lesson-heading, .plan-table-scroll, table, .doc-section-heading, h3, h4, .learner-delivery-section, .learner-notes-sheet, .coverage-lesson-subtitle, .notes-unavailable-notice, .doc-signoff-section, .doc-provenance-note',
  )).filter((node) => {
    if (node.tagName.toLowerCase() === 'table' && node.closest('.plan-table-scroll')) return false;
    const deliverySection = node.closest('.learner-delivery-section');
    if (deliverySection && node !== deliverySection) return false;
    const notesSheet = node.closest('.learner-notes-sheet');
    if (notesSheet && node !== notesSheet) return false;
    return true;
  });

  walkNodes.forEach((node) => {
    const tag = node.tagName.toLowerCase();

    if (node.classList.contains('weekly-learner-detail-sheet')) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
      return;
    }

    if (node.classList.contains('weekly-learner-lesson-heading')) {
      const lines = [node.querySelector('div')?.innerText, node.querySelector('h2')?.innerText, node.querySelector('span')?.innerText].filter(Boolean);
      lines.forEach((line, index) => children.push(new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: index === 0 ? 60 : 0, after: 50 },
        children: [new TextRun({ text: cleanText(line), bold: true, size: index === 1 ? 24 : 18, font: FONT_FAMILY })],
      })));
      return;
    }

    if (node.classList.contains('doc-footer')) return;

    // Already handled header
    if (node.classList.contains('doc-header')) return;

    // Tables can be direct children or wrapped for horizontal scrolling.
    if (tag === 'table' || node.classList.contains('plan-table-scroll') || node.classList.contains('ges-table')) {
      const table = tag === 'table' ? node : node.querySelector('table');
      if (table) children.push(convertTable(table, sheetContentWidth(sheet)));
      children.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
      return;
    }

    // Section headings (e.g. DETAILED LEARNER NOTES, STUDY NOTES)
    if (node.classList.contains('doc-section-heading') || tag === 'h3' || tag === 'h4') {
      children.push(
        new Paragraph({
          spacing: { before: 200, after: 100 },
          indent: { left: 120, right: 120 },
          keepNext: true,
          shading: { fill: SECTION_BG, type: ShadingType.CLEAR },
          children: [
            new TextRun({
              text: cleanText(node.innerText),
              bold: true,
              size: 19,
              font: FONT_FAMILY,
              color: 'FFFFFF',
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

    if (node.classList.contains('coverage-lesson-subtitle') || node.classList.contains('notes-unavailable-notice')) {
      children.push(new Paragraph({
        spacing: { before: 60, after: 60 },
        children: extractTextRuns(node, { size: 20 }),
      }));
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
    <style>${WORD_CLIPBOARD_STYLES.replace('A4 portrait', `A4 ${isWideLessonPlan(sheet) ? 'landscape' : 'portrait'}`)}
      .weekly-learner-detail-sheet { page-break-before: always; break-before: page; }
    </style>
  </head>
  <body>${clone.innerHTML}</body>
</html>`;
}

function currentSheet() {
  const sheet = document.getElementById(SHEET_ID);
  if (!sheet) throw new Error('The document is not on screen yet.');
  return sheet;
}

function getPlainSheetText() {
  const clone = currentSheet().cloneNode(true);
  clone.querySelectorAll('.no-print, [data-editor-chrome], .plan-table-scroll-hint, button')
    .forEach((element) => element.remove());
  return (clone.innerText || clone.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

function sharePreview(title, limit) {
  const text = `${title}\n\n${getPlainSheetText()}`;
  if (text.length <= limit) return text;
  const suffix = '\n\n[Preview shortened. Download the DOCX to share the full plan.]';
  return `${text.slice(0, Math.max(0, limit - suffix.length)).trimEnd()}${suffix}`;
}

async function copyPlainText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall through to the selection-based copy used by older desktop browsers.
    }
  }

  const input = document.createElement('textarea');
  input.value = text;
  input.setAttribute('readonly', '');
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.appendChild(input);
  input.select();
  const copied = document.execCommand('copy');
  input.remove();
  if (!copied) throw new Error('This browser could not copy the document text.');
}

/** Shares a short text preview with a web app, or copies the complete document. */
export async function shareSheetText(destination, title) {
  if (destination === 'copy') {
    await copyPlainText(`${title}\n\n${getPlainSheetText()}`);
    return 'copied';
  }

  let url;
  if (destination === 'whatsapp') {
    url = `https://wa.me/?text=${encodeURIComponent(sharePreview(title, 2400))}`;
  } else if (destination === 'x') {
    url = `https://x.com/intent/tweet?text=${encodeURIComponent(sharePreview(title, 260))}`;
  } else if (destination === 'email') {
    const subject = encodeURIComponent(title);
    url = `mailto:?subject=${subject}&body=${encodeURIComponent(sharePreview(title, 3500))}`;
  } else {
    throw new Error('That sharing option is not supported.');
  }

  window.open(url, '_blank', 'noopener,noreferrer');
  return 'opened';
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
  const isWide = isWideLessonPlan(sheet);
  const pageWidth = isWide ? A4_PAGE_HEIGHT : A4_PAGE_WIDTH;
  const pageHeight = isWide ? A4_PAGE_WIDTH : A4_PAGE_HEIGHT;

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
            size: {
              width: pageWidth,
              height: pageHeight,
              orientation: isWide ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: {
              top: PAGE_MARGIN,
              bottom: PAGE_MARGIN,
              left: PAGE_MARGIN,
              right: PAGE_MARGIN,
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

function shareSupportsFiles(files) {
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
  try {
    return navigator.canShare({ files });
  } catch {
    return false;
  }
}

async function shareSheetPdfByEmail(title, filename) {
  const samplePdf = new File([''], 'lesson-plan.pdf', { type: PDF_MIME_TYPE });
  const nativeFileShare = shareSupportsFiles([samplePdf]);
  // Reserve the email tab during the click gesture. Browsers that cannot attach
  // files through the system share sheet need a download-and-attach fallback.
  const mailWindow = nativeFileShare ? null : window.open('', '_blank');

  try {
    const file = await createSheetPdfFile(filename);
    if (nativeFileShare) {
      try {
        await navigator.share({ files: [file], title, text: title });
        return 'shared';
      } catch (error) {
        if (error?.name === 'AbortError') throw error;
        if (error?.name !== 'NotAllowedError') throw error;
      }
    }

    downloadFile(file);
    if (mailWindow && !mailWindow.closed) {
      const subject = encodeURIComponent(title);
      const body = encodeURIComponent('Please attach the downloaded lesson plan PDF before sending.');
      mailWindow.location.href = `mailto:?subject=${subject}&body=${body}`;
      return 'email-prepared';
    }
    return 'pdf-downloaded';
  } catch (error) {
    mailWindow?.close();
    throw error;
  }
}

/** Generates and downloads a native OpenXML (.docx) file. */
export async function downloadSheetAsWord(title, filename) {
  const file = await createSheetWordFile(title, filename);
  downloadFile(file);
}

/** Generates and downloads a formatted PDF without opening the browser print dialog. */
export async function downloadSheetAsPdf(filename) {
  const file = await createSheetPdfFile(filename);
  downloadFile(file);
}

/** Shares a PDF when supported, otherwise opens the share choices. */
export async function shareSheetAsWord(title, filename, destination = 'native') {
  if (destination !== 'native') {
    if (destination === 'download') {
      const file = await createSheetWordFile(title, filename);
      downloadFile(file);
      return 'downloaded';
    }
    if (destination === 'email') {
      return shareSheetPdfByEmail(title, filename);
    }
    return shareSheetText(destination, title);
  }

  const file = await createSheetPdfFile(filename);
  const fileSharingSupported = shareSupportsFiles([file]);

  if (fileSharingSupported) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      if (error?.name !== 'NotAllowedError') throw error;
    }
  }

  return 'menu';
}
