import { X } from 'lucide-react';
import InteractiveVoiceTutor from './InteractiveVoiceTutor';

export default function ProjectionMobileVoiceSheet({
  dialogRef,
  titleRef,
  open,
  batch,
  question,
  questionIndex,
  selectedOption,
  revealed,
  onSelectOption,
  mode,
  isReviewMode,
  questionHelpRequestId,
  mobileAction,
  autoReadOnNext = true,
  voiceTutorEnabled,
  onStart,
  onStop,
  onClose,
}) {
  return (
    <dialog
      ref={dialogRef}
      className="projection-voice-mobile-sheet"
      aria-labelledby="projection-voice-mobile-sheet-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <header className="projection-voice-mobile-sheet-header">
        <span className="projection-voice-mobile-sheet-handle" aria-hidden="true" />
        <h2
          id="projection-voice-mobile-sheet-title"
          ref={titleRef}
          tabIndex={-1}
        >
          AI Voice Tutor
        </h2>
        <button
          type="button"
          className="projection-voice-mobile-sheet-close"
          onClick={onClose}
          aria-label="Close AI voice tutor"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      <div className="projection-voice-mobile-sheet-content">
        <InteractiveVoiceTutor
          active={voiceTutorEnabled}
          onStart={onStart}
          onStop={onStop}
          batch={batch}
          question={question}
          questionIndex={questionIndex}
          selectedOption={selectedOption}
          revealed={revealed}
          onSelectOption={onSelectOption}
          mode={mode}
          isReviewMode={isReviewMode}
          questionHelpRequestId={questionHelpRequestId}
          mobileAction={mobileAction}
          mobileSheetOpen={open}
          autoReadOnNext={autoReadOnNext}
        />
      </div>
    </dialog>
  );
}
