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
  const [finderMode, setFinderMode] = useState('search'); // 'search' | 'browse'
  const [selectedIndicator, setSelectedIndicator] = useState(null);
  const [languageVariant, setLanguageVariant] = useState('');
  const [sourcePreview, setSourcePreview] = useState(null);
  const [customGuidance, setCustomGuidance] = useState('');
  const [recentIndicators, setRecentIndicators] = useState(() => loadRecentIndicators());
  const [primaryBtnVisible, setPrimaryBtnVisible] = useState(false);
  const groundingRailRef = useRef(null);
  const primaryGenerateBtnRef = useRef(null);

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
    window.requestAnimationFrame(() => {
      const target = groundingRailRef.current;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const isOffscreen = rect.top < 72 || rect.top > window.innerHeight - 160;
      if (window.innerWidth < 960 || isOffscreen) {
        const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({
          behavior: reduceMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      }
      target.focus({ preventScroll: true });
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
            Search any topic or official indicator code to generate detailed, structured study notes in seconds.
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
            <h2>1. Find your NaCCA concept</h2>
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
                <span>Browse tree</span>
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
          selectedIndicator={selectedIndicator}
          onClearIndicator={() => setSelectedIndicator(null)}
          languageVariant={languageVariant}
          onLanguageVariantChange={setLanguageVariant}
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
