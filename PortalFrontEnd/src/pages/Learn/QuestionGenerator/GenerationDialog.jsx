import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';

export default function GenerationDialog({ dialogRef, quantity, loading, phase, startedAt }) {
  const [currentTime, setCurrentTime] = useState(0);

  useEffect(() => {
    if (!loading) return undefined;
    const intervalId = window.setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, [loading]);

  const elapsedSeconds = loading ? Math.max(0, Math.floor((currentTime - startedAt) / 1000)) : 0;
  const elapsedLabel = `${Math.floor(elapsedSeconds / 60)}:${String(elapsedSeconds % 60).padStart(2, '0')}`;
  const status = phase === 'saving'
    ? 'Questions are ready. Saving them to your question history...'
    : elapsedSeconds >= 20
      ? 'Still generating — larger sets and written-response questions can take longer.'
      : elapsedSeconds >= 6
        ? 'The AI Coach is drafting your questions...'
        : `Creating ${quantity} question${Number(quantity) === 1 ? '' : 's'}...`;

  return (
    <dialog
      ref={dialogRef}
      className="public-questions-generation-dialog"
      aria-labelledby="question-generation-title"
      aria-describedby="question-generation-description"
      tabIndex={-1}
      onCancel={(event) => event.preventDefault()}
    >
      <div className="public-questions-generation-icon">
        <Sparkles size={24} aria-hidden="true" />
      </div>
      <h2 id="question-generation-title">Generating your questions</h2>
      <p id="question-generation-description">
        The AI Coach is generating your set. Larger sets may take longer; keep this page open until your questions are ready.
      </p>
      <div
        className="public-questions-generation-progress"
        role="progressbar"
        aria-label="Question generation in progress"
      >
        <span />
      </div>
      <p className="public-questions-generation-status" role="status">
        {status}
      </p>
      <p className="public-questions-generation-elapsed" aria-label={`Elapsed time: ${elapsedLabel}`}>
        Elapsed {elapsedLabel}
      </p>
    </dialog>
  );
}
