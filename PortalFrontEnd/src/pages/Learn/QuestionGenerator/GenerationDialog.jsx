import React from 'react';
import { Sparkles } from 'lucide-react';

export default function GenerationDialog({ dialogRef, quantity }) {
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
        This may take a little while. Please keep this page open until your questions are ready.
      </p>
      <div
        className="public-questions-generation-progress"
        role="progressbar"
        aria-label="Question generation in progress"
      >
        <span />
      </div>
      <p className="public-questions-generation-status" role="status">
        Creating {quantity} question{Number(quantity) === 1 ? '' : 's'}...
      </p>
    </dialog>
  );
}
