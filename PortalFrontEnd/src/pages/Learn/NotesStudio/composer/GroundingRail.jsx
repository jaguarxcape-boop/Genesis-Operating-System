import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  LoaderCircle,
  Paperclip,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import TeacherSourceUpload from '../../../Staff/LessonPlanner/CurriculumWizard/TeacherSourceUpload';
import FocusPresetChips from './FocusPresetChips';

const GHANAIAN_LANGUAGES = ['Asante Twi', 'Akuapem Twi', 'Fante'];

export default function GroundingRail({
  railRef,
  generateBtnRef,
  languagePickerRef,
  highlightNextAction = false,
  selectedIndicator,
  onClearIndicator,
  languageVariant,
  onLanguageVariantChange,
  sourcePreview,
  onSourcePreviewChange,
  draftId,
  isPublic,
  customGuidance,
  onCustomGuidanceChange,
  isGenerating,
  rateLimitBlocked,
  onSubmit,
}) {
  const [uploadExpanded, setUploadExpanded] = useState(
    Boolean(sourcePreview?.sources?.length),
  );
  const fileCount = sourcePreview?.sources?.length || 0;
  const needsLanguage = selectedIndicator?.subject === 'Ghanaian Language';
  const missingLanguage = needsLanguage && !languageVariant;
  const canGenerate = Boolean(
    selectedIndicator &&
    !missingLanguage &&
    !isGenerating &&
    !rateLimitBlocked,
  );

  return (
    <aside
      ref={railRef}
      tabIndex={-1}
      className="lns-grounding-rail"
      aria-label="Study notes setup and generate"
    >
      <div className={`lns-grounding-card${highlightNextAction ? ' is-just-selected' : ''}`}>
        <div className="lns-grounding-card-head">
          <span className={`lns-source-badge${!selectedIndicator ? ' is-neutral' : missingLanguage ? ' is-warning' : ''}`}>
            <ShieldCheck size={14} aria-hidden="true" />
            {!selectedIndicator
              ? 'Step 2 · Select a concept'
              : missingLanguage
                ? 'Step 2 · Choose language'
                : 'Step 2 · Ready to generate'}
          </span>
          {selectedIndicator && (
            <button
              type="button"
              className="lns-link-btn"
              onClick={onClearIndicator}
            >
              <RotateCcw size={13} aria-hidden="true" /> Change
            </button>
          )}
        </div>

        <div className="lns-grounding-heading-block">
          <h2 className="lns-grounding-title">
            {selectedIndicator
              ? missingLanguage
                ? 'Pick a language variety to continue'
                : 'Ready to generate your study notes'
              : 'Choose a concept first'}
          </h2>
          <p className="lns-grounding-subtitle">
            {selectedIndicator
              ? missingLanguage
                ? 'Select the Ghanaian Language variety below, then generate your study notes.'
                : 'Add optional files or extra content below if needed, then click Generate Study Notes.'
              : 'Pick a NaCCA topic or indicator on the left to unlock generation.'}
          </p>
        </div>

        {selectedIndicator ? (
          <div className="lns-selected-grounding">
            <div className="lns-selected-meta-line">
              <span className="lns-selected-meta-text">
                {selectedIndicator.level} · {selectedIndicator.subject}
              </span>
              <span className="lns-code-chip">{selectedIndicator.code}</span>
            </div>
            <p className="lns-selected-desc">{selectedIndicator.description}</p>
            {(selectedIndicator.strand || selectedIndicator.sub_strand) && (
              <p className="lns-selected-crumb">
                {[selectedIndicator.strand, selectedIndicator.sub_strand].filter(Boolean).join(' → ')}
              </p>
            )}

            {needsLanguage && (
              <div ref={languagePickerRef} className="lns-language-picker">
                <div className="lns-grounding-subhead">
                  <span className="lns-browse-step-label">Ghanaian Language variety</span>
                  <span className="lns-required-tag">Required</span>
                </div>
                <div className="lns-pill-row" role="group" aria-label="Ghanaian Language variety">
                  {GHANAIAN_LANGUAGES.map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      className={`lns-choice-pill${languageVariant === lang ? ' is-selected' : ''}`}
                      aria-pressed={languageVariant === lang}
                      onClick={() => onLanguageVariantChange(lang)}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="lns-grounding-empty">
            <p>
              Search a topic or browse the NaCCA curriculum on the left to ground your study notes in an official indicator.
            </p>
          </div>
        )}

        {/* Optional Extras — clearly separated above the bottom CTA */}
        <div className="lns-optional-section">
          <div className="lns-optional-divider">
            <span>Optional extras — skip if you don’t need them</span>
          </div>

          <div className="lns-optional-item">
            <button
              type="button"
              className={`lns-optional-row${fileCount > 0 ? ' has-value' : ''}`}
              aria-expanded={uploadExpanded}
              onClick={() => setUploadExpanded((prev) => !prev)}
            >
              <Paperclip size={16} aria-hidden="true" />
              <span className="lns-optional-row-label">
                {fileCount > 0
                  ? `${fileCount} source ${fileCount === 1 ? 'file' : 'files'} attached`
                  : 'Attach textbook pages, PDF, or photo'}
              </span>
              <span className="lns-optional-tag">{fileCount > 0 ? 'Manage' : 'Optional'}</span>
              {uploadExpanded ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
            </button>

            {uploadExpanded && (
              <div className="lns-optional-drawer">
                <TeacherSourceUpload
                  draftId={draftId}
                  isPublic={isPublic}
                  preview={sourcePreview}
                  onPreviewChange={onSourcePreviewChange}
                />
              </div>
            )}
          </div>

          <FocusPresetChips
            customGuidance={customGuidance}
            onCustomGuidanceChange={onCustomGuidanceChange}
          />
        </div>

        {/* Primary Generate Action — bottom of card after optional extras */}
        <div className="lns-primary-cta-block">
          <button
            ref={generateBtnRef}
            type="button"
            className="lns-generate-btn"
            disabled={!canGenerate}
            onClick={onSubmit}
          >
            {isGenerating ? (
              <>
                <LoaderCircle size={18} className="lns-spin" aria-hidden="true" />
                <span>Preparing study notes...</span>
              </>
            ) : (
              <>
                <Sparkles size={18} aria-hidden="true" />
                <span>Generate Study Notes</span>
              </>
            )}
          </button>

          <p className="lns-included-caption">
            <Check size={14} aria-hidden="true" />
            <span>
              Automatically includes worked examples, Ghanaian examples, step-by-step explanations &amp; exam focus.
            </span>
          </p>

          {rateLimitBlocked && (
            <p className="lns-validation-hint" role="status">
              Generation is temporarily paused due to rate limits. Please wait a moment and try again.
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
