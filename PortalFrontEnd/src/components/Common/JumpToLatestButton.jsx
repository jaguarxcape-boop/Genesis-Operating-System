import React from 'react';
import { ArrowDown } from 'lucide-react';
import { useSound } from '../../hooks/useSound';
import './JumpToLatestButton.css';

/**
 * Floating glassmorphic pill for resuming live auto-follow when the user has
 * scrolled up during AI streaming (Study Notes, Follow-Up Chat, Lesson Planner,
 * or Assessment Question Generator).
 */
export function JumpToLatestButton({
  visible = false,
  onClick,
  label = 'Jump to latest',
  ariaLabel,
  placement = 'fixed',
  bottomOffset,
  className = '',
  style,
  ...rest
}) {
  const { playNavigate } = useSound();

  if (!visible) {
    return null;
  }

  const handleClick = (event) => {
    playNavigate();
    onClick?.(event);
  };

  const resolvedBottomOffset =
    typeof bottomOffset === 'number' ? `${bottomOffset}px` : bottomOffset;

  const wrapperStyle = resolvedBottomOffset
    ? { '--jump-to-latest-bottom-override': resolvedBottomOffset, ...style }
    : style;

  const placementClass = placement === 'sticky'
    ? 'jump-to-latest-wrap--sticky'
    : 'jump-to-latest-wrap--fixed';

  return (
    <div
      className={`jump-to-latest-wrap ${placementClass} ${className}`.trim()}
      style={wrapperStyle}
      aria-live="off"
    >
      <button
        type="button"
        className="jump-to-latest-btn"
        onClick={handleClick}
        aria-label={ariaLabel || label}
        aria-live="off"
        {...rest}
      >
        <span className="jump-to-latest-btn__icon-wrap" aria-hidden="true">
          <ArrowDown className="jump-to-latest-btn__icon" size={16} strokeWidth={2.2} />
        </span>
        <span className="jump-to-latest-btn__label">{label}</span>
      </button>
    </div>
  );
}

export default JumpToLatestButton;
