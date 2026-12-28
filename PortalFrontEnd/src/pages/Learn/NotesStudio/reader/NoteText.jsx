import MathContent from '../../MathContent';
import { richValueToPlainText } from '../../../Staff/LessonPlanner/richText';

const HAS_HTML_RE = /<[a-z][\s\S]*>/i;

/**
 * Renders study note text safely: strips any saved rich-text HTML cleanly
 * through `richValueToPlainText`, then renders via `MathContent` so LaTeX
 * formulas and bare fractions display crisply.
 */
export default function NoteText({ value, className = '' }) {
  if (value === null || value === undefined) return null;
  const raw = String(value);
  const text = HAS_HTML_RE.test(raw) ? richValueToPlainText(raw) : raw;
  if (!text.trim()) return null;

  const lines = text.split(/\r?\n/);
  if (lines.length === 1) {
    return <MathContent className={className}>{text}</MathContent>;
  }

  return (
    <span className={`lns-multiline ${className}`.trim()}>
      {lines.map((line, idx) => (
        <span key={idx} className="lns-multiline-line">
          <MathContent>{line}</MathContent>
        </span>
      ))}
    </span>
  );
}
