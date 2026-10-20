import React, { useState } from 'react';
import {
  AlertTriangle, AlignLeft, ArrowLeft, BookmarkCheck, BookOpen, Check, Copy,
  FileDown, Globe, List, ListOrdered, Loader2, Lock, Mail, MessageCircle,
  Pencil, Printer, RotateCcw, Save, Send, Share2, Sparkles, Tv, Undo2, X,
} from 'lucide-react';
import RichText from '../RichText.jsx';
import RichTextEditor, { RichListField } from '../RichTextEditor';
import { richHtmlToPlainText } from '../richText';
import { formatDateInput, formatSheetDate, toList, toTextList } from '../planViewUtils';

/** Screen-only banner for save results and refusals. */
export function EditorNotice({ notice, onDismiss }) {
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
export function EditableBlock({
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
export function EditableList({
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

export function EditableDate({ editor, path, fallback = '', label }) {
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

/** A duration stays easy to scan in the document and becomes a numeric control while editing. */
export function EditableDuration({ editor, path, fallback = '', label }) {
  const rawValue = richHtmlToPlainText(editor.value(path, fallback)).trim();
  const match = rawValue.match(/^(\d+)(?:\s*(?:mins?|minutes?))?$/i);
  const minutes = match ? match[1] : '';

  if (!editor.editing || !editor.canEdit(path)) {
    return (
      <span className="phase-duration">
        {minutes || '—'}
      </span>
    );
  }

  return (
    <label className="lesson-duration-editor">
      <input
        type="number"
        min="1"
        max="120"
        step="1"
        inputMode="numeric"
        value={minutes}
        aria-label={label}
        onChange={(event) => {
          const value = event.target.value;
          editor.setValue(path, value ? `${value} mins` : '');
        }}
      />
      <span>min</span>
    </label>
  );
}

/** The three shapes a note section can take, as a segmented control. */
const NOTE_KIND_OPTIONS = [
  { kind: 'steps', label: 'Numbered steps', Icon: ListOrdered },
  { kind: 'bullets', label: 'Bullet points', Icon: List },
  { kind: 'paragraph', label: 'Paragraph', Icon: AlignLeft },
];

/** One section's points, in the style its `kind` names. */
export function NotePoints({ section, paragraphClass = 'learner-note-line', listClass = 'learner-note-points' }) {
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
export function BoardNote({ editor, path, label }) {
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
 * Shared screen-only action toolbar used by both the GES lesson plan and the
 * learner-notes document, so the two sheets cannot drift apart.
 *
 * Editing lives here rather than in each sheet: save, discard and revert, plus
 * Word-shaped export, behave identically for both artifacts.
 */
export function DocumentToolbar({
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
        <span>{backLabel || 'New Plan'}</span>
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

export function EditorActionDock({ editor, planId, onShare, content }) {
  const busy = editor.saving;
  const [sharing, setSharing] = useState(false);
  const [shareMessage, setShareMessage] = useState('');
  const [shareMenuOpen, setShareMenuOpen] = useState(false);

  const handleShare = async (destination = 'native') => {
    setSharing(true);
    setShareMessage('');
    try {
      const result = await onShare(destination);
      if (result === 'menu') {
        setShareMenuOpen(true);
      } else if (result === 'copied') {
        setShareMessage('Full document text copied. Paste it into any social app, or download the DOCX to attach the formatted plan.');
      } else if (result === 'opened') {
        setShareMessage('A text preview opened in the selected app. Download the DOCX to share the full formatted plan.');
      } else if (result === 'downloaded') {
        setShareMessage('DOCX downloaded. Attach it to a message or social post.');
      } else if (result === 'email-prepared') {
        setShareMessage('PDF downloaded and email draft opened. Attach the PDF before sending.');
      } else if (result === 'pdf-downloaded') {
        setShareMessage('PDF downloaded. Attach it to an email to share the full plan.');
      }
    } catch (error) {
      if (error?.name !== 'AbortError') {
        setShareMessage(error?.message || 'Could not share this document.');
      }
    } finally {
      setSharing(false);
    }
  };

  const startShare = () => {
    if (shareMenuOpen) {
      setShareMenuOpen(false);
      return;
    }
    if (typeof window !== 'undefined' && window.matchMedia?.('(min-width: 769px)').matches) {
      setShareMessage('');
      setShareMenuOpen(true);
      return;
    }
    handleShare();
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
            {shareMenuOpen && (
              <div id="editor-share-menu" className="editor-share-menu" role="group" aria-label="Share document options">
                <div className="editor-share-menu-heading">
                  <strong>Share this plan</strong>
                  <button
                    type="button"
                    onClick={() => setShareMenuOpen(false)}
                    aria-label="Close share options"
                  >
                    <X size={16} />
                  </button>
                </div>
                <p>WhatsApp and X receive a text preview. Email sharing sends the PDF where supported; otherwise, download and attach the PDF.</p>
                <div className="editor-share-menu-actions">
                  <button type="button" onClick={() => { setShareMenuOpen(false); handleShare('whatsapp'); }}>
                    <MessageCircle size={16} /> WhatsApp
                  </button>
                  <button type="button" onClick={() => { setShareMenuOpen(false); handleShare('x'); }}>
                    <Send size={16} /> X
                  </button>
                  <button type="button" onClick={() => { setShareMenuOpen(false); handleShare('email'); }}>
                    <Mail size={16} /> Email PDF
                  </button>
                  <button type="button" onClick={() => { setShareMenuOpen(false); handleShare('copy'); }}>
                    <Copy size={16} /> Copy full text
                  </button>
                  <button type="button" onClick={() => { setShareMenuOpen(false); handleShare('download'); }}>
                    <FileDown size={16} /> Download DOCX
                  </button>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={startShare}
              className="btn-toolbar btn-toolbar--neutral"
              disabled={sharing || !onShare}
              aria-expanded={shareMenuOpen}
              aria-controls={shareMenuOpen ? 'editor-share-menu' : undefined}
              title="Share this plan as a PDF, copy its text, or download the editable DOCX."
            >
              {sharing ? <Loader2 size={16} className="spin-icon" /> : <Share2 size={16} />}
              <span>{sharing ? 'Preparing...' : 'Share document'}</span>
            </button>
            <button
              type="button"
              onClick={() => { setShareMenuOpen(false); editor.begin(); }}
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
