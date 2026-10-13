import React, { useState } from 'react';
import {
  Printer,
  Copy,
  Check,
  ArrowLeft,
  BookOpen,
  Sparkles,
  BookmarkCheck,
  Pencil,
  Save,
  Undo2,
  RotateCcw,
  FileDown,
  Loader2,
  AlertTriangle,
  List,
  ListOrdered,
  AlignLeft,
  Tv,
  Globe,
  Lock,
  Share2,
  X,
  Zap,
} from 'lucide-react';

import RichText from './RichText.jsx';
import RichTextEditor, { RichListField } from './RichTextEditor';
import usePlanEditor from './usePlanEditor';
import {
  buildPlanFilename,
  copySheetToWordClipboard,
  downloadSheetAsWord,
  printSheetAsPdf,
  shareSheetAsWord,
} from './wordExport';
import { richHtmlToPlainText, noteToPlainText } from './richText';
import SmartboardPresenter from './SmartboardPresenter';

// Render audit: the sheet was walked for values that can arrive as objects or
// numbers from the model, or from an older payload. Payload lists are coerced
// through `toTextList` for text output, `toList` preserves structured entries for
// their shape-aware consumers, dates go through `formatSheetDate`, and paragraph
// joins use explicit separators — so the sheet can no longer print
// `[object Object]` or `Invalid Date` on a teacher's document.

/** Formats an ISO-ish date for the printed sheet. Invalid input prints blank. */
const formatSheetDate = (value) => {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB');
};

const formatDateInput = (value) => {
  const text = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
};

const TEACHING_WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const planExportFilename = (planData, editor, documentType, extension) => {
  const fallbackDate = planData?.lesson_overview?.date || planData?.created_on || '';
  const date = richHtmlToPlainText(editor.value('lesson_overview.date', fallbackDate));
  return buildPlanFilename({ planData, documentType, date, extension });
};

/**
 * Normalises a plan field that may be a list or a single string into an array,
 * with structured values preserved for shape-aware readers.
 *
 * `homework_or_project` was stored as one string before the NaCCA engine began
 * returning separate class-exercise and homework lists. Scalars are rendered
 * through `toTextList`; model-shaped objects (keyword entries, note sections)
 * stay untouched here for their structured consumers.
 */
const toList = (value) => {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
};

/** Printable strings only: numbers/booleans coerce, objects (except Dates) do not print. */
const toTextList = (value) => {
  const items = Array.isArray(value) ? value : [value];
  return items
    .filter((item) => item !== null && item !== undefined)
    .filter((item) => typeof item !== 'object' || item instanceof Date)
    .map((item) => String(item).trim())
    .filter((item) => item.length > 0);
};

const joinList = (items, separator) => toTextList(items).join(separator);

const durationMinutes = (value) => {
  const plainText = richHtmlToPlainText(String(value || '')).trim();
  const match = plainText.match(/^(\d+)(?:\s*(?:mins?|minutes?))?$/i);
  return match ? Number(match[1]) : null;
};

/**
 * Printed disclosure for documents the AI service did not write. Shared by both
 * sheets so the lesson plan and the learner notes cannot drift apart.
 */
const OFFLINE_TEMPLATE_NOTICE =
  'Offline template — the AI service was unavailable. Review and complete before issuing to learners.';

/** Printed/shown timestamp for the "edited by" provenance line. */
const formatEditedAt = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/** Screen-only banner for save results and refusals. */
function EditorNotice({ notice, onDismiss }) {
  if (!notice) return null;
  return (
    <div className={`editor-notice editor-notice--${notice.tone} no-print`} role="status">
      {notice.tone === 'error' || notice.tone === 'warning' ? (
        <AlertTriangle size={16} />
      ) : (
        <Check size={16} />
      )}
      <span>{notice.message}</span>
      <button type="button" className="editor-notice-dismiss" onClick={onDismiss} aria-label="Dismiss message">
        ×
      </button>
    </div>
  );
}

/**
 * One editable field on a sheet: the document's own markup when read-only, a
 * rich-text field while editing.
 *
 * Every editable value on both artifacts goes through here, so a field cannot be
 * editable on one sheet and frozen on the other.
 */
function EditableBlock({
  editor,
  path,
  fallback = '',
  label,
  paragraphClass = 'learner-note-line',
  listClass = 'learner-note-points',
  multiline = true,
  editorClassName = '',
  formatActionList = false,
}) {
  const value = editor.value(path, fallback);

  if (editor.editing && editor.canEdit(path)) {
    return (
      <RichTextEditor
        value={value}
        onChange={(html) => editor.setValue(path, html)}
        label={label}
        multiline={multiline}
        className={editorClassName}
      />
    );
  }

  const isActivity = formatActionList || paragraphClass === 'activity-text';
  return (
    <RichText
      value={value}
      paragraphClass={paragraphClass}
      listClass={isActivity ? 'activity-action-list' : listClass}
      formatActionList={isActivity}
    />
  );
}

/**
 * One editable list on a sheet: add, reword and remove items while editing.
 *
 * Readers keep the sheet's list typography; writers get the add/remove buttons a
 * word processor would give them.
 */
function EditableList({
  editor,
  path,
  fallback = [],
  label,
  ordered = true,
  listClass = 'exercises-list',
  paragraphClass = 'learner-note-line',
  emptyLabel = '',
  itemClassName = '',
}) {
  const items = editor.list(path, fallback);
  const ListTag = ordered ? 'ol' : 'ul';

  if (editor.editing && editor.canEdit(path)) {
    return (
      <RichListField
        items={items}
        onChange={(next) => editor.setList(path, next)}
        label={label}
        ordered={ordered}
        addLabel={`Add ${label.toLowerCase()}`}
      />
    );
  }

  if (!items.length) return emptyLabel ? <span>{emptyLabel}</span> : null;

  return (
    <ListTag className={listClass}>
      {items.map((item, index) => (
        <li key={index} className={itemClassName}>
          <RichText value={item} paragraphClass={paragraphClass} listClass={listClass} />
        </li>
      ))}
    </ListTag>
  );
}

function EditableDate({ editor, path, fallback = '', label }) {
  const value = richHtmlToPlainText(editor.value(path, fallback));

  if (editor.editing && editor.canEdit(path)) {
    return (
      <>
        <input
          className="lesson-date-input no-print"
          type="date"
          value={formatDateInput(value)}
          onChange={(event) => editor.setValue(path, event.target.value)}
          aria-label={label}
        />
        <span className="date-print-value">{formatSheetDate(value) || '________'}</span>
      </>
    );
  }

  return formatSheetDate(value) || '________';
}

/** The three shapes a note section can take, as a segmented control. */
const NOTE_KIND_OPTIONS = [
  { kind: 'steps', label: 'Numbered steps', Icon: ListOrdered },
  { kind: 'bullets', label: 'Bullet points', Icon: List },
  { kind: 'paragraph', label: 'Paragraph', Icon: AlignLeft },
];

/** One section's points, in the style its `kind` names. */
function NotePoints({ section, paragraphClass = 'learner-note-line', listClass = 'learner-note-points' }) {
  const points = toList(section?.points);
  if (!points.length) return null;
  const textPoints = toTextList(points);
  if (!textPoints.length) return null;

  if (section.kind === 'steps' || section.kind === 'bullets') {
    const ListTag = section.kind === 'steps' ? 'ol' : 'ul';
    return (
      <ListTag className={listClass}>
        {textPoints.map((point, index) => (
          <li key={index}>
            <RichText value={point} paragraphClass={paragraphClass} listClass={listClass} />
          </li>
        ))}
      </ListTag>
    );
  }

  return <RichText value={textPoints.join(' ')} paragraphClass={paragraphClass} listClass={listClass} />;
}

/**
 * The board note: a bold title over sections, each a heading and a kind-aware list.
 *
 * The structure comes from the payload rather than from markdown, so a procedure
 * prints as numbered steps and facts as bullets — and because the kind is data,
 * adding or removing a step while editing renumbers it for free.
 */
function BoardNote({ editor, path, label }) {
  const value = editor.note(path);
  const editable = editor.editing && editor.canEdit(path);

  if (!editable) {
    if (!value.title && !value.sections.length) return null;
    return (
      <div className="board-note">
        {value.title && <p className="learner-note-title">{value.title}</p>}
        {value.sections.map((section, index) => (
          <div key={index} className="learner-note-section">
            {section.heading && <p className="learner-note-heading">{section.heading}</p>}
            <NotePoints section={section} />
          </div>
        ))}
      </div>
    );
  }

  const update = (next) => editor.setNote(path, next);
  const setSection = (index, patch) =>
    update({
      ...value,
      sections: value.sections.map((section, sectionIndex) =>
        sectionIndex === index ? { ...section, ...patch } : section,
      ),
    });

  return (
    <div className="board-note">
      <RichTextEditor
        value={value.title}
        onChange={(title) => update({ ...value, title })}
        label={`${label} title`}
        multiline={false}
        placeholder="Note title (prints bold)"
        className="rt-editor-wrap--heading"
      />

      {value.sections.map((section, index) => (
        <div key={index} className="learner-note-section">
          {/* The heading is content — it prints. Only the style controls are chrome. */}
          <RichTextEditor
            value={section.heading}
            onChange={(heading) => setSection(index, { heading })}
            label={`Section ${index + 1} heading`}
            multiline={false}
            placeholder="Section heading (prints bold)"
            className="rt-editor-wrap--heading"
          />

          <div
            className="note-section-header no-print"
            role="toolbar"
            aria-label={`Section ${index + 1} controls`}
            data-editor-chrome="true"
          >
            <div
              className="note-kind-switch"
              role="radiogroup"
              aria-label={`Section ${index + 1} list style`}
            >
              {NOTE_KIND_OPTIONS.map(({ kind, label: kindLabel, Icon }) => (
                <button
                  key={kind}
                  type="button"
                  role="radio"
                  aria-checked={section.kind === kind}
                  className={`note-kind-option${section.kind === kind ? ' is-active' : ''}`}
                  title={kindLabel}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setSection(index, { kind })}
                >
                  <Icon size={14} />
                </button>
              ))}
            </div>

            <button
              type="button"
              className="rt-list-remove"
              title={`Remove section ${index + 1}`}
              aria-label={`Remove section ${index + 1}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() =>
                update({ ...value, sections: value.sections.filter((_s, i) => i !== index) })
              }
            >
              ×
            </button>
          </div>

          <RichListField
            items={section.points || []}
            onChange={(points) => setSection(index, { points })}
            label={`Section ${index + 1} point`}
            ordered={section.kind === 'steps'}
            addLabel="Add point"
          />
        </div>
      ))}

      <button
        type="button"
        className="rt-list-add no-print"
        data-editor-chrome="true"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() =>
          update({
            ...value,
            sections: [...value.sections, { heading: '', kind: 'bullets', points: [] }],
          })
        }
      >
        + <span>Add section</span>
      </button>
    </div>
  );
}

/**
 * Normalises the AI's `key_words` payload into `{ term, meaning }` objects.
 * The learner-notes schema asks for objects, but older/looser model output can
 * return plain strings, so both shapes are accepted.
 */
const normaliseKeyWords = (value) => {
  return toList(value)
    .map((item) => {
      if (item && typeof item === 'object') {
        const term = String(item.term || item.word || '').trim();
        const meaning = String(item.meaning || item.definition || '').trim();
        if (!term && !meaning) return null;
        return { term: term || meaning, meaning: term ? meaning : '' };
      }
      const term = String(item || '').trim();
      return term ? { term, meaning: '' } : null;
    })
    .filter(Boolean);
};

/**
 * Shared screen-only action toolbar used by both the GES lesson plan and the
 * learner-notes document, so the two sheets cannot drift apart.
 *
 * Editing lives here rather than in each sheet: save, discard and revert, plus
 * Word-shaped export, behave identically for both artifacts.
 */
function DocumentToolbar({
  onBack,
  planId,
  isAiGenerated,
  copied,
  copiedForWord,
  onCopy,
  onCopyForWord,
  onDownloadWord,
  onPrint,
  onLaunchSmartboard,
  isPublished,
  onTogglePublish,
  backLabel,
  editor,
}) {
  const busy = editor.saving;
  // Printing an unsaved draft would put a document in a teacher's hands that the
  // school's record does not contain, so print waits for the save.
  const printBlocked = editor.editing && editor.dirty;

  return (
    <div className="no-print lesson-toolbar">
      <button type="button" onClick={onBack} className="btn-toolbar btn-toolbar--ghost">
        <ArrowLeft size={16} />
        <span>{backLabel || 'New Lesson Note'}</span>
      </button>

      <div className="toolbar-info">
        {planId && (
          <span className="plan-id-tag">
            <BookmarkCheck size={14} className="text-emerald" /> Plan #{planId} Saved
          </span>
        )}
        {isAiGenerated ? (
          <span className="ai-status-badge live">
            <Sparkles size={12} /> AI Synthesized
          </span>
        ) : (
          <span className="ai-status-badge fallback">
            <BookOpen size={12} /> NaCCA Authority Grounded
          </span>
        )}
        {editor.editedCount > 0 && (
          <span className="ai-status-badge edited">
            <Pencil size={12} /> Edited ({editor.editedCount})
          </span>
        )}
        {editor.editing && editor.dirty && (
          <span className="editor-dirty-tag">Unsaved changes</span>
        )}
      </div>

      <div className="toolbar-actions">
        {onLaunchSmartboard && (
          <button
            type="button"
            onClick={onLaunchSmartboard}
            className="btn-toolbar btn-toolbar--primary"
            style={{ background: '#d4a017', color: '#0f172a', borderColor: '#d4a017' }}
            title="Launch interactive full-screen Smartboard slide deck for classroom presentation."
          >
            <Tv size={16} />
            <span>Smartboard Deck</span>
          </button>
        )}

        {onTogglePublish && (
          <button
            type="button"
            onClick={onTogglePublish}
            className={`btn-toolbar ${isPublished ? 'btn-toolbar--neutral' : 'btn-toolbar--ghost'}`}
            title={isPublished ? 'Currently published to Student Portal' : 'Draft only — click to publish to Student Portal'}
          >
            {isPublished ? <Globe size={16} className="text-emerald" /> : <Lock size={16} />}
            <span>{isPublished ? 'Published to Portal' : 'Publish to Portal'}</span>
          </button>
        )}

        {!editor.editing && editor.editedCount > 0 && (
          <button
            type="button"
            onClick={editor.reset}
            className="btn-toolbar btn-toolbar--ghost"
            disabled={busy}
            title="Remove every edit and print the generated text again."
          >
            <RotateCcw size={16} />
            <span>Revert to AI text</span>
          </button>
        )}

        <button
          type="button"
          onClick={onCopy}
          className="btn-toolbar btn-toolbar--neutral"
          disabled={editor.editing}
        >
          {copied ? <Check size={16} className="text-emerald" /> : <Copy size={16} />}
          <span>{copied ? 'Copied!' : 'Copy Text'}</span>
        </button>

        <button
          type="button"
          onClick={onCopyForWord}
          className="btn-toolbar btn-toolbar--neutral"
          disabled={editor.editing}
          title="Copy with tables and emphasis, so a paste into Word keeps its layout."
        >
          {copiedForWord ? <Check size={16} className="text-emerald" /> : <Copy size={16} />}
          <span>{copiedForWord ? 'Copied for Word!' : 'Copy for Word'}</span>
        </button>

        <button
          type="button"
          onClick={onDownloadWord}
          className="btn-toolbar btn-toolbar--neutral"
          disabled={editor.editing}
          title="Download this note as a .docx you can keep editing in Word."
        >
          <FileDown size={16} />
          <span>Download DOCX</span>
        </button>

        <button
          type="button"
          onClick={onPrint}
          className="btn-toolbar btn-toolbar--primary"
          disabled={printBlocked}
          title={printBlocked ? 'Save or discard your changes before printing.' : undefined}
        >
          <Printer size={16} />
          <span>Print / Save as PDF</span>
        </button>
      </div>
    </div>
  );
}

function EditorActionDock({ editor, planId, onShare, content }) {
  const busy = editor.saving;
  const [sharing, setSharing] = useState(false);
  const [shareMessage, setShareMessage] = useState('');

  const handleShare = async () => {
    setSharing(true);
    setShareMessage('');
    try {
      const result = await onShare();
      if (result === 'downloaded') {
        setShareMessage('File sharing is unavailable. The DOCX was downloaded; attach it to your message.');
      }
    } catch (error) {
      if (error?.name !== 'AbortError') {
        setShareMessage(error?.message || 'Could not share this document.');
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="editor-action-group no-print">
      <div className="editor-action-dock" aria-label="Lesson plan editing actions">
        {editor.editing ? (
          <>
            <span className="editor-dock-status">
              {editor.dirty ? 'Unsaved changes' : 'Editing'}
            </span>
            <button
              type="button"
              onClick={editor.discard}
              className="btn-toolbar btn-toolbar--ghost"
              disabled={busy}
            >
              <Undo2 size={16} />
              <span>Cancel</span>
            </button>
            <button
              type="button"
              onClick={editor.save}
              className="btn-toolbar btn-toolbar--primary"
              disabled={busy || !editor.dirty}
            >
              {busy ? <Loader2 size={16} className="spin-icon" /> : <Save size={16} />}
              <span>{busy ? 'Saving...' : 'Save changes'}</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={handleShare}
              className="btn-toolbar btn-toolbar--neutral"
              disabled={sharing || !onShare}
              title="Share the plan as a DOCX file, or download it to attach manually."
            >
              {sharing ? <Loader2 size={16} className="spin-icon" /> : <Share2 size={16} />}
              <span>{sharing ? 'Preparing...' : 'Share document'}</span>
            </button>
            <button
              type="button"
              onClick={editor.begin}
              className="btn-toolbar btn-toolbar--primary"
              disabled={!planId}
              title={planId ? 'Edit this note' : 'This note has no saved record to edit yet.'}
            >
              <Pencil size={16} />
              <span>Edit</span>
            </button>
            {shareMessage && (
              <div className="editor-share-status" role="status">
                <span>{shareMessage}</span>
                <button type="button" onClick={() => setShareMessage('')} aria-label="Dismiss message">
                  <X size={14} />
                </button>
              </div>
            )}
          </>
        )}
      </div>
      {content}
    </div>
  );
}

export default function LessonPlanView({ planData, planId, onBack, onSaved, onRegenerateRemaining, isRegenerating, regeneratingIndex, actionDockContent }) {
  const [copied, setCopied] = useState(false);
  const [copiedForWord, setCopiedForWord] = useState(false);
  const [showSmartboard, setShowSmartboard] = useState(false);
  const [isPublishedToPortal, setIsPublishedToPortal] = useState(planData?.is_published || false);
  const editor = usePlanEditor({ planData, planId, onSaved });

  if (!planData) {
    return (
      <div className="planner-empty-state">
        <p>No lesson note data available to display.</p>
        <button type="button" onClick={onBack} className="btn-retry">
          <ArrowLeft size={16} />
          <span>Return to Selector</span>
        </button>
      </div>
    );
  }

  // Learner Notes are a different artifact from the GES lesson plan: they are
  // learner-facing study notes with no teaching steps. Render the dedicated
  // sheet so a teacher who asked for "notes for the learners" never sees the
  // Phase 1/2/3 teaching sequence again.
  if (planData.doc_type === 'learner_notes') {
    return (
      <LearnerNotesDocument
        planData={planData}
        planId={planId}
        onBack={onBack}
        onSaved={onSaved}
        actionDockContent={actionDockContent}
      />
    );
  }

  if (
    planData.weekly_plan === true ||
    (Array.isArray(planData.teaching_days) && planData.teaching_days.length > 1)
  ) {
    return (
      <ExemplarCoverageDocument
        planData={planData}
        planId={planId}
        onBack={onBack}
        onSaved={onSaved}
        actionDockContent={actionDockContent}
        teachingDaysMode
        weeklyPlanMode={planData.weekly_plan === true}
      />
    );
  }

  // Coverage mode: the teacher asked for every NaCCA exemplar as its own lesson,
  // so the document is a stack of lesson sheets rather than a single one. It gets
  // its own renderer because the top-level `phases` block is a WEEK OVERVIEW here,
  // not a lesson — printing it as "PHASE 1/2/3" would misreport what it is.
  if (Array.isArray(planData.exemplar_lessons) && planData.exemplar_lessons.length > 1) {
    return (
      <ExemplarCoverageDocument
        planData={planData}
        planId={planId}
        onBack={onBack}
        onSaved={onSaved}
        onRegenerateRemaining={onRegenerateRemaining}
        isRegenerating={isRegenerating}
        regeneratingIndex={regeneratingIndex}
        actionDockContent={actionDockContent}
      />
    );
  }

  const meta = planData.curriculum_metadata || {};
  const overview = planData.lesson_overview || {};
  const phases = planData.phases || {};
  const starter = phases.phase_1_starter || {};
  const mainActivities = toList(phases.phase_2_main_activities);
  const reflection = phases.phase_3_reflection || {};
  const primaryTeachingDay = Array.isArray(planData.teaching_days)
    ? planData.teaching_days[0]
    : null;

  // Set by the backend when no reviewed learner content exists for the
  // indicator, so the block is a statement of the gap rather than notes. The
  // moment a teacher writes that note themselves the statement is no longer
  // true, so it stops printing.
  const notesPath = 'phases.detailed_student_notes';
  const notesUnavailable = phases.notes_status === 'unavailable';
  const showNotesGapNotice = notesUnavailable && !editor.isEdited(notesPath);
  // The board note is a document of its own: a title and kind-tagged sections, so
  // a procedure prints as numbered steps instead of as prose in a string.
  const boardNote = editor.note(notesPath);
  const hasBoardNote = Boolean(boardNote.title || boardNote.sections.length);

  // Full learner-facing study notes (introduction / sections / key words /
  // examples / summary / review questions) that ship alongside the board note.
  const studyNotes = planData.study_notes || {};
  const studySections = Array.isArray(studyNotes.sections) ? studyNotes.sections : [];
  const studyKeyWords = normaliseKeyWords(studyNotes.key_words);
  const hasStudyNotes = Boolean(
    studyNotes.introduction ||
    studySections.length ||
    studyKeyWords.length ||
    toTextList(studyNotes.summary).length ||
    toTextList(studyNotes.examples).length ||
    toTextList(studyNotes.review_questions).length
  );

  /** The teacher's own wording where they changed it, the engine's otherwise. */
  const text = (path, fallback = '') => richHtmlToPlainText(editor.value(path, fallback));
  const items = (path, fallback) => editor.list(path, fallback).map(richHtmlToPlainText);

  const flash = (setter) => {
    setter(true);
    setTimeout(() => setter(false), 2500);
  };

  const handlePrint = () => {
    printSheetAsPdf(planExportFilename(planData, editor, 'lesson-plan', 'pdf'));
  };

  const handleBack = () => {
    if (
      editor.editing &&
      editor.dirty &&
      !window.confirm('You have unsaved changes to this note. Leave without saving them?')
    ) {
      return;
    }
    onBack();
  };

  const handleCopyForWord = async () => {
    try {
      await copySheetToWordClipboard('GES Weekly Lesson Plan');
      flash(setCopiedForWord);
    } catch (error) {
      console.error('Failed to copy for Word:', error);
    }
  };

  const handleDownloadWord = async () => {
    try {
      await downloadSheetAsWord(
        'GES Weekly Lesson Plan',
        planExportFilename(planData, editor, 'lesson-plan', 'docx'),
      );
    } catch (error) {
      console.error('Failed to download the .docx:', error);
    }
  };

  const handleShareWord = () =>
    shareSheetAsWord(
      'GES Weekly Lesson Plan',
      planExportFilename(planData, editor, 'lesson-plan', 'docx'),
    );

  const handleCopyText = () => {
    try {
      const plainText = `
GHANA EDUCATION SERVICE (GES) - WEEKLY LESSON PLAN
Subject: ${meta.subject || 'Science'}
Class: ${meta.level || 'Basic 5'}
Week: ${text('lesson_overview.week', String(overview.week || 1))} | Duration: ${overview.duration || '60 mins'}
${primaryTeachingDay ? `Teaching day: ${text('teaching_days[0].weekday', primaryTeachingDay.weekday || '') || 'Not assigned'}` : ''}
Topic / Sub-Strand: ${meta.sub_strand_name || text('lesson_overview.topic', overview.topic || '')}
Strand: ${meta.strand_code} - ${meta.strand_name}
Content Standard: ${meta.content_standard_code} - ${meta.content_standard_description}
Indicator: ${meta.indicator_code} - ${meta.indicator_description}

CORE COMPETENCIES:
${(meta.core_competencies || []).map(c => `- ${c}`).join('\n')}

PERFORMANCE INDICATORS:
${joinList(overview.performance_indicators, '\n')}

TLMs:
${joinList(overview.teaching_learning_materials, ', ')}

PHASE 1: STARTER (${text('phases.phase_1_starter.duration', starter.duration || '10 mins')})
Teacher Activities: ${text('phases.phase_1_starter.teacher_activities')}
Learner Activities: ${text('phases.phase_1_starter.learner_activities')}

PHASE 2: MAIN ACTIVITIES
${mainActivities.map((s, idx) => `
${s.step || `Step ${idx + 1}`}: ${text(`phases.phase_2_main_activities[${idx}].title`, s.title || '')}
Teacher: ${text(`phases.phase_2_main_activities[${idx}].teacher_activities`)}
Learner: ${text(`phases.phase_2_main_activities[${idx}].learner_activities`)}
Competencies: ${(s.core_competencies_applied || []).join(', ')}
`).join('\n')}

DETAILED LEARNER NOTES (FOR LEARNERS' EXERCISE BOOKS):
${noteToPlainText(boardNote)}

CLASS EXERCISES (TO BE SOLVED DURING THE LESSON):
${items('phases.class_exercises', toList(phases.class_exercises)).map((exercise, idx) => `${idx + 1}. ${exercise}`).join('\n')}

PHASE 3: REFLECTION (${text('phases.phase_3_reflection.duration', reflection.duration || '10 mins')})
Summary: ${text('phases.phase_3_reflection.summary_plenary')}
Assessment Questions:
${items('phases.phase_3_reflection.formative_assessment_questions', toList(reflection.formative_assessment_questions)).map(q => `- ${q}`).join('\n')}

HOMEWORK / TAKE-HOME ASSIGNMENT:
${items('phases.phase_3_reflection.homework_or_project', toList(reflection.homework_or_project)).map((task, idx) => `${idx + 1}. ${task}`).join('\n')}

DIFFERENTIATION:
Remedial: ${text('differentiation.remedial_support')}
Extension: ${text('differentiation.extension_activities')}
`.trim();

      navigator.clipboard.writeText(plainText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.error('Failed to copy text:', err);
    }
  };

  return (
    <div className="lesson-note-wrapper">
      {/* Interactive Full-Screen Smartboard Slide Deck Overlay */}
      {showSmartboard && (
        <SmartboardPresenter
          planData={planData}
          editor={editor}
          onClose={() => setShowSmartboard(false)}
        />
      )}

      {/* Action Toolbar (Screen-Only) */}
      <DocumentToolbar
        onBack={handleBack}
        planId={planId}
        isAiGenerated={planData._ai_generated}
        copied={copied}
        copiedForWord={copiedForWord}
        onCopy={handleCopyText}
        onCopyForWord={handleCopyForWord}
        onDownloadWord={handleDownloadWord}
        onPrint={handlePrint}
        onLaunchSmartboard={() => setShowSmartboard(true)}
        isPublished={isPublishedToPortal}
        onTogglePublish={() => setIsPublishedToPortal(prev => !prev)}
        editor={editor}
      />
      <EditorNotice notice={editor.notice} onDismiss={editor.clearNotice} />
      <EditorActionDock editor={editor} planId={planId} onShare={handleShareWord} content={actionDockContent} />

      {/* Official GES Lesson Note Document (Print-ready A4) */}
      <div className="ges-document-sheet" id="printable-lesson-note">
        {/* Document Institutional Header */}
        <div className="doc-header">
          <div className="doc-emblem-text">
            <h1 className="doc-ministry-title">GHANA EDUCATION SERVICE</h1>
            <h2 className="doc-sub-title">STANDARD WEEKLY LESSON PLAN (NaCCA 2019 ALIGNED)</h2>
            <div className="doc-meta-strip">
              {/* The API does not return the academic term, so it is left as a
                  fill-in blank rather than asserting a term the data cannot
                  confirm — this was previously hardcoded to "TERM 1". */}
              <span><strong>ACADEMIC TERM:</strong> ________</span>
              <span><strong>CURRICULUM:</strong> NaCCA 2019</span>
              <span><strong>SUBJECT:</strong> {meta.subject || 'Science'}</span>
              <span><strong>CLASS:</strong> {meta.level || 'Basic 5'}</span>
            </div>
          </div>
        </div>

        {/* Master Details Table (GES Format) */}
        <table className="ges-table ges-meta-table">
          <tbody>
            <tr>
              <th style={{ width: '15%' }}>WEEK:</th>
              <td style={{ width: '35%' }}>
                <EditableBlock
                  editor={editor}
                  path="lesson_overview.week"
                  label="Week number"
                  fallback={String(overview.week || 1)}
                  multiline={false}
                  paragraphClass="activity-text"
                />
              </td>
              <th style={{ width: '15%' }}>DURATION:</th>
              <td style={{ width: '35%' }}>{overview.duration || '60 mins'}</td>
            </tr>
            <tr>
              <th>CLASS SIZE:</th>
              <td>{planData.class_size || '—'} Learners</td>
              <th>DATE:</th>
              {/* The generation date, not "today": a note printed next term must
                  not silently claim to have been written that day. */}
              <td>
                <EditableDate
                  editor={editor}
                  path="lesson_overview.date"
                  fallback={overview.date || planData.created_on || ''}
                  label="Lesson date"
                />
              </td>
            </tr>
            <tr>
              <th>STRAND:</th>
              <td colSpan="3">
                <strong>{meta.strand_code}:</strong> {meta.strand_name}
              </td>
            </tr>
            <tr>
              <th>SUB-STRAND:</th>
              <td colSpan="3">
                <strong>{meta.sub_strand_code}:</strong> {meta.sub_strand_name || overview.topic}
              </td>
            </tr>
            {/* The lesson's own focus, separate from the sub-strand's official
                name: the engine writes this field, so it is the one a teacher can
                reword without touching what NaCCA says the sub-strand is. */}
            <tr>
              <th>TOPIC / FOCUS:</th>
              <td colSpan="3">
                <EditableBlock
                  editor={editor}
                  path="lesson_overview.topic"
                  label="Lesson topic"
                  fallback={meta.sub_strand_name || ''}
                  multiline={false}
                  paragraphClass="activity-text"
                />
              </td>
            </tr>
            <tr>
              <th>CONTENT STD:</th>
              <td colSpan="3">
                <strong>{meta.content_standard_code}:</strong> {meta.content_standard_description}
              </td>
            </tr>
            <tr className="highlight-row">
              <th>INDICATOR:</th>
              <td colSpan="3">
                <span className="indicator-code-badge">{meta.indicator_code}</span>
                {(overview.lesson_label || (overview.total_lessons > 1 ? `Lesson ${overview.lesson_number} of ${overview.total_lessons}` : '')) && (
                  <span className="indicator-lesson-badge">
                    {overview.lesson_label || `Lesson ${overview.lesson_number} of ${overview.total_lessons}`}
                  </span>
                )}
                <span className="indicator-text">{meta.indicator_description}</span>
              </td>
            </tr>
            <tr>
              <th>PERFORMANCE INDICATORS:</th>
              <td colSpan="3">
                 <ul className="clean-list">
                  {toList(overview.performance_indicators).map((pi, idx) => (
                    <li key={idx}>• {pi}</li>
                  ))}
                </ul>
              </td>
            </tr>
            <tr>
              <th>CORE COMPETENCIES:</th>
              <td colSpan="3">
                <div className="print-pills">
                  <EditableList
                    editor={editor}
                    path="lesson_overview.core_competencies"
                    fallback={toList(overview.core_competencies || meta.core_competencies)}
                    label="Core competency"
                    ordered={false}
                    listClass="print-pills"
                    paragraphClass="activity-text"
                    emptyLabel="Not provided"
                    itemClassName="doc-pill competency"
                  />
                </div>
              </td>
            </tr>
            <tr>
              <th>TLMs:</th>
              <td colSpan="3">
                {joinList(overview.teaching_learning_materials, '; ') || 'Standard classroom science materials and exercise books.'}
              </td>
            </tr>
            {overview.key_words && joinList(overview.key_words, ', ') && (
              <tr>
                <th>KEY WORDS:</th>
                <td colSpan="3">
                  {joinList(overview.key_words, ', ')}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {primaryTeachingDay && (
          <div className="teaching-day-assignment no-print">
            <label htmlFor="teaching-day-1-weekday">
              Assign this session to a weekday
              <select
                id="teaching-day-1-weekday"
                className="teaching-day-weekday-select"
                value={text('teaching_days[0].weekday', primaryTeachingDay.weekday || '')}
                onChange={(event) => {
                  if (!editor.editing) editor.begin();
                  editor.setValue('teaching_days[0].weekday', event.target.value);
                }}
              >
                <option value="">Choose a weekday</option>
                {TEACHING_WEEKDAYS.map((weekday) => (
                  <option key={weekday} value={weekday}>{weekday}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        {primaryTeachingDay && (
          <p className="teaching-day-single-print">
            Teaching day: {text('teaching_days[0].weekday', primaryTeachingDay.weekday || '') || 'Not assigned'}
          </p>
        )}
        {primaryTeachingDay && (
          <h3 className="doc-section-heading teaching-day-single-heading">
            DAY 1 — {text('teaching_days[0].focus', primaryTeachingDay.focus || primaryTeachingDay.title || overview.topic || 'Lesson focus')}
          </h3>
        )}

        {/* 3-Phase Teaching & Learning Delivery Table */}
        <h3 className="doc-section-heading">TEACHING AND LEARNING ACTIVITIES (3-PHASE SEQUENCE)</h3>

        <table className="ges-table ges-activities-table">
          <thead>
            <tr>
              <th style={{ width: '22%' }}>PHASE / DURATION</th>
              <th style={{ width: '39%' }}>TEACHER ACTIVITIES</th>
              <th style={{ width: '39%' }}>LEARNER ACTIVITIES</th>
            </tr>
          </thead>
          <tbody>
            {/* Phase 1: Starter */}
            <tr className="phase-row phase-starter">
              <td>
                <div className="phase-title">PHASE 1: STARTER</div>
                <EditableBlock
                  editor={editor}
                  path="phases.phase_1_starter.duration"
                  label="Phase 1 duration"
                  fallback={starter.duration || '10 Mins'}
                  multiline={false}
                  paragraphClass="phase-duration"
                />
              </td>
              <td>
                <EditableBlock
                  editor={editor}
                  path="phases.phase_1_starter.teacher_activities"
                  label="Phase 1 teacher activities"
                  paragraphClass="activity-text"
                />
              </td>
              <td>
                <EditableBlock
                  editor={editor}
                  path="phases.phase_1_starter.learner_activities"
                  label="Phase 1 learner activities"
                  paragraphClass="activity-text"
                />
              </td>
            </tr>

            {/* Phase 2: Main Activities (Scaffolded Steps) */}
            {mainActivities.map((step, idx) => (
              <tr key={idx} className="phase-row phase-main">
                <td>
                  <div className="phase-title">{step.step || `STEP ${idx + 1}`}</div>
                  {/* The step's own minutes, printed rather than carried silently
                      in the payload: they are what the pacing guard checks, and
                      what a teacher has to adjust when a lesson runs long. */}
                  <EditableBlock
                    editor={editor}
                    path={`phases.phase_2_main_activities[${idx}].duration`}
                    label={`Step ${idx + 1} duration`}
                    fallback={step.duration || ''}
                    multiline={false}
                    paragraphClass="phase-duration"
                  />
                  <EditableBlock
                    editor={editor}
                    path={`phases.phase_2_main_activities[${idx}].title`}
                    label={`Step ${idx + 1} title`}
                    fallback={step.title || ''}
                    multiline={false}
                    paragraphClass="step-subtitle"
                  />
                   {joinList(step.core_competencies_applied, ', ') && (
                    <div className="step-competency-tag">
                      {joinList(step.core_competencies_applied, ', ')}
                    </div>
                  )}
                </td>
                <td>
                  <EditableBlock
                    editor={editor}
                    path={`phases.phase_2_main_activities[${idx}].teacher_activities`}
                    label={`Step ${idx + 1} teacher activities`}
                    paragraphClass="activity-text"
                  />
                </td>
                <td>
                  <EditableBlock
                    editor={editor}
                    path={`phases.phase_2_main_activities[${idx}].learner_activities`}
                    label={`Step ${idx + 1} learner activities`}
                    paragraphClass="activity-text"
                  />
                </td>
              </tr>
            ))}

            {/* Phase 3: Plenary / Reflection */}
            <tr className="phase-row phase-reflection">
              <td>
                <div className="phase-title">PHASE 3: REFLECTION</div>
                <EditableBlock
                  editor={editor}
                  path="phases.phase_3_reflection.duration"
                  label="Phase 3 duration"
                  fallback={reflection.duration || '10 Mins'}
                  multiline={false}
                  paragraphClass="phase-duration"
                />
                <div className="step-subtitle">Plenary & Evaluation</div>
              </td>
              <td>
                <p className="activity-text"><strong>Summary Review:</strong></p>
                <EditableBlock
                  editor={editor}
                  path="phases.phase_3_reflection.summary_plenary"
                  label="Phase 3 summary"
                  paragraphClass="activity-text"
                />
                {joinList(reflection.homework_or_project, '\n') && (
                  <div className="hw-block">
                    <strong>Take-Home Assignment / Project:</strong>
                    <EditableList
                      editor={editor}
                      path="phases.phase_3_reflection.homework_or_project"
                      fallback={toList(reflection.homework_or_project)}
                      label="Take-home assignment"
                      ordered
                      listClass="exercises-list"
                      paragraphClass="activity-text"
                    />
                  </div>
                )}
              </td>
              <td>
                <p className="activity-text"><strong>Formative Assessment Questions:</strong></p>
                <EditableList
                  editor={editor}
                  path="phases.phase_3_reflection.formative_assessment_questions"
                  fallback={toList(reflection.formative_assessment_questions)}
                  label="Assessment question"
                  ordered
                  listClass="clean-list clean-list--spaced"
                  paragraphClass="activity-text"
                />
              </td>
            </tr>
          </tbody>
        </table>

        {/* Detailed Learner Notes & Class Exercises (teacher-to-learner delivery) */}
        <div className="learner-delivery-section">
          <h3 className="doc-section-heading">DETAILED LEARNER NOTES (FOR LEARNERS' EXERCISE BOOKS)</h3>

          {showNotesGapNotice ? (
            <div className="notes-unavailable-notice">{text(notesPath)}</div>
          ) : (
            <div className="learner-notes-sheet">
              {/* Rewriting this block is how a teacher replaces the engine's
                  "no reviewed notes yet" statement with the note itself, which is
                  exactly the work the notice asks them to do. */}
              {editor.editing || hasBoardNote ? (
                <BoardNote editor={editor} path={notesPath} label="Detailed learner notes" />
              ) : (
                <p className="activity-text">
                  The teacher should develop the topic note from the activities above and dictate or
                  write it for learners to copy into their exercise books.
                </p>
              )}
            </div>
          )}

          {joinList(phases.class_exercises, '\n') && (
            <div className="exercises-sheet">
              <h4 className="exercises-title">CLASS EXERCISES (TO BE SOLVED DURING THE LESSON)</h4>
              <EditableList
                editor={editor}
                path="phases.class_exercises"
                fallback={toList(phases.class_exercises)}
                label="Class exercise"
                ordered
                listClass="exercises-list"
                paragraphClass="activity-text"
              />
            </div>
          )}
        </div>

        {/* Learner Study Notes (full learner-facing notes alongside the board note) */}
        {hasStudyNotes && (
          <div className="learner-delivery-section">
            <h3 className="doc-section-heading">LEARNER STUDY NOTES (FOR THE LEARNER)</h3>

            <div className="learner-notes-sheet">
              {(text('study_notes.introduction', studyNotes.introduction || '') || editor.editing) && (
                <EditableBlock
                  editor={editor}
                  path="study_notes.introduction"
                  label="Introduction"
                  paragraphClass="learner-note-intro"
                />
              )}

              {studySections.map((section, idx) => (
                <div key={idx} className="learner-note-section">
                  {(text(`study_notes.sections[${idx}].heading`, section.heading || '') || editor.editing) && (
                    <EditableBlock
                      editor={editor}
                      path={`study_notes.sections[${idx}].heading`}
                      label={`Section ${idx + 1} heading`}
                      fallback={section.heading || ''}
                      multiline={false}
                      paragraphClass="learner-note-heading"
                      editorClassName="rt-editor-wrap--heading"
                    />
                  )}
                  {(joinList(section.points, '\n') || editor.editing) && (
                    <EditableList
                      editor={editor}
                      path={`study_notes.sections[${idx}].points`}
                      fallback={toList(section.points)}
                      label={`Section ${idx + 1} point`}
                      ordered={false}
                      listClass="learner-note-points"
                      paragraphClass="learner-note-line"
                    />
                  )}
                </div>
              ))}

              {studyKeyWords.length > 0 && (
                <div className="learner-note-section">
                  <h4 className="learner-note-heading">KEY WORDS</h4>
                  <ul className="learner-keyword-list">
                    {studyKeyWords.map((word, idx) => (
                      <li key={idx}>
                        <EditableBlock
                          editor={editor}
                          path={`study_notes.key_words[${idx}].term`}
                          label={`Key word ${idx + 1}`}
                          fallback={String(word.term ?? '')}
                          multiline={false}
                          paragraphClass="kw-term"
                          editorClassName="rt-editor-wrap--inline"
                        />
                        {(word.meaning || editor.editing) && (
                          <>
                            <span className="kw-separator">: </span>
                            <EditableBlock
                              editor={editor}
                              path={`study_notes.key_words[${idx}].meaning`}
                              label={`Explanation of key word ${idx + 1}`}
                              fallback={String(word.meaning ?? '')}
                              paragraphClass="kw-meaning"
                              editorClassName="rt-editor-wrap--inline"
                            />
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(joinList(studyNotes.examples, '\n') || editor.editing) && (
                <div className="learner-note-section">
                  <h4 className="learner-note-heading">EXAMPLES</h4>
                  <EditableList
                    editor={editor}
                    path="study_notes.examples"
                    fallback={toList(studyNotes.examples)}
                    label="Example"
                    ordered
                    listClass="exercises-list"
                    paragraphClass="learner-note-line"
                  />
                </div>
              )}

              {(text('study_notes.summary', studyNotes.summary || '') || editor.editing) && (
                <div className="learner-note-section">
                  <h4 className="learner-note-heading">SUMMARY</h4>
                  <EditableBlock
                    editor={editor}
                    path="study_notes.summary"
                    label="Summary"
                    paragraphClass="learner-note-summary"
                  />
                </div>
              )}
            </div>

            {(joinList(studyNotes.review_questions, '\n') || editor.editing) && (
              <div className="exercises-sheet">
                <h4 className="exercises-title">REVIEW QUESTIONS (TEST YOURSELF)</h4>
                <EditableList
                  editor={editor}
                  path="study_notes.review_questions"
                  fallback={toList(studyNotes.review_questions)}
                  label="Review question"
                  ordered
                  listClass="exercises-list"
                  paragraphClass="learner-note-line"
                />
              </div>
            )}
          </div>
        )}

        {/* Differentiation & Pedagogical Adjustments */}
        {/* `.mt-3` was a Tailwind utility that does not exist in this
            vanilla-CSS codebase, so the table had no separation from the
            3-phase table above it. */}
        <table className="ges-table ges-differentiation-table">
          <tbody>
            <tr>
              <th style={{ width: '22%' }}>REMEDIAL SUPPORT:</th>
              <td>
                <EditableBlock
                  editor={editor}
                  path="differentiation.remedial_support"
                  label="Remedial support"
                  fallback="Collaborative pairing with peers, use of physical realia, and step-by-step guidance."
                  paragraphClass="activity-text"
                />
              </td>
            </tr>
            <tr>
              <th>EXTENSION ACTIVITIES:</th>
              <td>
                <EditableBlock
                  editor={editor}
                  path="differentiation.extension_activities"
                  label="Extension activities"
                  fallback="Independent inquiry questions, student demonstration leadership, and diagrammatic presentations."
                  paragraphClass="activity-text"
                />
              </td>
            </tr>
          </tbody>
        </table>

        {/* Official Teacher's Self-Evaluation & Sign-Off Section */}
        <div className="doc-signoff-section">
          <div className="signoff-box">
            <h4 className="signoff-title">TEACHER'S SELF-EVALUATION & REMARKS:</h4>
            <div className="blank-lines">
              <div className="line"></div>
              <div className="line"></div>
            </div>
            <div className="signature-row">
              <span className="sig-item">Teacher's Signature: ______________________</span>
              <span className="sig-item">Date: ____________</span>
            </div>
          </div>

          <div className="signoff-box">
            <h4 className="signoff-title">HEADTEACHER / CURRICULUM LEAD VETTING:</h4>
            <div className="blank-lines">
              <div className="line"></div>
              <div className="line"></div>
            </div>
            <div className="signature-row">
              <span className="sig-item">Vetted By: ___________________________</span>
              <span className="sig-item">Date: ____________</span>
            </div>
          </div>
        </div>

        {(planData._ai_generated === false || editor.editedCount > 0) && (
          <div className="doc-provenance-note">
            {planData._ai_generated === false && <p>{OFFLINE_TEMPLATE_NOTICE}</p>}
            {editor.editedCount > 0 && (
              <p>
                Edited by {planData.edited_by || 'the class teacher'}
                {planData.edited_at ? ` on ${formatEditedAt(planData.edited_at)}` : ''} — the generated
                text is retained on the school&apos;s record.
              </p>
            )}
          </div>
        )}
        <footer className="doc-footer" aria-label="Document attribution">
          <span>
            Generated by GenesisOs | GES NaCCA Lesson Plan | Indicator: {meta.indicator_code || '—'} |{' '}
            {meta.level || 'Basic 5'} {meta.subject || 'Science'}
          </span>
        </footer>
      </div>
    </div>
  );
}

/**
 * One lesson inside a coverage document.
 *
 * Structurally the same sheet the single-lesson renderer prints, so it is built
 * as a component rather than copied into the parent: the only difference is
 * where its field paths live (`exemplar_lessons[i].phases...` instead of
 * `phases...`), passed in through `basePath` so every editable field keeps the
 * exact same shape and therefore the same server-side allowlist entry.
 */
function CoverageLessonSheet({ lesson, index, total, editor, text, isPending, canRegenerate, isBusy, isRegeneratingDay, onRegenerateDay, lessonCollection = 'exemplar_lessons', dayMode = false, weeklyPlanMode = false, weeklyPacing = null, indicatorMetadata = [] }) {
  const lessonPath = `${lessonCollection}[${index}]`;
  const basePath = `${lessonPath}.phases`;
  const phases = lesson.phases || {};
  const starter = phases.phase_1_starter || {};
  const mainActivities = toList(phases.phase_2_main_activities);
  const reflection = phases.phase_3_reflection || {};
  const notesPath = `${basePath}.detailed_student_notes`;
  const showNotesGapNotice = phases.notes_status === 'unavailable' && !editor.isEdited(notesPath);
  const boardNote = editor.note(notesPath);
  const hasBoardNote = Boolean(boardNote.title || boardNote.sections.length);

  return (
    <div className="coverage-lesson-sheet">
      <div className="doc-section-heading coverage-lesson-heading">
        {isPending && (
          <span className="coverage-regenerate-slot no-print">
            <button
              type="button"
              className="btn-regenerate-day btn-regenerate-day--on-dark"
              disabled={isBusy || !canRegenerate}
              onClick={() => onRegenerateDay && onRegenerateDay(lesson.exemplar_index || index + 1)}
              title={
                canRegenerate
                  ? 'Ask the AI to plan only this day again and merge it into this document'
                  : 'This document must be saved before this day can be regenerated'
              }
            >
              {isRegeneratingDay ? (
                <>
                  <Loader2 size={13} className="spin-icon" /> Regenerating…
                </>
              ) : (
                <>
                  <Zap size={13} /> Regenerate this day
                </>
              )}
            </button>
          </span>
        )}
        {dayMode
          ? `${weeklyPlanMode ? 'LESSON' : 'DAY'} ${lesson.day_number || index + 1} OF ${total} — ${text(`${lessonPath}.focus`, lesson.focus || lesson.title || 'Teaching session')}`
          : `LESSON ${index + 1} OF ${total} — EXEMPLAR ${lesson.exemplar_index || index + 1}`}
      </div>
      <div className="coverage-lesson-subtitle">
        <EditableBlock
          editor={editor}
          path={`${lessonPath}.title`}
          label={`${weeklyPlanMode ? 'Lesson' : dayMode ? 'Day' : 'Lesson'} ${index + 1} title`}
          fallback={lesson.title || ''}
          multiline={false}
          paragraphClass="coverage-lesson-title"
        />
      </div>

      <table className="ges-table ges-meta-table">
        <tbody>
          {!dayMode && (
            <tr className="highlight-row">
              <th style={{ width: '18%' }}>OFFICIAL NaCCA EXEMPLAR:</th>
              <td colSpan="3">
                <span className="indicator-text">{lesson.exemplar || ''}</span>
              </td>
            </tr>
          )}
          {weeklyPlanMode && (
            <tr className="highlight-row">
              <th>INDICATORS TAUGHT:</th>
              <td colSpan="3">
                {(lesson.indicator_codes || []).map((code) => {
                  const item = indicatorMetadata.find((indicator) => indicator.code === code);
                  return (
                    <div key={code}>
                      <strong className="indicator-code-badge">{code}</strong>{' '}
                      <span className="indicator-text">{item?.description || ''}</span>
                    </div>
                  );
                })}
              </td>
            </tr>
          )}
          <tr>
            <th>DURATION:</th>
            <td>
              {weeklyPlanMode ? (
                <p className="phase-duration">
                  {weeklyPacing?.valid
                    ? `${weeklyPacing.planned} minutes planned; ${weeklyPacing.available} available; ${
                        weeklyPacing.unallocated >= 0
                          ? `${weeklyPacing.unallocated} minutes unallocated`
                          : `${Math.abs(weeklyPacing.unallocated)} minutes over the available time`
                      }`
                    : 'Review phase durations to confirm the lesson total.'}
                </p>
              ) : (
                <EditableBlock
                  editor={editor}
                  path={`${lessonPath}.duration`}
                  label={`${dayMode ? 'Day' : 'Lesson'} ${index + 1} duration`}
                  fallback={lesson.duration || ''}
                  multiline={false}
                  paragraphClass="activity-text"
                />
              )}
            </td>
            <th>TLMs:</th>
            <td>{joinList(lesson.teaching_learning_materials, '; ')}</td>
          </tr>
          <tr>
            <th>PERFORMANCE INDICATOR:</th>
            <td colSpan="3">
              <ul className="clean-list">
                {toTextList(lesson.performance_indicators).map((pi, piIdx) => (
                  <li key={piIdx}>• {pi}</li>
                ))}
              </ul>
            </td>
          </tr>
          {joinList(lesson.key_words, ', ') && (
            <tr>
              <th>KEY WORDS:</th>
              <td colSpan="3">{joinList(lesson.key_words, ', ')}</td>
            </tr>
          )}
        </tbody>
      </table>

      <table className="ges-table ges-activities-table">
        <thead>
          <tr>
            <th style={{ width: '22%' }}>PHASE / DURATION</th>
            <th style={{ width: '39%' }}>TEACHER ACTIVITIES</th>
            <th style={{ width: '39%' }}>LEARNER ACTIVITIES</th>
          </tr>
        </thead>
        <tbody>
          <tr className="phase-row phase-starter">
            <td>
              <div className="phase-title">PHASE 1: STARTER</div>
              <EditableBlock
                editor={editor}
                path={`${basePath}.phase_1_starter.duration`}
                label={`Lesson ${index + 1} Phase 1 duration`}
                fallback={starter.duration || '10 Mins'}
                multiline={false}
                paragraphClass="phase-duration"
              />
            </td>
            <td>
              <EditableBlock
                editor={editor}
                path={`${basePath}.phase_1_starter.teacher_activities`}
                label={`Lesson ${index + 1} Phase 1 teacher activities`}
                paragraphClass="activity-text"
              />
            </td>
            <td>
              <EditableBlock
                editor={editor}
                path={`${basePath}.phase_1_starter.learner_activities`}
                label={`Lesson ${index + 1} Phase 1 learner activities`}
                paragraphClass="activity-text"
              />
            </td>
          </tr>

          {mainActivities.map((step, stepIdx) => (
            <tr key={stepIdx} className="phase-row phase-main">
              <td>
                <div className="phase-title">{step.step || `STEP ${stepIdx + 1}`}</div>
                <EditableBlock
                  editor={editor}
                  path={`${basePath}.phase_2_main_activities[${stepIdx}].duration`}
                  label={`Lesson ${index + 1} step ${stepIdx + 1} duration`}
                  fallback={step.duration || ''}
                  multiline={false}
                  paragraphClass="phase-duration"
                />
                <EditableBlock
                  editor={editor}
                  path={`${basePath}.phase_2_main_activities[${stepIdx}].title`}
                  label={`Lesson ${index + 1} step ${stepIdx + 1} title`}
                  fallback={step.title || ''}
                  multiline={false}
                  paragraphClass="step-subtitle"
                />
                {joinList(step.core_competencies_applied, ', ') && (
                  <div className="step-competency-tag">
                    {joinList(step.core_competencies_applied, ', ')}
                  </div>
                )}
              </td>
              <td>
                <EditableBlock
                  editor={editor}
                  path={`${basePath}.phase_2_main_activities[${stepIdx}].teacher_activities`}
                  label={`Lesson ${index + 1} step ${stepIdx + 1} teacher activities`}
                  paragraphClass="activity-text"
                />
              </td>
              <td>
                <EditableBlock
                  editor={editor}
                  path={`${basePath}.phase_2_main_activities[${stepIdx}].learner_activities`}
                  label={`Lesson ${index + 1} step ${stepIdx + 1} learner activities`}
                  paragraphClass="activity-text"
                />
              </td>
            </tr>
          ))}

      <tr className="phase-row phase-reflection">
            <td>
              <div className="phase-title">PHASE 3: REFLECTION</div>
              <EditableBlock
                editor={editor}
                path={`${basePath}.phase_3_reflection.duration`}
                label={`Lesson ${index + 1} Phase 3 duration`}
                fallback={reflection.duration || '10 Mins'}
                multiline={false}
                paragraphClass="phase-duration"
              />
              <div className="step-subtitle">Plenary & Evaluation</div>
            </td>
            <td>
              <p className="activity-text"><strong>Summary Review:</strong></p>
              <EditableBlock
                editor={editor}
                path={`${basePath}.phase_3_reflection.summary_plenary`}
                label={`Lesson ${index + 1} Phase 3 summary`}
                paragraphClass="activity-text"
              />
              {joinList(reflection.homework_or_project, '\n') && (
                <div className="hw-block">
                  <strong>Take-Home Assignment / Project:</strong>
                  <EditableList
                    editor={editor}
                    path={`${basePath}.phase_3_reflection.homework_or_project`}
                    fallback={toList(reflection.homework_or_project)}
                    label={`Lesson ${index + 1} take-home assignment`}
                    ordered
                    listClass="exercises-list"
                    paragraphClass="activity-text"
                  />
                </div>
              )}
            </td>
            <td>
              <p className="activity-text"><strong>Formative Assessment Questions:</strong></p>
              <EditableList
                editor={editor}
                path={`${basePath}.phase_3_reflection.formative_assessment_questions`}
                fallback={toList(reflection.formative_assessment_questions)}
                label={`Lesson ${index + 1} assessment question`}
                ordered
                listClass="clean-list clean-list--spaced"
                paragraphClass="activity-text"
              />
            </td>
          </tr>
        </tbody>
      </table>

      <div className="learner-delivery-section">
        <h4 className="doc-section-heading">DETAILED LEARNER NOTES — LESSON {index + 1}</h4>
        {showNotesGapNotice ? (
          <div className="notes-unavailable-notice">{text(notesPath)}</div>
        ) : (
          <div className="learner-notes-sheet">
            {editor.editing || hasBoardNote ? (
              <BoardNote editor={editor} path={notesPath} label={`Lesson ${index + 1} learner notes`} />
            ) : (
              <p className="activity-text">
                The teacher should develop this lesson&apos;s note from the activities above and dictate
                or write it for learners to copy into their exercise books.
              </p>
            )}
          </div>
        )}

        {joinList(phases.class_exercises, '\n') && (
          <div className="exercises-sheet">
            <h4 className="exercises-title">CLASS EXERCISES — LESSON {index + 1}</h4>
            <EditableList
              editor={editor}
              path={`${basePath}.class_exercises`}
              fallback={toList(phases.class_exercises)}
              label={`Lesson ${index + 1} class exercise`}
              ordered
              listClass="exercises-list"
              paragraphClass="activity-text"
            />
          </div>
        )}
      </div>

      <table className="ges-table ges-differentiation-table">
        <tbody>
          <tr>
            <th style={{ width: '22%' }}>REMEDIAL SUPPORT:</th>
            <td>
              <EditableBlock
                editor={editor}
                path={`${lessonPath}.differentiation.remedial_support`}
                label={`Lesson ${index + 1} remedial support`}
                fallback=""
                paragraphClass="activity-text"
              />
            </td>
          </tr>
          <tr>
            <th>EXTENSION ACTIVITIES:</th>
            <td>
              <EditableBlock
                editor={editor}
                path={`${lessonPath}.differentiation.extension_activities`}
                label={`Lesson ${index + 1} extension activities`}
                fallback=""
                paragraphClass="activity-text"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/**
 * Learner-facing study notes document.
 *
 * Rendered when the teacher selected "Learner Notes". The AI (or the offline
 * NaCCA fallback) returns `study_notes` content written for the learner, with no
 * teaching steps, so this sheet deliberately contains no Phase 1/2/3 table.
 */
function LearnerNotesDocument({ planData, planId, onBack, onSaved, actionDockContent }) {
  const [copied, setCopied] = useState(false);
  const [copiedForWord, setCopiedForWord] = useState(false);
  const [showSmartboard, setShowSmartboard] = useState(false);
  const [isPublishedToPortal, setIsPublishedToPortal] = useState(planData?.is_published || false);
  const editor = usePlanEditor({ planData, planId, onSaved });

  const meta = planData.curriculum_metadata || {};
  const notes = planData.study_notes || {};
  const sections = Array.isArray(notes.sections) ? notes.sections : [];
  const keyWords = normaliseKeyWords(notes.key_words);

  /** The teacher's own wording where they changed it, the engine's otherwise. */
  const text = (path, fallback = '') => richHtmlToPlainText(editor.value(path, fallback));
  const items = (path, fallback) => editor.list(path, fallback).map(richHtmlToPlainText);

  const flash = (setter) => {
    setter(true);
    setTimeout(() => setter(false), 2500);
  };

  const handleBack = () => {
    if (
      editor.editing &&
      editor.dirty &&
      !window.confirm('You have unsaved changes to these notes. Leave without saving them?')
    ) {
      return;
    }
    onBack();
  };

  const handleCopyForWord = async () => {
    try {
      await copySheetToWordClipboard('NaCCA Learner Study Notes');
      flash(setCopiedForWord);
    } catch (error) {
      console.error('Failed to copy for Word:', error);
    }
  };

  const handleDownloadWord = async () => {
    try {
      await downloadSheetAsWord(
        'NaCCA Learner Study Notes',
        planExportFilename(planData, editor, 'learner-notes', 'docx'),
      );
    } catch (error) {
      console.error('Failed to download the .docx:', error);
    }
  };

  const handleShareWord = () =>
    shareSheetAsWord(
      'NaCCA Learner Study Notes',
      planExportFilename(planData, editor, 'learner-notes', 'docx'),
    );

  const handlePrint = () => {
    printSheetAsPdf(planExportFilename(planData, editor, 'learner-notes', 'pdf'));
  };

  const handleCopyText = () => {
    try {
      const plainText = `
GHANA EDUCATION SERVICE - NaCCA LEARNER STUDY NOTES
Subject: ${meta.subject || 'Science'}
Class: ${meta.level || 'Basic 5'}
Week: ${notes.week || 1}
Topic / Sub-Strand: ${text('study_notes.topic', notes.topic || meta.sub_strand_name || '')}
Strand: ${meta.strand_code} - ${meta.strand_name}
Content Standard: ${meta.content_standard_code} - ${meta.content_standard_description}
Indicator: ${meta.indicator_code} - ${meta.indicator_description}

INTRODUCTION:
${text('study_notes.introduction', notes.introduction || '')}

${sections.map((section, idx) => `${text(`study_notes.sections[${idx}].heading`, section.heading || '')}
${items(`study_notes.sections[${idx}].points`, toList(section.points)).map((point) => `- ${point}`).join('\n')}`).join('\n\n')}

KEY WORDS:
${keyWords.map((word, idx) => `${text(`study_notes.key_words[${idx}].term`, word.term)}: ${text(`study_notes.key_words[${idx}].meaning`, word.meaning)}`).join('\n')}

EXAMPLES:
${items('study_notes.examples', toList(notes.examples)).map((example, idx) => `${idx + 1}. ${example}`).join('\n')}

SUMMARY:
${text('study_notes.summary', notes.summary || '')}

REVIEW QUESTIONS:
${items('study_notes.review_questions', toList(notes.review_questions)).map((question, idx) => `${idx + 1}. ${question}`).join('\n')}
`.trim();

      navigator.clipboard.writeText(plainText);
      flash(setCopied);
    } catch (err) {
      console.error('Failed to copy text:', err);
    }
  };

  return (
    <div className="lesson-note-wrapper">
      {/* Interactive Full-Screen Smartboard Slide Deck Overlay */}
      {showSmartboard && (
        <SmartboardPresenter
          planData={planData}
          editor={editor}
          onClose={() => setShowSmartboard(false)}
        />
      )}

      <DocumentToolbar
        onBack={handleBack}
        planId={planId}
        isAiGenerated={planData._ai_generated}
        copied={copied}
        copiedForWord={copiedForWord}
        onCopy={handleCopyText}
        onCopyForWord={handleCopyForWord}
        onDownloadWord={handleDownloadWord}
        onPrint={handlePrint}
        onLaunchSmartboard={() => setShowSmartboard(true)}
        isPublished={isPublishedToPortal}
        onTogglePublish={() => setIsPublishedToPortal(prev => !prev)}
        backLabel="New Learner Notes"
        editor={editor}
      />
      <EditorNotice notice={editor.notice} onDismiss={editor.clearNotice} />
      <EditorActionDock editor={editor} planId={planId} onShare={handleShareWord} content={actionDockContent} />

      {/* Learner Study Notes Document (Print-ready A4) */}
      <div className="ges-document-sheet" id="printable-lesson-note">
        <div className="doc-header">
          <div className="doc-emblem-text">
            <h1 className="doc-ministry-title">GHANA EDUCATION SERVICE</h1>
            <h2 className="doc-sub-title">LEARNER STUDY NOTES (NaCCA 2019 ALIGNED)</h2>
            <div className="doc-meta-strip">
              <span><strong>CURRICULUM:</strong> NaCCA 2019</span>
              <span><strong>SUBJECT:</strong> {meta.subject || 'Science'}</span>
              <span><strong>CLASS:</strong> {meta.level || 'Basic 5'}</span>
              <span><strong>WEEK:</strong> {notes.week || 1}</span>
            </div>
          </div>
        </div>


        {/* Authoritative curriculum grounding for the learner's notes */}
        <table className="ges-table ges-meta-table">
          <tbody>
            <tr>
              <th style={{ width: '18%' }}>TOPIC:</th>
              <td colSpan="3">
                <EditableBlock
                  editor={editor}
                  path="study_notes.topic"
                  label="Topic"
                  fallback={notes.topic || meta.sub_strand_name || ''}
                  multiline={false}
                  paragraphClass="activity-text"
                />
              </td>
            </tr>
            <tr>
              <th>STRAND:</th>
              <td colSpan="3">
                {meta.strand_code ? `${meta.strand_code}: ` : ''}{meta.strand_name}
              </td>
            </tr>
            <tr>
              <th>SUB-STRAND:</th>
              <td colSpan="3">
                {meta.sub_strand_code ? `${meta.sub_strand_code}: ` : ''}{meta.sub_strand_name}
              </td>
            </tr>
            <tr className="highlight-row">
              <th>INDICATOR:</th>
              <td colSpan="3">
                <span className="indicator-code-badge">{meta.indicator_code}</span>
                <span className="indicator-text">{meta.indicator_description}</span>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Study notes body: learner-facing content only, no teaching steps */}
        <div className="learner-delivery-section">
          <h3 className="doc-section-heading">STUDY NOTES</h3>

          <div className="learner-notes-sheet">
            {(text('study_notes.introduction') || editor.editing) && (
              <EditableBlock
                editor={editor}
                path="study_notes.introduction"
                label="Introduction"
                paragraphClass="learner-note-intro"
              />
            )}

            {sections.map((section, idx) => (
              <div key={idx} className="learner-note-section">
                {(text(`study_notes.sections[${idx}].heading`) || editor.editing) && (
                  <EditableBlock
                    editor={editor}
                    path={`study_notes.sections[${idx}].heading`}
                    label={`Section ${idx + 1} heading`}
                    fallback={section.heading || ''}
                    multiline={false}
                    paragraphClass="learner-note-heading"
                    editorClassName="rt-editor-wrap--heading"
                  />
                )}
                {(joinList(section.points, '\n') || editor.editing) && (
                  <EditableList
                    editor={editor}
                    path={`study_notes.sections[${idx}].points`}
                    fallback={toList(section.points)}
                    label={`Section ${idx + 1} point`}
                    ordered={false}
                    listClass="learner-note-points"
                    paragraphClass="learner-note-line"
                  />
                )}
              </div>
            ))}

            {keyWords.length > 0 && (
              <div className="learner-note-section">
                <h4 className="learner-note-heading">KEY WORDS</h4>
                <ul className="learner-keyword-list">
                  {keyWords.map((word, idx) => (
                    <li key={idx}>
                      <EditableBlock
                        editor={editor}
                        path={`study_notes.key_words[${idx}].term`}
                        label={`Key word ${idx + 1}`}
                        fallback={String(word.term ?? '')}
                        multiline={false}
                        paragraphClass="kw-term"
                        editorClassName="rt-editor-wrap--inline"
                      />
                      {(word.meaning || editor.editing) && (
                        <>
                          <span className="kw-separator">: </span>
                          <EditableBlock
                            editor={editor}
                            path={`study_notes.key_words[${idx}].meaning`}
                            label={`Explanation of key word ${idx + 1}`}
                            fallback={String(word.meaning ?? '')}
                            paragraphClass="kw-meaning"
                            editorClassName="rt-editor-wrap--inline"
                          />
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(joinList(notes.examples, '\n') || editor.editing) && (
              <div className="learner-note-section">
                <h4 className="learner-note-heading">EXAMPLES</h4>
                <EditableList
                  editor={editor}
                  path="study_notes.examples"
                  fallback={toList(notes.examples)}
                  label="Example"
                  ordered
                  listClass="exercises-list"
                  paragraphClass="learner-note-line"
                />
              </div>
            )}

            {(text('study_notes.summary') || editor.editing) && (
              <div className="learner-note-section">
                <h4 className="learner-note-heading">SUMMARY</h4>
                <EditableBlock
                  editor={editor}
                  path="study_notes.summary"
                  label="Summary"
                  paragraphClass="learner-note-summary"
                />
              </div>
            )}
          </div>

          {(joinList(notes.review_questions, '\n') || editor.editing) && (
            <div className="exercises-sheet">
              <h4 className="exercises-title">REVIEW QUESTIONS (TEST YOURSELF)</h4>
              <EditableList
                editor={editor}
                path="study_notes.review_questions"
                fallback={toList(notes.review_questions)}
                label="Review question"
                ordered
                listClass="exercises-list"
                paragraphClass="learner-note-line"
              />
            </div>
          )}
        </div>

        {(planData._ai_generated === false || editor.editedCount > 0) && (
          <div className="doc-provenance-note">
            {planData._ai_generated === false && <p>{OFFLINE_TEMPLATE_NOTICE}</p>}
            {editor.editedCount > 0 && (
              <p>
                Edited by {planData.edited_by || 'the class teacher'}
                {planData.edited_at ? ` on ${formatEditedAt(planData.edited_at)}` : ''} — the generated
                text is retained on the school&apos;s record.
              </p>
            )}
          </div>
        )}
        <footer className="doc-footer" aria-label="Document attribution">
          <span>
            Generated by GenesisOs | NaCCA Learner Notes | Indicator: {meta.indicator_code || '—'} |{' '}
            {meta.level || 'Basic 5'} {meta.subject || 'Science'}
          </span>
        </footer>
      </div>
    </div>
  );
}

/**
 * Week-long coverage document: one complete lesson per official exemplar.
 *
 * Rendered when the teacher chose "Single Lesson (all N exemplars)". The engine
 * returns `exemplar_lessons` — one entry per NaCCA exemplar, each with its own
 * Starter / Main Activities / Reflection — plus a top-level `phases` block that is
 * a WEEK OVERVIEW rather than a lesson. Both print: the overview is the "week at a
 * glance" sheet, and every lesson below it is a complete lesson a teacher can take
 * into class on its own, which is the whole point of asking for full coverage.
 */
function ExemplarCoverageDocument({ planData, planId, onBack, onSaved, onRegenerateRemaining, isRegenerating, regeneratingIndex, actionDockContent, teachingDaysMode = false, weeklyPlanMode = false }) {
  const [copied, setCopied] = useState(false);
  const [copiedForWord, setCopiedForWord] = useState(false);
  const [showSmartboard, setShowSmartboard] = useState(false);
  const [isPublishedToPortal, setIsPublishedToPortal] = useState(planData?.is_published || false);
  const editor = usePlanEditor({ planData, planId, onSaved });
  const documentTitle = weeklyPlanMode
    ? 'GES Weekly Lesson Plan'
    : teachingDaysMode ? 'GES Multi-Day Lesson Plan' : 'GES Week-Long Coverage Plan';

  const meta = planData.curriculum_metadata || {};
  const overview = planData.lesson_overview || {};
  const scheme = planData.scheme || {};
  const lessonCollection = teachingDaysMode ? 'teaching_days' : 'exemplar_lessons';
  const availableLessons = Array.isArray(planData[lessonCollection]) ? planData[lessonCollection] : [];
  const requestedLessonCount = Number(richHtmlToPlainText(editor.value(
    'lesson_overview.session_count',
    String(planData.lesson_overview?.session_count || availableLessons.length),
  )));
  const visibleLessonCount = Number.isFinite(requestedLessonCount)
    ? Math.max(1, Math.min(availableLessons.length, requestedLessonCount))
    : availableLessons.length;
  const lessons = weeklyPlanMode
    ? availableLessons
    : availableLessons.slice(0, visibleLessonCount);

  // Day-level regeneration. `exemplars_pending` holds the 1-based exemplar
  // numbers the AI could not plan inside the shared budget, so each such day is
  // retried on its own and merged back into this same document.
  const pendingIndexes = !teachingDaysMode && Array.isArray(planData.exemplars_pending)
    ? planData.exemplars_pending
        .map((n) => Number(n))
        .filter((n) => Number.isFinite(n) && n >= 1)
    : [];
  const pendingSet = new Set(pendingIndexes);
  const hasPendingDays = pendingIndexes.length > 0;
  const canRegenerate = Boolean(planId) && typeof onRegenerateRemaining === 'function';
  const dayExemplarIndex = (lesson, idx) => Number(lesson?.exemplar_index) || idx + 1;
  const regenerateDay = (exemplarIndex) => {
    if (!canRegenerate || isRegenerating) return;
    onRegenerateRemaining([exemplarIndex], exemplarIndex);
  };
  const overviewPhases = planData.phases || {};
  const overviewStarter = overviewPhases.phase_1_starter || {};
  const overviewSteps = toList(overviewPhases.phase_2_main_activities);
  const overviewReflection = overviewPhases.phase_3_reflection || {};
  const studyNotes = planData.study_notes || {};
  const studySections = Array.isArray(studyNotes.sections) ? studyNotes.sections : [];
  const studyKeyWords = normaliseKeyWords(studyNotes.key_words);
  const hasStudyNotes = Boolean(
    studyNotes.introduction ||
    studySections.length ||
    studyKeyWords.length ||
    toTextList(studyNotes.summary).length ||
    toTextList(studyNotes.examples).length ||
    toTextList(studyNotes.review_questions).length
  );

  /** The teacher's own wording where they changed it, the engine's otherwise. */
  const text = (path, fallback = '') => richHtmlToPlainText(editor.value(path, fallback));
  const items = (path, fallback) => editor.list(path, fallback).map(richHtmlToPlainText);
  const getWeeklyPacing = (lesson, index) => {
    const base = `teaching_days[${index}].phases`;
    const phases = lesson.phases || {};
    const starter = phases.phase_1_starter || {};
    const main = toList(phases.phase_2_main_activities);
    const reflection = phases.phase_3_reflection || {};
    const phaseDurations = [
      editor.value(`${base}.phase_1_starter.duration`, starter.duration || ''),
      ...main.map((step, stepIndex) => editor.value(
        `${base}.phase_2_main_activities[${stepIndex}].duration`,
        step?.duration || '',
      )),
      editor.value(`${base}.phase_3_reflection.duration`, reflection.duration || ''),
    ].map(durationMinutes);
    const available = Number(lesson.available_duration_minutes)
      || durationMinutes(lesson.available_duration);
    if (!available || phaseDurations.some((minutes) => minutes === null)) {
      return { valid: false, planned: null, available, unallocated: null };
    }
    const planned = phaseDurations.reduce((total, minutes) => total + minutes, 0);
    return { valid: true, planned, available, unallocated: available - planned };
  };

  const flash = (setter) => {
    setter(true);
    setTimeout(() => setter(false), 2500);
  };

  const handleBack = () => {
    if (
      editor.editing &&
      editor.dirty &&
      !window.confirm('You have unsaved changes to this note. Leave without saving them?')
    ) {
      return;
    }
    onBack();
  };

  const handlePrint = () => {
    printSheetAsPdf(planExportFilename(
      planData, editor, weeklyPlanMode ? 'weekly-plan' : teachingDaysMode ? 'teaching-sessions' : 'coverage-plan', 'pdf',
    ));
  };

  const handleCopyForWord = async () => {
    try {
      await copySheetToWordClipboard(documentTitle);
      flash(setCopiedForWord);
    } catch (error) {
      console.error('Failed to copy for Word:', error);
    }
  };

  const handleDownloadWord = async () => {
    try {
      await downloadSheetAsWord(
        documentTitle,
        planExportFilename(
          planData, editor, weeklyPlanMode ? 'weekly-plan' : teachingDaysMode ? 'teaching-sessions' : 'coverage-plan', 'docx',
        ),
      );
    } catch (error) {
      console.error('Failed to download the .docx:', error);
    }
  };

  const handleShareWord = () =>
    shareSheetAsWord(
      documentTitle,
      planExportFilename(
        planData, editor, weeklyPlanMode ? 'weekly-plan' : teachingDaysMode ? 'teaching-sessions' : 'coverage-plan', 'docx',
      ),
    );

  /** Plain-text export: one block per lesson, so a teacher can paste into a doc. */
  const handleCopyText = () => {
    try {
      const header = [
        teachingDaysMode
          ? weeklyPlanMode
            ? 'GHANA EDUCATION SERVICE (GES) - WEEKLY LESSON PLAN'
            : 'GHANA EDUCATION SERVICE (GES) - MULTI-DAY LESSON PLAN'
          : 'GHANA EDUCATION SERVICE (GES) - WEEK-LONG COVERAGE PLAN (ONE LESSON PER EXEMPLAR)',
        `Subject: ${meta.subject || 'Science'}`,
        `Class: ${meta.level || 'Basic 5'}`,
        `Week: ${overview.week || 1} | ${lessons.length} lesson${lessons.length === 1 ? '' : 's'}`,
        `Topic / Sub-Strand: ${meta.sub_strand_name || overview.topic || ''}`,
        `Strand: ${meta.strand_code} - ${meta.strand_name}`,
        `Content Standard: ${meta.content_standard_code} - ${meta.content_standard_description}`,
        ...(weeklyPlanMode
          ? (meta.indicators || []).map((indicator) => `Indicator: ${indicator.code} - ${indicator.description}`)
          : [`Indicator: ${meta.indicator_code} - ${meta.indicator_description}`]),
      ].join('\n');

      const body = lessons.map((lesson, idx) => {
        const lessonPath = `${lessonCollection}[${idx}]`;
        const base = `${lessonPath}.phases`;
        const phases = lesson.phases || {};
        const steps = toList(phases.phase_2_main_activities);
        const reflection = phases.phase_3_reflection || {};
        const starter = phases.phase_1_starter || {};
        const pacing = weeklyPlanMode ? getWeeklyPacing(lesson, idx) : null;
        return [
          `${teachingDaysMode ? `${weeklyPlanMode ? 'LESSON' : 'DAY'} ${lesson.day_number || idx + 1}` : `LESSON ${idx + 1}`} OF ${lessons.length} — ${lesson.title || ''}`,
          ...(teachingDaysMode
            ? [
                `Focus: ${text(`${lessonPath}.focus`, lesson.focus || '')}`,
                `Weekday: ${text(`${lessonPath}.weekday`, lesson.weekday || '') || 'Not assigned'}`,
                ...(weeklyPlanMode ? [
                  `Indicators: ${(lesson.indicator_codes || []).join(', ')}`,
                  `Time: ${lesson.duration} planned / ${lesson.available_duration} available; ${lesson.unallocated_minutes} minutes unallocated`,
                ] : []),
              ]
            : [`Official exemplar: ${lesson.exemplar || ''}`]),
          `Duration: ${weeklyPlanMode
            ? (pacing?.valid
              ? `${pacing.planned} mins planned / ${pacing.available} mins available; ${
                  pacing.unallocated >= 0
                    ? `${pacing.unallocated} mins unallocated`
                    : `${Math.abs(pacing.unallocated)} mins over`
                }`
              : 'Review phase durations')
            : text(`${lessonPath}.duration`, lesson.duration || '')}`,
          `Performance indicator: ${toTextList(lesson.performance_indicators).join(' | ')}`,
          `TLMs: ${joinList(lesson.teaching_learning_materials, ', ')}`,
          '',
          `PHASE 1: STARTER (${text(`${base}.phase_1_starter.duration`, starter.duration || '')})`,
          `Teacher Activities: ${text(`${base}.phase_1_starter.teacher_activities`)}`,
          `Learner Activities: ${text(`${base}.phase_1_starter.learner_activities`)}`,
          '',
          'PHASE 2: MAIN ACTIVITIES',
          steps.map((s, sIdx) => [
            `${s.step || `Step ${sIdx + 1}`}: ${text(`${base}.phase_2_main_activities[${sIdx}].title`, s.title || '')}`,
            `Teacher: ${text(`${base}.phase_2_main_activities[${sIdx}].teacher_activities`)}`,
            `Learner: ${text(`${base}.phase_2_main_activities[${sIdx}].learner_activities`)}`,
          ].join('\n')).join('\n'),
          '',
          `DETAILED LEARNER NOTES (LESSON ${idx + 1}):`,
          noteToPlainText(editor.note(`${base}.detailed_student_notes`)),
          '',
          `CLASS EXERCISES (LESSON ${idx + 1}):`,
          items(`${base}.class_exercises`, toList(phases.class_exercises)).map((ex, exIdx) => `${exIdx + 1}. ${ex}`).join('\n'),
          '',
          `PHASE 3: REFLECTION (${text(`${base}.phase_3_reflection.duration`, reflection.duration || '')})`,
          `Summary: ${text(`${base}.phase_3_reflection.summary_plenary`)}`,
          'Assessment Questions:',
          items(`${base}.phase_3_reflection.formative_assessment_questions`, toList(reflection.formative_assessment_questions)).map((q) => `- ${q}`).join('\n'),
          'Homework:',
          items(`${base}.phase_3_reflection.homework_or_project`, toList(reflection.homework_or_project)).map((h, hIdx) => `${hIdx + 1}. ${h}`).join('\n'),
        ].join('\n');
      }).join(`\n\n${'-'.repeat(60)}\n\n`);

      navigator.clipboard.writeText(`${header}\n\n${body}`);
      flash(setCopied);
    } catch (err) {
      console.error('Failed to copy text:', err);
    }
  };

  return (
    <div className="lesson-note-wrapper">
      {showSmartboard && (
        <SmartboardPresenter
          planData={planData}
          editor={editor}
          onClose={() => setShowSmartboard(false)}
        />
      )}

      <DocumentToolbar
        onBack={handleBack}
        planId={planId}
        isAiGenerated={planData._ai_generated}
        copied={copied}
        copiedForWord={copiedForWord}
        onCopy={handleCopyText}
        onCopyForWord={handleCopyForWord}
        onDownloadWord={handleDownloadWord}
        onPrint={handlePrint}
        onLaunchSmartboard={() => setShowSmartboard(true)}
        isPublished={isPublishedToPortal}
        onTogglePublish={() => setIsPublishedToPortal((prev) => !prev)}
        backLabel="New Learner Plan"
        editor={editor}
      />
      <EditorNotice notice={editor.notice} onDismiss={editor.clearNotice} />
      <EditorActionDock editor={editor} planId={planId} onShare={handleShareWord} content={actionDockContent} />

      <div className="ges-document-sheet" id="printable-lesson-note">
        <div className="doc-header">
          <div className="doc-emblem-text">
            <h1 className="doc-ministry-title">GHANA EDUCATION SERVICE</h1>
            <h2 className="doc-sub-title">
              {weeklyPlanMode
                ? 'WEEKLY LESSON PLAN — SELECTED NaCCA INDICATORS (NaCCA 2019 ALIGNED)'
                : teachingDaysMode
                ? 'AI-PROPOSED TEACHING SESSIONS (NaCCA 2019 ALIGNED)'
                : 'WEEK-LONG COVERAGE PLAN — ONE COMPLETE LESSON PER NaCCA EXEMPLAR (NaCCA 2019 ALIGNED)'}
            </h2>
            <div className="doc-meta-strip">
              <span><strong>ACADEMIC TERM:</strong> ________</span>
              <span><strong>CURRICULUM:</strong> NaCCA 2019</span>
              <span><strong>SUBJECT:</strong> {meta.subject || 'Science'}</span>
              <span><strong>CLASS:</strong> {meta.level || 'Basic 5'}</span>
            </div>
          </div>
        </div>

        <table className="ges-table ges-meta-table">
          <tbody>
            <tr>
              <th style={{ width: '15%' }}>WEEK:</th>
              <td style={{ width: '35%' }}>
                <EditableBlock
                  editor={editor}
                  path="lesson_overview.week"
                  label="Week number"
                  fallback={String(overview.week || 1)}
                  multiline={false}
                  paragraphClass="activity-text"
                />
              </td>
              <th style={{ width: '15%' }}>{teachingDaysMode ? 'LESSONS:' : 'COVERAGE:'}</th>
              <td style={{ width: '35%' }}>
                {teachingDaysMode
                  ? `${lessons.length} lesson${lessons.length === 1 ? '' : 's'} • ${overview.duration || '—'}`
                  : `${lessons.length} lesson${lessons.length === 1 ? '' : 's'} • ${scheme.period_minutes || overview.duration || '—'} each • ${scheme.total_minutes || '—'} mins total`}
              </td>
            </tr>
            <tr>
              <th>CLASS SIZE:</th>
              <td>{planData.class_size || '—'} Learners</td>
              <th>DATE:</th>
              <td>
                <EditableDate
                  editor={editor}
                  path="lesson_overview.date"
                  fallback={overview.date || planData.created_on || ''}
                  label="Plan date"
                />
              </td>
            </tr>
            <tr>
              <th>STRAND:</th>
              <td colSpan="3">
                <strong>{meta.strand_code}:</strong> {meta.strand_name}
              </td>
            </tr>
            <tr>
              <th>SUB-STRAND:</th>
              <td colSpan="3">
                <strong>{meta.sub_strand_code}:</strong> {meta.sub_strand_name || overview.topic}
              </td>
            </tr>
            {Array.isArray(meta.indicators) && meta.indicators.length > 1 ? (
              <tr className="highlight-row">
                <th>INDICATORS:</th>
                <td colSpan="3">
                  {meta.indicators.map((indicator) => (
                    <div key={indicator.code}>
                      <span className="indicator-code-badge">{indicator.code}</span>
                      <span className="indicator-text">{indicator.description}</span>
                    </div>
                  ))}
                </td>
              </tr>
            ) : (
            <tr className="highlight-row">
              <th>INDICATOR:</th>
              <td colSpan="3">
                <span className="indicator-code-badge">{meta.indicator_code}</span>
                <span className="indicator-text">{meta.indicator_description}</span>
              </td>
            </tr>
            )}
          </tbody>
        </table>

        {/* Week overview. Its `phases` block is NOT a lesson: it holds the
            orientation, one step per exemplar lesson, and the consolidation — so
            it prints under its own heading rather than as "PHASE 1/2/3". */}
        {!teachingDaysMode && (
          <h3 className="doc-section-heading">
            WEEK OVERVIEW — {lessons.length} LESSONS, ONE PER OFFICIAL EXEMPLAR
          </h3>
        )}
        {teachingDaysMode && (
          <p className="teaching-day-schedule-hint">
            {weeklyPlanMode
              ? 'Assign a weekday to each lesson. Lessons may be scheduled on the same weekday if that fits your teaching week.'
              : 'Choose the weekday for each session. Sessions may be non-consecutive or scheduled on the same weekday.'}
          </p>
        )}
        {teachingDaysMode && !weeklyPlanMode && (
          <div className="teaching-day-count-control no-print">
            <label htmlFor="teaching-day-count">Sessions to include in this plan</label>
            <select
              id="teaching-day-count"
              className="teaching-day-weekday-select"
              value={visibleLessonCount}
              onChange={(event) => {
                if (!editor.editing) editor.begin();
                editor.setValue('lesson_overview.session_count', event.target.value);
              }}
            >
              {availableLessons.map((_lesson, idx) => (
                <option key={idx + 1} value={idx + 1}>
                  {idx + 1} session{idx === 0 ? '' : 's'}
                </option>
              ))}
            </select>
            <span>You can keep fewer sessions than the AI proposed; the original proposal stays available until you save.</span>
          </div>
        )}
        <table className="ges-table ges-meta-table coverage-schedule-table">
          <thead>
            <tr>
              <th style={{ width: '12%' }}>{teachingDaysMode ? '#' : 'PERIOD'}</th>
              <th style={{ width: '18%' }}>{weeklyPlanMode ? 'LESSON' : teachingDaysMode ? 'SESSION' : 'LESSON'}</th>
              <th>{teachingDaysMode ? 'LEARNING FOCUS' : 'OFFICIAL NaCCA EXEMPLAR TAUGHT'}</th>
              <th style={{ width: '14%' }}>DURATION</th>
              {teachingDaysMode && <th style={{ width: '22%' }}>WEEKDAY</th>}
              {!teachingDaysMode && hasPendingDays && (
                <th className="no-print" style={{ width: '16%' }}>AI PLANNING</th>
              )}
            </tr>
          </thead>
          <tbody>
            {lessons.map((lesson, idx) => (
              <tr key={idx}>
                <td>{idx + 1}</td>
                <td>
                  {teachingDaysMode
                    ? `${weeklyPlanMode ? 'Lesson' : 'Day'} ${lesson.day_number || idx + 1}`
                    : lesson.lesson_label || `Lesson ${idx + 1} of ${lessons.length}`}
                </td>
                <td>
                  {teachingDaysMode
                    ? text(`${lessonCollection}[${idx}].focus`, lesson.focus || lesson.title || '')
                    : lesson.title || lesson.exemplar || ''}
                </td>
                <td>
                  {weeklyPlanMode
                    ? (() => {
                        const pacing = getWeeklyPacing(lesson, idx);
                        return pacing.valid
                          ? `${pacing.planned} planned / ${pacing.available} available; ${
                              pacing.unallocated >= 0
                                ? `${pacing.unallocated} min unallocated`
                                : `${Math.abs(pacing.unallocated)} min over`
                            }`
                          : 'Review timing';
                      })()
                    : text(`${lessonCollection}[${idx}].duration`, lesson.duration || '')}
                </td>
                {hasPendingDays && (
                  <td className="no-print coverage-ai-cell">
                    {pendingSet.has(dayExemplarIndex(lesson, idx)) ? (
                      <button
                        type="button"
                        className="btn-regenerate-day"
                        disabled={isRegenerating || !canRegenerate}
                        onClick={() => regenerateDay(dayExemplarIndex(lesson, idx))}
                        title={
                          canRegenerate
                            ? 'Ask the AI to plan only this day again and merge it into this document'
                            : 'This document must be saved before this day can be regenerated'
                        }
                      >
                        {regeneratingIndex === dayExemplarIndex(lesson, idx) ? (
                          <>
                            <Loader2 size={13} className="spin-icon" /> Regenerating…
                          </>
                        ) : (
                          <>
                            <Zap size={13} /> Regenerate day
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="coverage-ai-done">AI planned</span>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {teachingDaysMode && (
        <div className="teaching-day-assignments no-print" aria-label="Assign teaching days to weekdays">
          {lessons.map((lesson, idx) => (
            <label key={lesson.day_number || idx} className="teaching-day-assignment-control">
              <span>{weeklyPlanMode ? 'Lesson' : 'Day'} {lesson.day_number || idx + 1}: {text(`${lessonCollection}[${idx}].focus`, lesson.focus || lesson.title || 'Teaching session')}</span>
              <select
                className="teaching-day-weekday-select"
                value={text(`${lessonCollection}[${idx}].weekday`, lesson.weekday || '')}
                onChange={(event) => {
                  if (!editor.editing) editor.begin();
                  editor.setValue(`${lessonCollection}[${idx}].weekday`, event.target.value);
                }}
              >
                <option value="">Choose a weekday</option>
                {TEACHING_WEEKDAYS.map((weekday) => (
                  <option key={weekday} value={weekday}>{weekday}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        )}
        {teachingDaysMode && (
        <table className="ges-table ges-meta-table teaching-day-print-assignments">
          <thead>
            <tr><th>{weeklyPlanMode ? 'LESSON' : 'DAY'}</th><th>WEEKDAY</th><th>{weeklyPlanMode ? 'LEARNING FOCUS' : 'SESSION FOCUS'}</th></tr>
          </thead>
          <tbody>
            {lessons.map((lesson, idx) => (
              <tr key={lesson.day_number || idx}>
                <td>{weeklyPlanMode ? 'Lesson' : 'Day'} {lesson.day_number || idx + 1}</td>
                <td>{text(`${lessonCollection}[${idx}].weekday`, lesson.weekday || '') || 'Not assigned'}</td>
                <td>{text(`${lessonCollection}[${idx}].focus`, lesson.focus || lesson.title || '')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        )}

        {/* Any coverage shortfall is stated on the document rather than left to be
            inferred from a missing day. */}
        {((planData.exemplar_coverage_status && planData.exemplar_coverage_status !== 'ok') ||
          (planData.week_overview_status && planData.week_overview_status !== 'ok')) && (
          <div className="notes-unavailable-notice">
            {planData.exemplar_coverage_status && planData.exemplar_coverage_status !== 'ok'
              ? `${planData.exemplar_coverage_status} `
              : ''}
            {planData.week_overview_status && planData.week_overview_status !== 'ok'
              ? `Week overview: ${planData.week_overview_status}`
              : ''}
          </div>
        )}

        {/* Days the AI could not plan arrive as NaCCA fallback lessons so the
            document is never incomplete; the teacher can try just those again. */}
        {Array.isArray(planData.exemplars_pending) && planData.exemplars_pending.length > 0 && (
          <div className="notes-unavailable-notice">
            <strong>Days still planned by fallback:</strong>{' '}
            {planData.exemplars_pending.map((n) => `E${n}`).join(', ')}.
            You can retry just those AI day-plans — everything already written stays as it is.
            <div style={{ marginTop: '8px' }}>
              <button
                type="button"
                className="btn-generate no-print"
                disabled={isRegenerating || !planId}
                onClick={() => onRegenerateRemaining && onRegenerateRemaining(planData.exemplars_pending)}
                title={
                  planId
                    ? 'Ask the AI to plan only these days again and merge them into this document'
                    : 'This document must be saved before days can be regenerated'
                }
              >
                {isRegenerating ? (
                  <>
                    <Loader2 size={16} className="spin-icon" /> Regenerating…
                  </>
                ) : (
                  <>
                    <Zap size={16} /> Regenerate pending days with AI
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {!teachingDaysMode && overviewSteps.length > 0 && (
          <table className="ges-table ges-activities-table">
            <thead>
              <tr>
                <th style={{ width: '22%' }}>WEEK STAGE / DURATION</th>
                <th style={{ width: '39%' }}>TEACHER ACTIVITIES</th>
                <th style={{ width: '39%' }}>LEARNER ACTIVITIES</th>
              </tr>
            </thead>
            <tbody>
              <tr className="phase-row phase-starter">
                <td>
                  <div className="phase-title">WEEK OPENER</div>
                  <EditableBlock
                    editor={editor}
                    path="phases.phase_1_starter.duration"
                    label="Week opener duration"
                    fallback={overviewStarter.duration || ''}
                    multiline={false}
                    paragraphClass="phase-duration"
                  />
                </td>
                <td>
                  <EditableBlock
                    editor={editor}
                    path="phases.phase_1_starter.teacher_activities"
                    label="Week opener teacher activities"
                    paragraphClass="activity-text"
                  />
                </td>
                <td>
                  <EditableBlock
                    editor={editor}
                    path="phases.phase_1_starter.learner_activities"
                    label="Week opener learner activities"
                    paragraphClass="activity-text"
                  />
                </td>
              </tr>

              {overviewSteps.map((step, stepIdx) => (
                <tr key={stepIdx} className="phase-row phase-main">
                  <td>
                    <div className="phase-title">{step.step || `STEP ${stepIdx + 1}`}</div>
                    <EditableBlock
                      editor={editor}
                      path={`phases.phase_2_main_activities[${stepIdx}].duration`}
                      label={`Week step ${stepIdx + 1} duration`}
                      fallback={step.duration || ''}
                      multiline={false}
                      paragraphClass="phase-duration"
                    />
                    <EditableBlock
                      editor={editor}
                      path={`phases.phase_2_main_activities[${stepIdx}].title`}
                      label={`Week step ${stepIdx + 1} title`}
                      fallback={step.title || ''}
                      multiline={false}
                      paragraphClass="step-subtitle"
                    />
                  </td>
                  <td>
                    <EditableBlock
                      editor={editor}
                      path={`phases.phase_2_main_activities[${stepIdx}].teacher_activities`}
                      label={`Week step ${stepIdx + 1} teacher activities`}
                      paragraphClass="activity-text"
                    />
                  </td>
                  <td>
                    <EditableBlock
                      editor={editor}
                      path={`phases.phase_2_main_activities[${stepIdx}].learner_activities`}
                      label={`Week step ${stepIdx + 1} learner activities`}
                      paragraphClass="activity-text"
                    />
                  </td>
                </tr>
              ))}

              <tr className="phase-row phase-reflection">
                <td>
                  <div className="phase-title">WEEK CONSOLIDATION</div>
                  <EditableBlock
                    editor={editor}
                    path="phases.phase_3_reflection.duration"
                    label="Week consolidation duration"
                    fallback={overviewReflection.duration || ''}
                    multiline={false}
                    paragraphClass="phase-duration"
                  />
                </td>
                <td>
                  <EditableBlock
                    editor={editor}
                    path="phases.phase_3_reflection.summary_plenary"
                    label="Week consolidation summary"
                    paragraphClass="activity-text"
                  />
                </td>
                <td>
                  <EditableList
                    editor={editor}
                    path="phases.phase_3_reflection.formative_assessment_questions"
                    fallback={toList(overviewReflection.formative_assessment_questions)}
                    label="Week assessment question"
                    ordered
                    listClass="clean-list clean-list--spaced"
                    paragraphClass="activity-text"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        )}

        {/* One complete lesson per exemplar. Each starts on its own printed page so
            a single lesson can be detached and taken into class. */}
        {lessons.map((lesson, idx) => (
          <React.Fragment key={lesson.exemplar_index || lesson.day_number || idx}>
            <CoverageLessonSheet
              lesson={lesson}
              index={idx}
              total={lessons.length}
              editor={editor}
              text={text}
              isPending={!teachingDaysMode && pendingSet.has(dayExemplarIndex(lesson, idx))}
              canRegenerate={canRegenerate}
              isBusy={isRegenerating}
              isRegeneratingDay={regeneratingIndex === dayExemplarIndex(lesson, idx)}
              onRegenerateDay={regenerateDay}
              lessonCollection={lessonCollection}
              dayMode={teachingDaysMode}
              weeklyPlanMode={weeklyPlanMode}
              weeklyPacing={weeklyPlanMode ? getWeeklyPacing(lesson, idx) : null}
              indicatorMetadata={meta.indicators || []}
            />
          </React.Fragment>
        ))}

        {/* Learner-facing study notes for the whole indicator — one revision
            document for the week, alongside the per-lesson board notes above. */}
        {hasStudyNotes && (
          <div className="learner-delivery-section">
            <h3 className="doc-section-heading">LEARNER STUDY NOTES (FOR THE LEARNER)</h3>
            <div className="learner-notes-sheet">
              {(text('study_notes.introduction', studyNotes.introduction || '') || editor.editing) && (
                <EditableBlock
                  editor={editor}
                  path="study_notes.introduction"
                  label="Introduction"
                  paragraphClass="learner-note-intro"
                />
              )}

              {studySections.map((section, idx) => (
                <div key={idx} className="learner-note-section">
                  {(text(`study_notes.sections[${idx}].heading`, section.heading || '') || editor.editing) && (
                    <EditableBlock
                      editor={editor}
                      path={`study_notes.sections[${idx}].heading`}
                      label={`Section ${idx + 1} heading`}
                      fallback={section.heading || ''}
                      multiline={false}
                      paragraphClass="learner-note-heading"
                      editorClassName="rt-editor-wrap--heading"
                    />
                  )}
                  {(joinList(section.points, '\n') || editor.editing) && (
                    <EditableList
                      editor={editor}
                      path={`study_notes.sections[${idx}].points`}
                      fallback={toList(section.points)}
                      label={`Section ${idx + 1} point`}
                      ordered={false}
                      listClass="learner-note-points"
                      paragraphClass="learner-note-line"
                    />
                  )}
                </div>
              ))}

              {studyKeyWords.length > 0 && (
                <div className="learner-note-section">
                  <h4 className="learner-note-heading">KEY WORDS</h4>
                  <ul className="learner-keyword-list">
                    {studyKeyWords.map((word, idx) => (
                      <li key={idx}>
                        <EditableBlock
                          editor={editor}
                          path={`study_notes.key_words[${idx}].term`}
                          label={`Key word ${idx + 1}`}
                          fallback={String(word.term ?? '')}
                          multiline={false}
                          paragraphClass="kw-term"
                          editorClassName="rt-editor-wrap--inline"
                        />
                        {(word.meaning || editor.editing) && (
                          <>
                            <span className="kw-separator">: </span>
                            <EditableBlock
                              editor={editor}
                              path={`study_notes.key_words[${idx}].meaning`}
                              label={`Explanation of key word ${idx + 1}`}
                              fallback={String(word.meaning ?? '')}
                              paragraphClass="kw-meaning"
                              editorClassName="rt-editor-wrap--inline"
                            />
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(joinList(studyNotes.examples, '\n') || editor.editing) && (
                <div className="learner-note-section">
                  <h4 className="learner-note-heading">EXAMPLES</h4>
                  <EditableList
                    editor={editor}
                    path="study_notes.examples"
                    fallback={toList(studyNotes.examples)}
                    label="Example"
                    ordered
                    listClass="exercises-list"
                    paragraphClass="learner-note-line"
                  />
                </div>
              )}

              {(text('study_notes.summary', studyNotes.summary || '') || editor.editing) && (
                <div className="learner-note-section">
                  <h4 className="learner-note-heading">SUMMARY</h4>
                  <EditableBlock
                    editor={editor}
                    path="study_notes.summary"
                    label="Summary"
                    paragraphClass="learner-note-summary"
                  />
                </div>
              )}
            </div>

            {(joinList(studyNotes.review_questions, '\n') || editor.editing) && (
              <div className="exercises-sheet">
                <h4 className="exercises-title">REVIEW QUESTIONS (TEST YOURSELF)</h4>
                <EditableList
                  editor={editor}
                  path="study_notes.review_questions"
                  fallback={toList(studyNotes.review_questions)}
                  label="Review question"
                  ordered
                  listClass="exercises-list"
                  paragraphClass="learner-note-line"
                />
              </div>
            )}
          </div>
        )}
{/* Sign-off: one block for the week, as on the single-lesson sheet. */}
        <div className="doc-signoff-section">
          <div className="signoff-box">
            <h4 className="signoff-title">TEACHER'S SELF-EVALUATION & REMARKS:</h4>
            <div className="blank-lines">
              <div className="line"></div>
              <div className="line"></div>
            </div>
            <div className="signature-row">
              <span className="sig-item">Teacher's Signature: ______________________</span>
              <span className="sig-item">Date: ____________</span>
            </div>
          </div>

          <div className="signoff-box">
            <h4 className="signoff-title">HEADTEACHER / CURRICULUM LEAD VETTING:</h4>
            <div className="blank-lines">
              <div className="line"></div>
              <div className="line"></div>
            </div>
            <div className="signature-row">
              <span className="sig-item">Vetted By: ___________________________</span>
              <span className="sig-item">Date: ____________</span>
            </div>
          </div>
        </div>

        {(planData._ai_generated === false || editor.editedCount > 0) && (
          <div className="doc-provenance-note">
            {planData._ai_generated === false && <p>{OFFLINE_TEMPLATE_NOTICE}</p>}
            {editor.editedCount > 0 && (
              <p>
                Edited by {planData.edited_by || 'the class teacher'}
                {planData.edited_at ? ` on ${formatEditedAt(planData.edited_at)}` : ''} — the generated
                text is retained on the school&apos;s record.
              </p>
            )}
          </div>
        )}
        <footer className="doc-footer" aria-label="Document attribution">
          <span>
            Generated by GenesisOs | GES NaCCA Coverage Plan | Indicator: {meta.indicator_code || '—'} |{' '}
            {meta.level || 'Basic 5'} {meta.subject || 'Science'}
          </span>
        </footer>
      </div>
    </div>
  );
}
