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
  const status =
    phase === 'saving'
      ? 'Questions are ready. Saving them to your question history...'
      : elapsedSeconds >= 20
      ? 'Still generating — larger sets and written-response questions can take longer.'
      : elapsedSeconds >= 6
      ? 'The AI Coach is drafting your questions...'
      : `Creating ${quantity} question${Number(quantity) === 1 ? '' : 's'}...`;

  return (
    <dialog
      ref={dialogRef}
      className="public-questions-generation-dialog m-auto w-[calc(100%-2rem)] max-w-md rounded-[var(--radius-xl)] border border-border-subtle bg-surface-raised p-7 text-center text-fg-primary shadow-overlay backdrop:bg-[var(--bg-overlay)] backdrop:backdrop-blur-sm"
      aria-labelledby="question-generation-title"
      aria-describedby="question-generation-description"
      tabIndex={-1}
      onCancel={(event) => event.preventDefault()}
    >
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <Sparkles className="h-6 w-6 animate-pulse" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h2
        id="question-generation-title"
        className="font-display text-lg font-bold tracking-tight text-fg-primary"
      >
        Generating your questions
      </h2>
      <p
        id="question-generation-description"
        className="mt-1.5 text-sm leading-relaxed text-fg-muted"
      >
        The AI Coach is generating your set. Larger sets may take longer; keep this page open until
        your questions are ready.
      </p>
      <div
        className="mt-5 h-2 w-full overflow-hidden rounded-full bg-surface-sunken"
        role="progressbar"
        aria-label="Question generation in progress"
      >
        <div className="h-full w-1/2 animate-pulse rounded-full bg-accent" />
      </div>
      <p className="mt-4 text-sm font-medium text-fg-secondary" role="status">
        {status}
      </p>
      <p
        className="mt-1 font-mono text-xs text-fg-muted"
        aria-label={`Elapsed time: ${elapsedLabel}`}
      >
        Elapsed {elapsedLabel}
      </p>
    </dialog>
  );
}
