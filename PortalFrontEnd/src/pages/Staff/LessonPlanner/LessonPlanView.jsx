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
  Zap,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

import RichText from './RichText.jsx';
import RichTextEditor, { RichListField } from './RichTextEditor';
import usePlanEditor from './usePlanEditor';
import { copySheetToWordClipboard, downloadSheetAsWord } from './wordExport';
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

  return <RichText value={value} paragraphClass={paragraphClass} listClass={listClass} />;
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

  if (!items.length) return null;

  return (
    <ListTag className={listClass}>
      {items.map((item, index) => (
        <li key={index}>
          <RichText value={item} paragraphClass={paragraphClass} listClass={listClass} />
        </li>
      ))}
    </ListTag>
  );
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

        {editor.editing ? (
          <>
            <button
              type="button"
              onClick={editor.discard}
              className="btn-toolbar btn-toolbar--ghost"
              disabled={busy}
            >
              <Undo2 size={16} />
              <span>Discard</span>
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
              onClick={editor.begin}
              className="btn-toolbar btn-toolbar--neutral"
              disabled={!planId}
              title={planId ? 'Edit this note' : 'This note has no saved record to edit yet.'}
            >
              <Pencil size={16} />
              <span>Edit</span>
            </button>
            {editor.editedCount > 0 && (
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
          </>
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
          title="Download this note as a .doc you can keep editing in Word."
        >
          <FileDown size={16} />
          <span>Save as .doc</span>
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

export default function LessonPlanView({ planData, planId, onBack, onSaved }) {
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
      />
    );
  }

  const meta = planData.curriculum_metadata || {};
  const overview = planData.lesson_overview || {};
  const phases = planData.phases || {};
  const starter = phases.phase_1_starter || {};
  const mainActivities = toList(phases.phase_2_main_activities);
  const reflection = phases.phase_3_reflection || {};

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
    window.print();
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
        `ges-lesson-plan-${meta.indicator_code || 'note'}.docx`,
      );
    } catch (error) {
      console.error('Failed to download the .docx:', error);
    }
  };

  const handleCopyText = () => {
    try {
      const plainText = `
GHANA EDUCATION SERVICE (GES) - WEEKLY LESSON PLAN
Subject: ${meta.subject || 'Science'}
Class: ${meta.level || 'Basic 5'}
Week: ${text('lesson_overview.week', String(overview.week || 1))} | Duration: ${overview.duration || '60 mins'}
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
                 {formatSheetDate(planData.created_on) || '________'}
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
                  {toList(meta.core_competencies).map((comp, idx) => (
                    <span key={idx} className="doc-pill competency">{comp}</span>
                  ))}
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

        {/* Footer verification tag */}
        <div className="doc-footer">
          <span>Generated by Genesis OS • GES NaCCA Lesson Plan Engine</span>
          <span>Indicator: {meta.indicator_code}</span>
          <span>{meta.level || 'Basic 5'} {meta.subject || 'Science'}</span>
          {planData._ai_generated === false && (
            <span className="doc-footer-disclosure">{OFFLINE_TEMPLATE_NOTICE}</span>
          )}
          {/* Same disclosure principle as the offline-template notice above: a
              printed sheet must not present a teacher's rewording as the engine's
              own output, and the school's record keeps both. */}
          {editor.editedCount > 0 && (
            <span className="doc-footer-disclosure">
              Edited by {planData.edited_by || 'the class teacher'}
              {planData.edited_at ? ` on ${formatEditedAt(planData.edited_at)}` : ''} — the generated
              text is retained on the school&apos;s record.
            </span>
          )}
        </div>
      </div>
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
function LearnerNotesDocument({ planData, planId, onBack, onSaved }) {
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
        `learner-notes-${meta.indicator_code || 'note'}.docx`,
      );
    } catch (error) {
      console.error('Failed to download the .docx:', error);
    }
  };

  const handlePrint = () => {
    window.print();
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

        <div className="doc-footer">
          <span>Generated by Genesis OS - NaCCA Learner Notes Engine</span>
          <span>Indicator: {meta.indicator_code}</span>
          <span>{meta.level || 'Basic 5'} {meta.subject || 'Science'}</span>
          {planData._ai_generated === false && (
            <span className="doc-footer-disclosure">{OFFLINE_TEMPLATE_NOTICE}</span>
          )}
          {editor.editedCount > 0 && (
            <span className="doc-footer-disclosure">
              Edited by {planData.edited_by || 'the class teacher'}
              {planData.edited_at ? ` on ${formatEditedAt(planData.edited_at)}` : ''} — the generated
              text is retained on the school&apos;s record.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

