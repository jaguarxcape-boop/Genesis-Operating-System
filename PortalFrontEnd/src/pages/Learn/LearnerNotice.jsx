import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

const TYPES = {
  error: { Icon: AlertCircle, label: 'Error' },
  warning: { Icon: AlertTriangle, label: 'Warning' },
  info: { Icon: Info, label: 'Information' },
  success: { Icon: CheckCircle2, label: 'Success' },
};

export default function LearnerNotice({ type, children, role, id, focusRef, className = '' }) {
  const { Icon, label } = TYPES[type];
  return (
    <div id={id} ref={focusRef} tabIndex={focusRef ? -1 : undefined} className={`learner-notice learner-notice--${type} ${className}`.trim()} role={role}>
      <Icon size={20} aria-hidden="true" />
      <div><strong>{label}</strong><p>{children}</p></div>
    </div>
  );
}
