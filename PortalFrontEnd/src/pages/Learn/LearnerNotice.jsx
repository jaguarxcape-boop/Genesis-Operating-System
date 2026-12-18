import { AlertCircle, AlertTriangle, CheckCircle2, Info, Sparkles } from 'lucide-react';

const TYPES = {
  error: { Icon: AlertCircle, label: 'Error' },
  warning: { Icon: AlertTriangle, label: 'Warning' },
  info: { Icon: Info, label: 'Information' },
  success: { Icon: CheckCircle2, label: 'Success' },
  calm: { Icon: Sparkles, label: '' },
};

export default function LearnerNotice({ type, title, actions, children, role, ariaLive, id, focusRef, className = '' }) {
  const { Icon, label } = TYPES[type] || TYPES.info;
  const heading = title === undefined ? label : title;
  return (
    <div
      id={id}
      ref={focusRef}
      tabIndex={focusRef ? -1 : undefined}
      className={`learner-notice learner-notice--${type} ${className}`.trim()}
      role={role}
      aria-live={ariaLive}
    >
      <Icon size={22} aria-hidden="true" />
      <div className="learner-notice-body">
        {heading && <strong>{heading}</strong>}
        <p>{children}</p>
        {actions && <div className="learner-notice-actions">{actions}</div>}
      </div>
    </div>
  );
}
