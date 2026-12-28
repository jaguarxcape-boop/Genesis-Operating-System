import { useState } from 'react';
import { ChevronDown, ChevronUp, FilePenLine } from 'lucide-react';

export default function FocusPresetChips({
  customGuidance = '',
  onCustomGuidanceChange,
}) {
  const [showCustom, setShowCustom] = useState(Boolean(customGuidance.trim()));
  const hasCustom = Boolean(customGuidance.trim());

  return (
    <div className="lns-optional-item">
      <button
        type="button"
        className={`lns-optional-row${hasCustom ? ' has-value' : ''}`}
        aria-expanded={showCustom}
        onClick={() => setShowCustom((prev) => !prev)}
      >
        <FilePenLine size={16} aria-hidden="true" />
        <span className="lns-optional-row-label">
          Enter Additional Content You Want The Notes To Cover
        </span>
        <span className="lns-optional-tag">{hasCustom ? 'Added' : 'Optional'}</span>
        {showCustom ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
      </button>

      {showCustom && (
        <div className="lns-optional-drawer">
          <textarea
            className="lns-textarea"
            value={customGuidance}
            onChange={(event) => onCustomGuidanceChange(event.target.value)}
            rows={3}
            maxLength={1200}
            placeholder="e.g. Compare with real farm measurements or focus on solving word problems."
            aria-label="Enter additional content you want the notes to cover"
          />
          <span className="lns-char-count">{customGuidance.length}/1200</span>
        </div>
      )}
    </div>
  );
}
