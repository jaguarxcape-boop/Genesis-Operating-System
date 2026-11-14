import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, Presentation, X } from 'lucide-react';

export default function QuestionProjection({ batch, onClose, playNavigate, playClick }) {
  const dialogRef = useRef(null);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const question = batch.questions[index];

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function navigate(nextIndex) {
    if (nextIndex < 0 || nextIndex >= batch.questions.length) return;
    setIndex(nextIndex);
    setRevealed(false);
    playNavigate();
  }

  function handleKeyDown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      navigate(index + (event.key === 'ArrowRight' ? 1 : -1));
    }
  }

  return (
    <dialog ref={dialogRef} className="question-projection" aria-labelledby="projection-title" onCancel={(event) => { event.preventDefault(); onClose(); }} onKeyDown={handleKeyDown}>
      <header className="question-projection-header">
        <div className="question-projection-brand"><Presentation size={20} aria-hidden="true" /><span>Projection mode</span></div>
        <span className="question-projection-context">{[batch.indicator.subject, batch.indicator.level].filter(Boolean).join(' · ')}</span>
        <button type="button" onClick={onClose} aria-label="Exit projection mode"><X size={20} aria-hidden="true" /><span>Exit</span></button>
      </header>
      <main className="question-projection-content">
        <div className="question-projection-card" aria-live="polite" aria-atomic="true">
          <div className="question-projection-eyebrow"><span>QUESTION {index + 1}</span><span>{String(index + 1).padStart(2, '0')} / {String(batch.questions.length).padStart(2, '0')}</span></div>
          <h2 id="projection-title">{question.question_text}</h2>
          <ul className="question-projection-options">
            {Object.entries(question.options).map(([key, value]) => <li key={key} className={revealed && key === question.correct_answer ? 'is-answer' : ''}><span>{key}</span><div>{value}</div></li>)}
          </ul>
          {revealed && <div className="question-projection-answer"><strong>Answer: {question.correct_answer}</strong>{question.explanation && <p>{question.explanation}</p>}</div>}
        </div>
      </main>
      <footer className="question-projection-footer">
        <button type="button" onClick={() => navigate(index - 1)} disabled={index === 0}><ChevronLeft size={20} aria-hidden="true" /> Previous</button>
        <button type="button" className="question-projection-reveal" onClick={() => { setRevealed(!revealed); playClick(); }}>{revealed ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}{revealed ? 'Hide answer' : 'Show answer'}</button>
        <button type="button" onClick={() => navigate(index + 1)} disabled={index === batch.questions.length - 1}>Next <ChevronRight size={20} aria-hidden="true" /></button>
      </footer>
    </dialog>
  );
}
