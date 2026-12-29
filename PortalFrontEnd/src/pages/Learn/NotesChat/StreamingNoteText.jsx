import { memo } from 'react';
import NoteText from '../NotesStudio/reader/NoteText';
import { richValueToPlainText } from '../../Staff/LessonPlanner/richText';
import { findSafeTailSplit } from './notesStreamSlicer';

const HAS_HTML_RE = /<[a-z][\s\S]*>/i;
const MemoNoteText = memo(NoteText);

/**
 * Renders study-note text during high-speed streaming with a GPU-accelerated
 * directional motion-blur frontier on the active field only. Completed fields
 * render through memoized `NoteText` so Markdown/KaTeX does not re-parse every frame.
 */
export default function StreamingNoteText({
  value,
  fieldId = '',
  activeFieldId = '',
  isStreaming = false,
  className = '',
}) {
  if (!isStreaming || !fieldId || fieldId !== activeFieldId) {
    return <MemoNoteText value={value} className={className} />;
  }

  if (value === null || value === undefined) return null;
  const raw = String(value);
  const text = HAS_HTML_RE.test(raw) ? richValueToPlainText(raw) : raw;
  if (!text) {
    return (
      <span className={`gptn-stream-text ${className}`.trim()}>
        <span className="gptn-stream-cursor" aria-hidden="true" />
      </span>
    );
  }

  const { settled, tail, splitAt } = findSafeTailSplit(text, 16);
  const tailChars = tail ? Array.from(tail) : [];

  return (
    <span className={`gptn-stream-text ${className}`.trim()}>
      {settled ? <MemoNoteText value={settled} /> : null}
      {tailChars.length > 0 ? (
        <span className="gptn-stream-tail">
          {tailChars.map((ch, idx) => {
            const absIndex = splitAt + idx;
            const fromTip = tailChars.length - 1 - idx;
            const delayMs = Math.max(0, 3 - fromTip) * 9;
            return (
              <span
                key={absIndex}
                className="gptn-stream-char"
                style={delayMs ? { animationDelay: `${delayMs}ms` } : undefined}
              >
                {ch}
              </span>
            );
          })}
        </span>
      ) : null}
      <span className="gptn-stream-cursor" aria-hidden="true" />
    </span>
  );
}
