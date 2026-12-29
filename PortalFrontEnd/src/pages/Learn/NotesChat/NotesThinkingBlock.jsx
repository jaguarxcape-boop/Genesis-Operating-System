import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

/**
 * Build calm, context-aware reasoning lines tailored to the user's selected
 * NaCCA indicator so the simulated thinking trace feels genuinely grounded.
 */
function buildThinkingSteps(meta = {}) {
  const code = meta.indicatorCode || meta.indicator_code || '';
  const level = meta.level || '';
  const subject = meta.subject || '';
  const topic = meta.topic || meta.subStrandName || meta.sub_strand || '';
  const languageVariant = meta.languageVariant || meta.language_variant || '';
  const hasSourceMaterial = Boolean(meta.hasSourceMaterial || meta.has_source_material);
  const description = meta.indicatorDescription || meta.indicator_description || '';

  const levelSubject = [level, subject].filter(Boolean).join(' ') || 'selected curriculum';
  const shortDesc = description.length > 90
    ? `${description.slice(0, 87).trim()}…`
    : description;

  const steps = [];
  if (code) {
    steps.push(`Locating NaCCA indicator ${code} for ${levelSubject}${topic ? ` — ${topic}` : ''}.`);
  } else {
    steps.push(`Reviewing the curriculum scope for ${levelSubject}${topic ? ` — ${topic}` : ''}.`);
  }

  if (shortDesc) {
    steps.push(`Focusing the lesson notes around: “${shortDesc}”.`);
  }

  if (hasSourceMaterial) {
    steps.push('Reading your attached source material and aligning key points with the indicator.');
  } else {
    steps.push('Identifying the core concepts, definitions, and prerequisite ideas learners need first.');
  }

  if (languageVariant) {
    steps.push(`Checking appropriate ${languageVariant} terminology and classroom-ready phrasing.`);
  } else {
    steps.push('Selecting everyday Ghanaian examples to make abstract steps concrete and memorable.');
  }

  steps.push('Drafting step-by-step explanations, worked examples, and common learner misconceptions.');
  steps.push('Organizing key terms, hands-on activity, and a clear summary for study and board copy.');

  return steps;
}

/**
 * ChatGPT-style simulated thinking accordion:
 * - While `isThinking`: shimmering "Thinking" header with live elapsed seconds
 *   and an expandable hairline reasoning rail that types context-aware thoughts.
 * - After completion (`thoughtSeconds > 0`): collapses into "Thought for Xs".
 */
export default function NotesThinkingBlock({
  isThinking = false,
  thoughtSeconds = 0,
  expanded = false,
  onToggleExpanded,
  meta = null,
  autoRetryState = null,
  liveLabel = '',
}) {
  const steps = useMemo(() => buildThinkingSteps(meta || {}), [meta]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [typedBudget, setTypedBudget] = useState(0);
  const rafRef = useRef(null);
  const pauseUntilRef = useRef(0);
  const lastFrameRef = useRef(0);
  const accRef = useRef(0);
  const prevStepCountRef = useRef(0);

  const totalChars = useMemo(
    () => steps.reduce((sum, line) => sum + line.length, 0),
    [steps],
  );

  // Live 1s elapsed timer while waiting for the API
  useEffect(() => {
    if (!isThinking) return undefined;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.max(1, Math.round((Date.now() - startedAt) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isThinking]);

  // Smooth calm typing progression for the reasoning steps while thinking
  useEffect(() => {
    if (!isThinking || totalChars <= 0) return undefined;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduceMotion) {
      const t = window.setTimeout(() => setTypedBudget(totalChars), 0);
      return () => window.clearTimeout(t);
    }

    lastFrameRef.current = 0;
    pauseUntilRef.current = 0;
    accRef.current = 0;
    prevStepCountRef.current = 0;

    // Precompute step end offsets for gentle pauses between thoughts
    const boundaries = [];
    let running = 0;
    for (const line of steps) {
      running += line.length;
      boundaries.push(running);
    }

    const tick = (now) => {
      if (!lastFrameRef.current) {
        lastFrameRef.current = now;
      }
      const deltaMs = Math.min(80, now - lastFrameRef.current);
      lastFrameRef.current = now;

      if (now >= pauseUntilRef.current) {
        const charsPerSec = 68;
        accRef.current += (charsPerSec * deltaMs) / 1000;
        const nextBudget = Math.min(totalChars, Math.floor(accRef.current));

        const crossed = boundaries.findIndex((b) => nextBudget >= b && boundaries.indexOf(b) >= prevStepCountRef.current);
        if (crossed >= 0) {
          prevStepCountRef.current = crossed + 1;
          if (nextBudget < totalChars) {
            pauseUntilRef.current = now + 720;
          }
        }

        setTypedBudget((prev) => (prev === nextBudget ? prev : nextBudget));
        if (nextBudget >= totalChars) {
          return;
        }
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isThinking, steps, totalChars]);

  if (!isThinking && thoughtSeconds <= 0) {
    return null;
  }

  const visibleSteps = (() => {
    if (!isThinking) return steps;
    const out = [];
    let remaining = typedBudget;
    for (const line of steps) {
      if (remaining <= 0) break;
      if (remaining >= line.length) {
        out.push(line);
        remaining -= line.length;
      } else {
        out.push(line.slice(0, remaining));
        remaining = 0;
      }
    }
    return out;
  })();

  const allStepsTyped = isThinking && typedBudget >= totalChars;

  return (
    <div className="gptn-thinking-block" aria-live="polite">
      <button
        type="button"
        className="gptn-thinking-toggle"
        aria-expanded={expanded}
        onClick={onToggleExpanded}
      >
        {isThinking ? (
          <>
            <span className="gptn-thinking-shimmer">Thinking</span>
            <span className="gptn-thinking-elapsed">{elapsedSeconds}s</span>
          </>
        ) : (
          <span className="gptn-thinking-done-label">
            Thought for {thoughtSeconds} {thoughtSeconds === 1 ? 'second' : 'seconds'}
          </span>
        )}
        {expanded ? (
          <ChevronDown size={15} className="gptn-thinking-chevron" aria-hidden="true" />
        ) : (
          <ChevronRight size={15} className="gptn-thinking-chevron" aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <div className="gptn-thinking-rail">
          {visibleSteps.map((line, idx) => (
            <p key={idx} className="gptn-thinking-step">{line}</p>
          ))}
          {isThinking && liveLabel && (
            <p className="gptn-thinking-step">{liveLabel}</p>
          )}
          {allStepsTyped && !liveLabel && !autoRetryState?.active && (
            <p className="gptn-thinking-step gptn-thinking-pulse">
              Finalizing study notes and NaCCA alignment…
            </p>
          )}
          {autoRetryState?.active && (
            <p className="gptn-thinking-retry" role="status">
              {autoRetryState.reason} — retrying automatically (attempt {autoRetryState.attempt} of {autoRetryState.maxRetries}, {autoRetryState.secondsRemaining}s).
            </p>
          )}
        </div>
      )}
    </div>
  );
}
