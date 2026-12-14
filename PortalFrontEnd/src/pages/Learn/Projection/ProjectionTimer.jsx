import { Play, Pause, Plus, RotateCcw, Timer as TimerIcon } from 'lucide-react';

export default function ProjectionTimer({
  timerRunning,
  timerSeconds,
  onToggleTimer,
  onExtendTimer,
  onResetTimer
}) {
  const isWarning = timerSeconds <= 10 && timerSeconds > 3;
  const isUrgent = timerSeconds <= 3 && timerRunning;

  const minutes = Math.floor(timerSeconds / 60);
  const seconds = timerSeconds % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  return (
    <div className={`projection-timer-dock ${isUrgent ? 'is-urgent' : isWarning ? 'is-warning' : ''}`}>
      <div className="projection-timer-badge" aria-hidden="true">
        <TimerIcon size={14} className="projection-timer-badge-icon" />
        <span className="projection-timer-badge-label">Timer</span>
      </div>

      <button
        type="button"
        className="projection-timer-main-btn"
        onClick={onToggleTimer}
        title={timerRunning ? 'Pause timer (T)' : 'Start timer (T)'}
        aria-label={`Timer: ${formattedTime}. ${timerRunning ? 'Pause' : 'Start'}`}
      >
        <span className="projection-timer-icon">
          {timerRunning ? <Pause size={15} /> : <Play size={15} />}
        </span>
        <span className="projection-timer-digits">{formattedTime}</span>
      </button>

      <button
        type="button"
        className="projection-timer-extend-btn"
        onClick={() => onExtendTimer(15)}
        title="Add +15 seconds (+ key)"
        aria-label="Add 15 seconds"
      >
        <Plus size={12} strokeWidth={3} />
        <span>15s</span>
      </button>

      {onResetTimer && (
        <button
          type="button"
          className="projection-timer-reset-btn"
          onClick={onResetTimer}
          title="Reset timer"
          aria-label="Reset timer"
        >
          <RotateCcw size={13} />
        </button>
      )}
    </div>
  );
}
