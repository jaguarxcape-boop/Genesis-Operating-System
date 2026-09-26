/**
 * Word-compatible export of the rendered sheet.
 *
 * Built from the sheet that is on screen rather than from a second copy of the
 * markup. A teacher's edited document, the printed sheet and the downloaded .doc
 * therefore cannot disagree about content — which is the whole reason these
 * helpers read the DOM instead of re-serialising the payload.
 */

const SHEET_ID = 'printable-lesson-note';

/**
 * The subset Word honours reliably, matching what `@media print` produces so the
 * .doc looks like the sheet the teacher just approved rather than a raw dump.
 */
const WORD_STYLES = `
  @page { size: A4 portrait; margin: 12mm 12mm; }
  body { font-family: "Times New Roman", serif; font-size: 10pt; color: #000; }
  table { border-collapse: collapse; width: 100%; margin-bottom: 8pt; }
  th, td { border: 1px solid #111; padding: 4pt 6pt; vertical-align: top; font-size: 9.5pt; }
  th { background: #f0f0f0; text-align: left; }
  p { margin: 0 0 4pt 0; }
  ul, ol { margin: 0 0 4pt 0; padding-left: 16pt; }
  li { margin-bottom: 2pt; }
  .doc-ministry-title { font-size: 14pt; text-align: center; margin: 0; }
  .doc-sub-title { font-size: 11pt; text-align: center; margin: 0 0 4pt 0; }
  .doc-header { text-align: center; margin-bottom: 6pt; }
  .doc-meta-strip { font-size: 9pt; }
  .doc-section-heading { background: #111; color: #fff; font-size: 9.5pt; padding: 3pt 6pt; margin: 8pt 0 4pt 0; }
  .indicator-code-badge { font-weight: bold; margin-right: 6pt; }
  .doc-pill { border: 1px solid #666; padding: 0 4pt; margin-right: 4pt; font-size: 8.5pt; }
  .notes-unavailable-notice { border: 1px dashed #d97706; padding: 6pt; font-size: 9pt; }
  .hw-block { border-left: 3px solid #2563eb; padding: 4pt 8pt; }
  .doc-footer { font-size: 8pt; color: #444; border-top: 1px solid #999; padding-top: 4pt; }
  .doc-footer-disclosure { display: block; font-style: italic; }
  .blank-lines .line { border-bottom: 1px solid #999; height: 14pt; }
`;

/** The sheet's own markup, with screen-only chrome removed. */
function cleanSheetHtml(sheet) {
  const clone = sheet.cloneNode(true);
  clone.querySelectorAll('.no-print, [data-editor-chrome]').forEach((node) => node.remove());
  return clone.innerHTML;
}

/** A complete, self-contained HTML document Word can open and keep editing. */
export function buildWordDocument(sheet, title) {
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office"
     xmlns:w="urn:schemas-microsoft-com:office:word"
     xmlns="http://www.w3.org/TR/REC-html40">
  <head>
    <meta charset="utf-8" />
    <title>${title || 'Lesson Note'}</title>
    <!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->
    <style>${WORD_STYLES}</style>
  </head>
  <body>${cleanSheetHtml(sheet)}</body>
</html>`;
}

function currentSheet() {
  const sheet = document.getElementById(SHEET_ID);
  if (!sheet) throw new Error('The document is not on screen yet.');
  return sheet;
}

/**
 * Copies the sheet so a paste into Word keeps its tables, headings and emphasis.
 *
 * Both flavours go on the clipboard: Word takes the HTML, and anything that
 * cannot (or a plain-text field) still gets readable text instead of nothing.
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

/**
 * Downloads the sheet as a .doc Word opens, so a teacher can finish the document
 * in the tool they already use — edits and all, because the sheet is read after
 * the draft has been written into it.
 */
export function downloadSheetAsWord(title, filename) {
  const sheet = currentSheet();
  const html = buildWordDocument(sheet, title);
  // The BOM tells Word the file is UTF-8, otherwise the ° and é in the science
  // content arrive as mojibake.
  const blob = new Blob(['\ufeff', html], { type: 'application/msword' });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || 'lesson-note.doc';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
