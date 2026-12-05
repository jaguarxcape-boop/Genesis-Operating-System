import { AlertCircle, X } from 'lucide-react';

export default function ProjectionToast({ message, onDismiss }) {
  if (!message) return null;

  return (
    <div className="projection-toast-banner" role="alert">
      <AlertCircle size={18} className="projection-toast-icon" />
      <span className="projection-toast-text">{message}</span>
      <button
        type="button"
        className="projection-toast-close"
        onClick={onDismiss}
        aria-label="Dismiss warning"
      >
        <X size={15} />
      </button>
    </div>
  );
}
