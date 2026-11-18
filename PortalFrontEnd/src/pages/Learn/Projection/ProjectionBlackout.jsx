import { Eye, Presentation } from 'lucide-react';

export default function ProjectionBlackout({ onResume }) {
  return (
    <div
      className="projection-blackout-curtain"
      onClick={onResume}
      role="button"
      tabIndex={0}
      aria-label="Screen blacked out for classroom discussion. Click to resume."
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          onResume();
        }
      }}
    >
      <div className="projection-blackout-content">
        <div className="projection-blackout-icon">
          <Presentation size={36} strokeWidth={1.5} />
        </div>
        <h2>Classroom Focus Mode</h2>
        <p>Attention to the board &amp; teacher discussion</p>
        <span className="projection-blackout-hint">
          <Eye size={16} /> Press <kbd>B</kbd>, <kbd>Space</kbd>, or tap anywhere to resume projection
        </span>
      </div>
    </div>
  );
}
