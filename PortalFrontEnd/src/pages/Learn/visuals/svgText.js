/**
 * Convert simple inline LaTeX expressions (e.g. "$180^\\circ$", "$x^2$", "$\\pi$")
 * to clean Unicode text for SVG <text> nodes where KaTeX HTML cannot render.
 */
export function formatSvgText(value) {
  if (value == null) return '';
  let text = String(value);
  if (!text.includes('$') && !text.includes('\\')) return text;

  text = text.replace(/\$/g, '');
  text = text
    .replace(/\\(?:dfrac|tfrac|frac)\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '$1/$2')
    .replace(/\^\s*\{\s*\\circ\s*\}/g, '°')
    .replace(/\^\s*\\circ/g, '°')
    .replace(/\\circ/g, '°')
    .replace(/\^\s*\{\s*2\s*\}/g, '²')
    .replace(/\^2\b/g, '²')
    .replace(/\^\s*\{\s*3\s*\}/g, '³')
    .replace(/\^3\b/g, '³')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\pi/g, 'π')
    .replace(/\\theta/g, 'θ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\angle/g, '∠')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\sqrt\s*\{([^{}]+)\}/g, '√($1)')
    .replace(/\\text\s*\{([^{}]+)\}/g, '$1')
    .replace(/\\,/g, ' ');

  return text.trim();
}
