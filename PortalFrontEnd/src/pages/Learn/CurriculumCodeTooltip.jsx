import { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { explainCurriculumCode } from './curriculumCodeHelp';

/**
 * Displays a curriculum code with an interactive tooltip explaining each
 * segment (Level . Strand . Sub-Strand . Content Standard . Indicator).
 */
export default function CurriculumCodeTooltip({ code, className = '', interactive = true }) {
  const info = explainCurriculumCode(code);
  const [open, setOpen] = useState(false);
  const tooltipId = useId();
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (!code) return null;
  if (!info) {
    return <span className={`font-mono ${className}`}>{code}</span>;
  }

  if (!interactive) {
    return (
      <span
        className={`inline-flex items-center gap-1 font-mono underline decoration-dotted underline-offset-2 ${className}`}
        title={`NaCCA Code: ${info.summary}`}
      >
        <span>{info.code}</span>
        <HelpCircle className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
      </span>
    );
  }

  return (
    <span
      ref={wrapRef}
      className={`relative inline-flex items-center gap-1 ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <strong className="font-mono text-fg-primary">{info.code}</strong>
      <button
        type="button"
        aria-label={`Explain curriculum code ${info.code}: ${info.summary}`}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-fg-muted transition-colors hover:bg-accent-soft hover:text-accent focus-visible:outline-2 focus-visible:outline-accent"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {open && (
        <span
          id={tooltipId}
          role="tooltip"
          className="absolute left-0 top-full z-50 mt-1.5 w-64 rounded-xl border border-border-subtle bg-surface-raised p-3 text-left text-xs shadow-lg"
        >
          <span className="mb-1.5 block font-display text-[11px] font-bold uppercase tracking-wider text-accent">
            What {info.code} means
          </span>
          <span className="block space-y-1">
            {info.breakdown.map((item) => (
              <span key={`${item.label}-${item.token}`} className="flex items-center justify-between gap-2 text-fg-secondary">
                <span className="font-mono font-bold text-fg-primary">{item.token}</span>
                <span>{item.meaning}</span>
              </span>
            ))}
          </span>
        </span>
      )}
    </span>
  );
}
