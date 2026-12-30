import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Clock,
  FolderTree,
  History,
  LoaderCircle,
  Search,
  Sparkles,
} from 'lucide-react';
import CurriculumSearchEngine from '../../CurriculumSearchEngine';
import CurriculumBrowsePanel from './CurriculumBrowsePanel';
import GroundingRail from './GroundingRail';
import { composeTeacherNotes } from './focusPresets';
import { getScrollBehavior } from '../../../../utils/scrollUtils';
import { useLearnAuthStore } from '../../learnAuthStore';
import '../LearnerNotesStudio.css';

const RECENT_INDICATORS_KEY = 'genesis_notes_studio_recent';
const MAX_RECENT = 4;

function loadRecentIndicators() {
  try {
    const raw = localStorage.getItem(RECENT_INDICATORS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

function isSameIndicator(a, b) {
  if (!a || !b) return false;
  if (a.id && b.id) return String(a.id) === String(b.id);
  return a.code === b.code;
}

function saveRecentIndicator(indicator) {
  if (!indicator?.code) return [];
  const next = [
    {
      id: indicator.id,
      code: indicator.code,
      description: indicator.description,
      subject: indicator.subject,
      level: indicator.level,
      strand: indicator.strand || '',
      sub_strand: indicator.sub_strand || '',
      standard: indicator.standard || '',
    },
    ...loadRecentIndicators().filter((item) => !isSameIndicator(item, indicator)),
  ].slice(0, MAX_RECENT);
  try {
    localStorage.setItem(RECENT_INDICATORS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  return next;
}

export default function NotesComposer({
  isPublic = false,
  standalone = false,
  draftId,
  isGenerating = false,
  rateLimitBlocked = false,
  savedCount = 0,
  onOpenSaved,
  onSwitchToLessonPlan,
  onGenerate,
}) {
  const learnProfile = useLearnAuthStore((s) => s.session?.profile);
  const [finderMode, setFinderMode] = useState('browse'); // 'browse' | 'search'
  const [selectedIndicator, setSelectedIndicator] = useState(null);
  const [languageVariant, setLanguageVariant] = useState(() => (
    typeof learnProfile?.preferred_dialect === 'string'
      ? learnProfile.preferred_dialect.trim()
      : ''
  ));
  const [sourcePreview, setSourcePreview] = useState(null);
  const [customGuidance, setCustomGuidance] = useState('');
  const [recentIndicators, setRecentIndicators] = useState(() => loadRecentIndicators());
  const [primaryBtnVisible, setPrimaryBtnVisible] = useState(false);
  const [selectionNonce, setSelectionNonce] = useState(0);
  const [highlightNextAction, setHighlightNextAction] = useState(false);
  const groundingRailRef = useRef(null);
  const primaryGenerateBtnRef = useRef(null);
  const languagePickerRef = useRef(null);
  const didPrefillDialectRef = useRef(false);

  useEffect(() => {
    if (didPrefillDialectRef.current || !learnProfile) return;
    const savedDialect = typeof learnProfile.preferred_dialect === 'string'
      ? learnProfile.preferred_dialect.trim()
      : '';
    if (savedDialect && !languageVariant) {
      setLanguageVariant(savedDialect);
    }
    didPrefillDialectRef.current = true;
  }, [learnProfile, languageVariant]);

  useEffect(() => {
    const target = primaryGenerateBtnRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setPrimaryBtnVisible(entry.isIntersecting);
        }
      },
      { threshold: 0.2 },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [selectedIndicator]);

  const handleSelectIndicator = useCallback((indicator) => {
    setSelectedIndicator((prev) => {
      if (prev && !isSameIndicator(prev, indicator)) {
        setCustomGuidance('');
        setSourcePreview(null);
      }
      return indicator;
    });
    if (indicator?.subject !== 'Ghanaian Language') {
      setLanguageVariant('');
    }
    setSelectionNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (selectionNonce === 0 || !selectedIndicator) return undefined;

    setHighlightNextAction(true);
    const highlightTimer = window.setTimeout(() => {
      setHighlightNextAction(false);
    }, 950);

    let innerRafId = null;
    let outerRafId = null;
    let delayTimer = null;

    const performScroll = () => {
      const railEl = groundingRailRef.current;
      if (!railEl) return;

      const needsLang = selectedIndicator.subject === 'Ghanaian Language' && !languageVariant;
      const actionEl = needsLang ? languagePickerRef.current : primaryGenerateBtnRef.current;
      const isStacked = window.matchMedia?.('(max-width: 960px)')?.matches ?? window.innerWidth <= 960;
      const behavior = getScrollBehavior();

      if (isStacked) {
        railEl.scrollIntoView({ behavior, block: 'start', inline: 'nearest' });
      } else {
        const railRect = railEl.getBoundingClientRect();
        const actionRect = actionEl?.getBoundingClientRect();
        if (railRect.top < 72 || railRect.top > window.innerHeight - 160) {
          railEl.scrollIntoView({ behavior, block: 'start', inline: 'nearest' });
        } else if (actionRect && (actionRect.bottom > window.innerHeight - 16 || actionRect.top < 72)) {
          actionEl.scrollIntoView({ behavior, block: 'nearest', inline: 'nearest' });
        }
      }

      railEl.focus({ preventScroll: true });
    };

    const isCompactViewport = window.matchMedia?.('(max-width: 768px)')?.matches ?? window.innerWidth <= 768;

    if (isCompactViewport) {
      delayTimer = window.setTimeout(() => {
        outerRafId = window.requestAnimationFrame(performScroll);
      }, 130);
    } else {
      outerRafId = window.requestAnimationFrame(() => {
        innerRafId = window.requestAnimationFrame(performScroll);
      });
    }

    return () => {
      window.clearTimeout(highlightTimer);
      if (delayTimer !== null) window.clearTimeout(delayTimer);
      if (outerRafId !== null) window.cancelAnimationFrame(outerRafId);
      if (innerRafId !== null) window.cancelAnimationFrame(innerRafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionNonce]);

  const handleLanguageVariantChange = useCallback((value) => {
    setLanguageVariant(value);
    if (!value) return;
    window.requestAnimationFrame(() => {
      const btn = primaryGenerateBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      if (rect.bottom > window.innerHeight - 16 || rect.top < 72) {
        btn.scrollIntoView({ behavior: getScrollBehavior(), block: 'nearest' });
      }
    });
  }, []);

  const needsLanguage = selectedIndicator?.subject === 'Ghanaian Language';
  const canGenerate = Boolean(
    selectedIndicator &&
    (!needsLanguage || languageVariant) &&
    !isGenerating &&
    !rateLimitBlocked,
  );

  const handleSubmit = useCallback(() => {
    if (!canGenerate || !selectedIndicator) return;
    setRecentIndicators(saveRecentIndicator(selectedIndicator));

    const teacherNotes = composeTeacherNotes(customGuidance);
    const hasUploadedContent = Boolean(sourcePreview?.content?.trim());

    onGenerate?.({
      indicator_id: selectedIndicator.id,
      indicator_code: selectedIndicator.code,
      subject: selectedIndicator.subject,
      language_variant: needsLanguage ? languageVariant : '',
      level: selectedIndicator.level,
      mode: 'learner_notes',
      duration_minutes: 60,
      class_size: 35,
      teacher_notes: teacherNotes,
      teacher_source_material: {
        mode: 'not_required',
        type: 'passage',
        title: '',
        content: '',
      },
      ...(hasUploadedContent
        ? {
            indicator_source_materials_by_code: {
              [selectedIndicator.code]: {
                content: sourcePreview.content.trim(),
                files: Array.isArray(sourcePreview.files) ? sourcePreview.files : [],
              },
            },
          }
        : {}),
      _ui_meta: {
        topic: selectedIndicator.sub_strand || selectedIndicator.description || '',
        strand: selectedIndicator.strand || '',
        sub_strand: selectedIndicator.sub_strand || '',
        indicator_description: selectedIndicator.description || '',
        has_source_material: hasUploadedContent,
      },
    });
  }, [
    canGenerate,
    selectedIndicator,
    customGuidance,
    sourcePreview,
    needsLanguage,
    languageVariant,
    onGenerate,
  ]);

  return (
    <section className="lns-composer" aria-labelledby="lns-composer-title">
      <header className="lns-composer-header">
        <div>
          <span className="lns-eyebrow">NaCCA Curriculum Grounded</span>
          <h1 id="lns-composer-title">Create Study Notes</h1>
          <p>
            Choose your class and subject or search any topic or official indicator code to generate detailed, structured study notes in seconds.
          </p>
        </div>

        <div className="lns-composer-header-actions">
          {onOpenSaved && (
            <button type="button" className="lns-ghost-btn" onClick={onOpenSaved}>
              <History size={16} aria-hidden="true" />
              <span>Saved Materials{savedCount > 0 ? ` (${savedCount})` : ''}</span>
            </button>
          )}
          {!standalone && onSwitchToLessonPlan && (
            <button type="button" className="lns-ghost-btn" onClick={onSwitchToLessonPlan}>
              <ArrowLeftRight size={16} aria-hidden="true" />
              <span>Switch to Weekly Lesson Plan</span>
            </button>
          )}
        </div>
      </header>

      {/* 1-Click Recent Topics */}
      {recentIndicators.length > 0 && (
        <div className="lns-recent-strip" aria-label="Recent indicators">
          <span className="lns-recent-label">
            <Clock size={13} aria-hidden="true" /> Recent:
          </span>
          <div className="lns-recent-pills">
            {recentIndicators.map((item) => {
              const active = isSameIndicator(selectedIndicator, item);
              const shortLabel = item.sub_strand || item.description;
              return (
                <button
                  key={item.id || item.code}
                  type="button"
                  className={`lns-recent-pill${active ? ' is-selected' : ''}`}
                  onClick={() => handleSelectIndicator(item)}
                  title={`${item.code}: ${item.description}`}
                >
                  <strong>{item.code}</strong>
                  <span>{shortLabel.length > 30 ? `${shortLabel.slice(0, 30)}…` : shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Single-Canvas Split Layout */}
      <div className="lns-composer-grid">
        <div className="lns-finder-panel">
          <div className="lns-finder-head">
            <h2>1. What topic are you creating the notes for?</h2>
            <div className="lns-mode-switch" role="tablist" aria-label="How to find a concept">
              <button
                type="button"
                role="tab"
                aria-selected={finderMode === 'search'}
                className={`lns-mode-tab${finderMode === 'search' ? ' is-active' : ''}`}
                onClick={() => setFinderMode('search')}
              >
                <Search size={15} aria-hidden="true" />
                <span>Search</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={finderMode === 'browse'}
                className={`lns-mode-tab${finderMode === 'browse' ? ' is-active' : ''}`}
                onClick={() => setFinderMode('browse')}
              >
                <FolderTree size={15} aria-hidden="true" />
                <span>Browse Classes/Subjects</span>
              </button>
            </div>
          </div>

          <div className="lns-finder-body">
            {finderMode === 'search' ? (
              <CurriculumSearchEngine
                mode="single"
                selectedIds={selectedIndicator?.id ? [selectedIndicator.id] : []}
                onSelectIndicator={handleSelectIndicator}
                placeholder="Search a topic (e.g. Basic 6 mensuration, photosynthesis, RME) or code..."
              />
            ) : (
              <CurriculumBrowsePanel
                selectedIndicator={selectedIndicator}
                onSelectIndicator={handleSelectIndicator}
              />
            )}
          </div>
        </div>

        <GroundingRail
          railRef={groundingRailRef}
          generateBtnRef={primaryGenerateBtnRef}
          languagePickerRef={languagePickerRef}
          highlightNextAction={highlightNextAction}
          selectedIndicator={selectedIndicator}
          onClearIndicator={() => setSelectedIndicator(null)}
          languageVariant={languageVariant}
          onLanguageVariantChange={handleLanguageVariantChange}
          sourcePreview={sourcePreview}
          onSourcePreviewChange={setSourcePreview}
          draftId={draftId}
          isPublic={isPublic}
          customGuidance={customGuidance}
          onCustomGuidanceChange={setCustomGuidance}
          isGenerating={isGenerating}
          rateLimitBlocked={rateLimitBlocked}
          onSubmit={handleSubmit}
        />
      </div>

      {/* Mobile Sticky Generate Bar — hidden whenever primary CTA is already visible */}
      {selectedIndicator && !primaryBtnVisible && (
        <div className="lns-mobile-generate-bar">
          <div className="lns-mobile-generate-meta">
            <span className="lns-code-chip">{selectedIndicator.code}</span>
            <span className="lns-mobile-generate-title">
              {selectedIndicator.sub_strand || selectedIndicator.subject}
            </span>
          </div>
          <button
            type="button"
            className="lns-generate-btn lns-generate-btn--compact"
            disabled={!canGenerate}
            onClick={handleSubmit}
          >
            {isGenerating ? (
              <LoaderCircle size={16} className="lns-spin" aria-hidden="true" />
            ) : (
              <Sparkles size={16} aria-hidden="true" />
            )}
            <span>{isGenerating ? 'Preparing...' : 'Generate Notes'}</span>
          </button>
        </div>
      )}
    </section>
  );
}
