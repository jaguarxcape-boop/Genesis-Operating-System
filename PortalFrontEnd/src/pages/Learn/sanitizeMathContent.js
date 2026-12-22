/**
 * Repairs LaTeX commands that were corrupted when single-backslash JSON escapes
 * (such as \b in \bullet, \f in \frac, \t in \times, \r in \right) were
 * decoded as control characters or stripped before reaching KaTeX.
 */
const CONTROL_LATEX_REPAIRS = [
  [/\x08ullet\b/g, '\\circ'],
  [/\\ullet\b/g, '\\circ'],
  [/\x0crac(?=\s*\{)/g, '\\frac'],
  [/\x09imes\b/g, '\\times'],
  [/\x09heta\b/g, '\\theta'],
  [/\x09frac(?=\s*\{)/g, '\\tfrac'],
  [/\x09an\b/g, '\\tan'],
  [/\x09ext(?=\s*\{)/g, '\\text'],
  [/\x0dight\b/g, '\\right'],
  [/\x0dho\b/g, '\\rho'],
  [/\x0aabla\b/g, '\\nabla'],
  [/\x0aeq\b/g, '\\neq'],
];

const ANGLE_BULLET_RE = /(\d+)\s*\^\s*(?:\{\s*(?:\\bullet|\\ullet|o)\s*\}|(?:\\bullet|\\ullet|o)\b)/g;
const STRAY_CONTROL_RE = /[\x08\x0c]/g;

export function sanitizeMathContent(raw) {
  if (typeof raw !== 'string' || !raw) return raw || '';
  let text = raw;
  for (const [pattern, replacement] of CONTROL_LATEX_REPAIRS) {
    text = text.replace(pattern, replacement);
  }
  text = text.replace(ANGLE_BULLET_RE, '$1^\\circ');
  text = text.replace(STRAY_CONTROL_RE, '');
  return text;
}
