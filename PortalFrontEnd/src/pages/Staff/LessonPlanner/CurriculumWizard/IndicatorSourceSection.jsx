import { useId, useState } from 'react';
import {
  Briefcase,
  Check,
  ChevronDown,
  FileText,
  ImagePlus,
  Trash2,
  Upload,
} from 'lucide-react';
import TeacherSourceUpload from './TeacherSourceUpload';
import { getSourceMaterialTypes } from './sourceMaterialTypes';
import { playSound } from '../../../../utils/soundEngine';

const MAX_TEACHER_SOURCE_CONTENT_LENGTH = 100_000;

export default function IndicatorSourceSection({
  indicator,
  identity,
  selectedSubject = '',
  poetryContext = false,
  isPublic = false,
  draftId = '',
  preview = null,
  teacherMaterial = null,
  hasLegacySourceMaterial = false,
  onPreviewChange,
  onTeacherMaterialChange,
  onAttachLegacySourcePreview,
}) {
  const idPrefix = `ind-src-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const materialTypes = getSourceMaterialTypes(selectedSubject, { poetryContext });
  const defaultType = poetryContext ? 'poem' : (materialTypes[0]?.value || 'other');
  const [draftType, setDraftType] = useState(
    () => (materialTypes.some(({ value }) => value === teacherMaterial?.type) ? teacherMaterial.type : defaultType),
  );
  const resolvedType = poetryContext
    ? 'poem'
    : (materialTypes.some(({ value }) => value === teacherMaterial?.type)
      ? teacherMaterial.type
      : (materialTypes.some(({ value }) => value === draftType) ? draftType : defaultType));

  const normalizedMaterial = {
    mode: ['teacher_provided', 'teacher_will_select'].includes(teacherMaterial?.mode)
      ? teacherMaterial.mode
      : 'not_required',
    type: resolvedType,
    title: typeof teacherMaterial?.title === 'string' ? teacherMaterial.title : '',
    content: typeof teacherMaterial?.content === 'string' ? teacherMaterial.content : '',
  };

  const uploadedFileCount = preview?.sources?.length || preview?.files?.length || 0;
  const hasUploadedSource = Boolean(preview?.content?.trim() || uploadedFileCount > 0);
  const hasPastedMaterial = Boolean(
    normalizedMaterial.mode === 'teacher_provided' && normalizedMaterial.content.trim(),
  );
  const hasTeacherWillSelect = normalizedMaterial.mode === 'teacher_will_select';
  const hasAnySource = hasUploadedSource || hasPastedMaterial || hasTeacherWillSelect;

  const [activeTab, setActiveTab] = useState(() => {
    if (hasTeacherWillSelect) return 'bring_own';
    if (hasPastedMaterial && !hasUploadedSource) return 'paste';
    return 'upload';
  });

  const activeTypeLabel = materialTypes.find(
    ({ value }) => value === normalizedMaterial.type,
  )?.label || 'Material';

  const summaryParts = [];
  if (uploadedFileCount > 0) {
    summaryParts.push(`${uploadedFileCount} uploaded ${uploadedFileCount === 1 ? 'file' : 'files'}`);
  } else if (hasUploadedSource) {
    summaryParts.push('Saved extracted text');
  }
  if (hasPastedMaterial) {
    summaryParts.push(
      normalizedMaterial.title.trim()
        ? `${activeTypeLabel}: ${normalizedMaterial.title.trim()}`
        : `${activeTypeLabel} pasted`,
    );
  } else if (hasTeacherWillSelect) {
    summaryParts.push(`Teacher to bring: ${activeTypeLabel}`);
  }
  if (!summaryParts.length && hasLegacySourceMaterial) {
    summaryParts.push('Unassigned saved sources available');
  }

  const updateMaterial = (updates) => {
    const next = {
      ...normalizedMaterial,
      ...updates,
    };
    if (poetryContext && next.mode !== 'not_required') {
      next.type = 'poem';
    }
    onTeacherMaterialChange?.(next);
  };

  const handlePasteContentChange = (value) => {
    const hasText = Boolean(value.trim());
    updateMaterial({
      content: value,
      mode: hasText ? 'teacher_provided' : 'not_required',
    });
  };

  const handleClearPastedMaterial = () => {
    playSound('tap');
    setDraftType(defaultType);
    onTeacherMaterialChange?.({
      mode: 'not_required',
      type: defaultType,
      title: '',
      content: '',
    });
  };

  const handleToggleBringOwn = (checked) => {
    playSound('select');
    if (checked) {
      updateMaterial({
        mode: 'teacher_will_select',
        type: poetryContext ? 'poem' : normalizedMaterial.type,
        title: '',
        content: '',
      });
    } else {
      setDraftType(defaultType);
      onTeacherMaterialChange?.({
        mode: 'not_required',
        type: defaultType,
        title: '',
        content: '',
      });
    }
  };

  return (
    <details
      className="indicator-source-disclosure"
      data-has-source={hasAnySource}
    >
      <summary>
        <ImagePlus size={16} aria-hidden="true" />
        <span>
          <strong>
            {poetryContext
              ? 'Add poem or source material (Optional)'
              : 'Add source material (Optional)'}
          </strong>
          {summaryParts.length > 0 ? (
            <small>{summaryParts.join(' · ')}</small>
          ) : (
            <small>Upload PDFs/photos, paste a text or classroom material, or choose adaptable activities for {indicator.code}.</small>
          )}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>

      <div className="indicator-source-disclosure-content">
        <div
          className="indicator-source-tabs"
          role="tablist"
          aria-label={`Source material options for ${indicator.code}`}
        >
          <button
            type="button"
            role="tab"
            id={`${idPrefix}-tab-upload`}
            aria-selected={activeTab === 'upload'}
            aria-controls={`${idPrefix}-panel-upload`}
            className={`indicator-source-tab${activeTab === 'upload' ? ' is-active' : ''}${hasUploadedSource ? ' has-value' : ''}`}
            onClick={() => {
              playSound('tap');
              setActiveTab('upload');
            }}
          >
            <Upload size={14} aria-hidden="true" />
            <span>Upload files</span>
            {uploadedFileCount > 0 && (
              <span className="indicator-source-tab-badge">{uploadedFileCount}</span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            id={`${idPrefix}-tab-paste`}
            aria-selected={activeTab === 'paste'}
            aria-controls={`${idPrefix}-panel-paste`}
            className={`indicator-source-tab${activeTab === 'paste' ? ' is-active' : ''}${hasPastedMaterial ? ' has-value' : ''}`}
            onClick={() => {
              playSound('tap');
              setActiveTab('paste');
            }}
          >
            <FileText size={14} aria-hidden="true" />
            <span>Paste or describe</span>
            {hasPastedMaterial && (
              <span className="indicator-source-tab-badge" aria-label="Material added">
                <Check size={11} strokeWidth={3} aria-hidden="true" />
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            id={`${idPrefix}-tab-bring-own`}
            aria-selected={activeTab === 'bring_own'}
            aria-controls={`${idPrefix}-panel-bring-own`}
            className={`indicator-source-tab${activeTab === 'bring_own' ? ' is-active' : ''}${hasTeacherWillSelect ? ' has-value' : ''}`}
            onClick={() => {
              playSound('tap');
              setActiveTab('bring_own');
            }}
          >
            <Briefcase size={14} aria-hidden="true" />
            <span>I&apos;ll bring my own</span>
            {hasTeacherWillSelect && (
              <span className="indicator-source-tab-badge" aria-label="Selected">
                <Check size={11} strokeWidth={3} aria-hidden="true" />
              </span>
            )}
          </button>
        </div>

        {/* Tab 1: File uploads (PDF, DOCX, JPG, PNG) */}
        {activeTab === 'upload' && (
          <div
            role="tabpanel"
            id={`${idPrefix}-panel-upload`}
            aria-labelledby={`${idPrefix}-tab-upload`}
            className="indicator-source-panel"
          >
            {hasLegacySourceMaterial && !hasUploadedSource && (
              <div className="indicator-source-legacy-notice">
                <p>
                  This draft has saved sources from an earlier version that are not assigned to an indicator.
                  They will not be sent to AI unless you attach them here.
                </p>
                <button
                  type="button"
                  onClick={() => onAttachLegacySourcePreview?.(identity)}
                >
                  Attach saved sources to {indicator.code}
                </button>
              </div>
            )}
            <TeacherSourceUpload
              isPublic={isPublic}
              draftId={draftId}
              preview={preview}
              onPreviewChange={onPreviewChange}
            />
          </div>
        )}

        {/* Tab 2: Paste text or describe physical classroom material */}
        {activeTab === 'paste' && (
          <div
            role="tabpanel"
            id={`${idPrefix}-panel-paste`}
            aria-labelledby={`${idPrefix}-tab-paste`}
            className="indicator-source-panel indicator-source-paste-panel"
          >
            <p className="indicator-source-panel-hint">
              {poetryContext
                ? 'Paste the exact poem you want learners to study for this indicator. GenesisOS will use it for AI drafting and activities without inventing lines.'
                : 'Paste a specific text (poem, passage, story) or describe physical classroom materials (apparatus, manipulatives, maps, artefacts) for this indicator.'}
            </p>

            <div className="source-material-fields">
              <label htmlFor={`${idPrefix}-type`}>Material type</label>
              <select
                id={`${idPrefix}-type`}
                className="logistics-input"
                value={normalizedMaterial.type}
                onChange={(event) => {
                  const nextType = event.target.value;
                  setDraftType(nextType);
                  if (normalizedMaterial.content.trim() || normalizedMaterial.title.trim()) {
                    updateMaterial({
                      type: nextType,
                      mode: normalizedMaterial.content.trim() ? 'teacher_provided' : normalizedMaterial.mode,
                    });
                  }
                }}
              >
                <optgroup label={`${selectedSubject || 'General'} materials`}>
                  {materialTypes.map((materialType) => (
                    <option key={materialType.value} value={materialType.value}>
                      {materialType.label}
                    </option>
                  ))}
                </optgroup>
              </select>

              <label htmlFor={`${idPrefix}-title`}>
                Title or short description <span>(optional)</span>
              </label>
              <input
                id={`${idPrefix}-title`}
                className="logistics-input"
                type="text"
                maxLength={200}
                value={normalizedMaterial.title}
                onChange={(event) => updateMaterial({
                  title: event.target.value,
                  mode: normalizedMaterial.content.trim() ? 'teacher_provided' : normalizedMaterial.mode,
                })}
                placeholder={poetryContext
                  ? 'e.g. Title of the poem'
                  : 'e.g. Title of the passage or name of the classroom resource'}
              />

              <label htmlFor={`${idPrefix}-content`}>
                {poetryContext ? 'Poem text' : 'Text or material description'}
              </label>
              <textarea
                id={`${idPrefix}-content`}
                className="logistics-input"
                rows={4}
                maxLength={MAX_TEACHER_SOURCE_CONTENT_LENGTH}
                value={normalizedMaterial.content}
                onChange={(event) => handlePasteContentChange(event.target.value)}
                placeholder={poetryContext
                  ? 'Paste the poem you want learners to use for this indicator...'
                  : 'Paste your passage/story or describe the physical materials and how learners will use them...'}
              />
            </div>

            {(hasPastedMaterial || normalizedMaterial.title.trim()) && (
              <div className="indicator-source-panel-footer">
                <span className="indicator-source-panel-status">
                  <Check size={14} aria-hidden="true" />
                  <span>Attached to {indicator.code} — used for Draft with AI and lesson generation.</span>
                </span>
                <button
                  type="button"
                  className="indicator-source-clear-btn"
                  onClick={handleClearPastedMaterial}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>Clear</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Teacher will bring their own material (adaptable / source-neutral) */}
        {activeTab === 'bring_own' && (
          <div
            role="tabpanel"
            id={`${idPrefix}-panel-bring-own`}
            aria-labelledby={`${idPrefix}-tab-bring-own`}
            className="indicator-source-panel indicator-source-bring-own-panel"
          >
            <p className="indicator-source-panel-hint">
              Don&apos;t have the exact text or resource on hand right now? Keep activities adaptable to whatever material you bring before class—GenesisOS will not invent titles or quotations.
            </p>

            <label className={`source-material-mode${hasTeacherWillSelect ? ' is-selected' : ''}`}>
              <input
                type="checkbox"
                checked={hasTeacherWillSelect}
                onChange={(event) => handleToggleBringOwn(event.target.checked)}
              />
              <span>
                <strong>I will bring my own material for {indicator.code}</strong>
                <small>Keep activities source-neutral and list it in Teaching &amp; Learning Materials.</small>
              </span>
            </label>

            {hasTeacherWillSelect && (
              <div className="source-material-fields">
                <label htmlFor={`${idPrefix}-bring-type`}>Material type you will bring</label>
                <select
                  id={`${idPrefix}-bring-type`}
                  className="logistics-input"
                  value={normalizedMaterial.type}
                  onChange={(event) => {
                    const nextType = event.target.value;
                    setDraftType(nextType);
                    updateMaterial({
                      mode: 'teacher_will_select',
                      type: nextType,
                    });
                  }}
                >
                  <optgroup label={`${selectedSubject || 'General'} materials`}>
                    {materialTypes.map((materialType) => (
                      <option key={materialType.value} value={materialType.value}>
                        {materialType.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            )}
          </div>
        )}
      </div>
    </details>
  );
}
