import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, Loader2, Check, RefreshCw, X, Lightbulb, Target, AlignLeft, ShieldCheck } from 'lucide-react';
import { runCopilotAction } from '../../../api/staff/lessons';
import { richValueToPlainText } from './richText';

const QUICK_HELP_PRESETS = [
  {
    id: 'regenerate_field',
    label: 'Regenerate this section',
    description: 'Create a fresh version of this part only; review before applying.',
    Icon: RefreshCw,
  },
  {
    id: 'enrich_field',
    label: 'Enrich & Expand',
    description: 'Add detail, clarity, and steps for learners.',
    Icon: Sparkles,
  },
  {
    id: 'align_nacca',
    label: 'NaCCA / GES Align',
    description: "Rephrase using Bloom's Taxonomy action verbs.",
    Icon: Target,
  },
  {
    id: 'generate_example',
    label: 'Generate Sample Question',
    description: 'Provide a model question or exercise.',
    Icon: Lightbulb,
  },
  {
    id: 'simplify',
    label: 'Simplify Wording',
    description: 'Make instructions crystal clear.',
    Icon: AlignLeft,
  },
  {
    id: 'fix_grammar',
    label: 'Fix Grammar & Style',
    description: 'Clean up spelling, punctuation, and tone.',
    Icon: ShieldCheck,
  },
];

export default function QuickHelpPopover({
  currentValue = '',
  onApply,
  sectionLabel = 'Field',
  buttonLabel = 'Quick Help',
  className = '',
  subject = '',
  languageVariant = '',
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestion, setSuggestion] = useState('');
  const [notice, setNotice] = useState('');
  const popoverRef = useRef(null);

  // Close when clicking outside
  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const handleAction = async (preset) => {
    setLoading(true);
    setSuggestion('');
    setNotice('');
    try {
      const cleanText = typeof currentValue === 'string'
        ? richValueToPlainText(currentValue)
        : String(currentValue || '');

      const res = await runCopilotAction({
        action: preset.id,
        current_text: cleanText,
        section_label: sectionLabel,
        ...(subject ? { subject } : {}),
        ...(languageVariant ? { language_variant: languageVariant } : {}),
      });

      const rawResult = typeof res?.result_text === 'string' ? res.result_text.trim() : '';
      if (!res?.success || !rawResult) {
        throw new Error(res?.message || 'No suggestion was returned. Your text has not been changed.');
      }
      setSuggestion(rawResult);
      if (res?.fallback_used) {
        setNotice(res.message || 'AI suggestions are temporarily unavailable. Review this built-in suggestion before applying.');
      }
    } catch (err) {
      console.error('Quick help request failed:', err);
      setNotice(err?.message || 'Quick Assist could not connect just now. Your text is safe and unchanged. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`quick-help-wrap ${className}`} ref={popoverRef}>
      <button
        type="button"
        className="qh-trigger-btn no-print"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen(!open)}
        title={`Quick Help for ${sectionLabel}`}
        aria-label={`Quick Help for ${sectionLabel}`}
      >
        <Sparkles size={13} className="qh-sparkle-icon" />
        <span>{buttonLabel}</span>
      </button>

      {open && (
        <div className="qh-popover no-print">
          <div className="qh-header">
            <span className="qh-header-title">
              <Sparkles size={14} className="qh-header-sparkle" />
              Quick Assist
            </span>
            <button
              type="button"
              className="qh-header-close"
              onClick={() => { setOpen(false); setSuggestion(''); setNotice(''); }}
              title="Close Quick Assist"
              aria-label="Close Quick Assist"
            >
              <X size={14} />
            </button>
          </div>

          {!suggestion && <p className="qh-intro">Choose a helpful change for this part of your plan.</p>}

          {notice && (
            <div className="qh-notice" role="status">
              {notice}
            </div>
          )}

          {!suggestion && !loading && (
            <div className="qh-action-list">
              {QUICK_HELP_PRESETS.map((preset) => {
                const Icon = preset.Icon;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleAction(preset)}
                    className="qh-action-item"
                  >
                    <div className="qh-action-badge">
                      <Icon size={14} />
                    </div>
                    <div className="qh-action-body">
                      <div className="qh-action-title">{preset.label}</div>
                      <div className="qh-action-desc">{preset.description}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {loading && (
            <div className="qh-loading">
              <Loader2 size={20} className="qh-spinner" />
              <span className="qh-loading-text">Generating quick suggestion...</span>
            </div>
          )}

          {suggestion && !loading && (
            <div className="qh-result-wrapper">
              <div className="qh-result-box plain-text-content">{suggestion}</div>
              <div className="qh-result-footer">
                <button
                  type="button"
                  onClick={() => {
                    onApply(suggestion);
                    setOpen(false);
                    setSuggestion('');
                    setNotice('');
                  }}
                  className="qh-apply-btn"
                >
                  <Check size={14} /> Apply to Field
                </button>
                <button
                  type="button"
                  onClick={() => { setSuggestion(''); setNotice(''); }}
                  className="qh-retry-btn"
                  title="Try another action"
                >
                  <RefreshCw size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
