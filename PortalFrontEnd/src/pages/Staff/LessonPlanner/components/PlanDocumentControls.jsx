import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle, ArrowLeft, BookmarkCheck, BookOpen, Check, Copy, Download,
  FileDown, Globe, Layers, Loader2, Lock, Mail, MessageCircle, MoreHorizontal,
  Pencil, RotateCcw, Save, Send, Share2, Sparkles, Tv, Undo2, X,
} from 'lucide-react';
import RichText from '../RichText.jsx';
import RichTextEditor, { RichListField } from '../RichTextEditor';
import { richHtmlToPlainText } from '../richText';
import { formatDateInput, formatSheetDate, toList, toTextList } from '../planViewUtils';
import { playSound } from '../../../../utils/soundEngine';

/** Screen-only banner for save results and refusals. */
export function EditorNotice({ notice, onDismiss }) {
  const dismissRef = React.useRef(onDismiss);
  dismissRef.current = onDismiss;

  React.useEffect(() => {
    if (!notice || notice.tone !== 'success') return undefined;
    const timeout = window.setTimeout(() => dismissRef.current(), 5000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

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

  return (
    <RichText
      value={value}
      paragraphClass={paragraphClass}
      listClass={listClass}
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
        placeholder="Note title"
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
            placeholder="Section heading"
            className="rt-editor-wrap--heading"
          />

          <div
            className="note-section-header no-print"
            role="toolbar"
            aria-label={`Section ${index + 1} controls`}
            data-editor-chrome="true"
          >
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
  onDownloadWord,
  onDownloadPdf,
  onLaunchSmartboard,
  isPublished,
  onTogglePublish,
  backLabel,
  editor,
  templates,
  templateId,
  onTemplateChange,
  onOpenRoadmap,
  onOpenCopilot,
  children,
}) {
  const busy = editor.saving;
  const [documentView, setDocumentView] = useState('fit-width');
  const [documentProgress, setDocumentProgress] = useState(0);
  const toolbarRef = React.useRef(null);
  const downloadMenuRef = React.useRef(null);
  const moreMenuRef = React.useRef(null);

  React.useEffect(() => {
    const closeMenusOutside = (event) => {
      const moreMenu = moreMenuRef.current;
      const downloadMenu = downloadMenuRef.current;
      if (moreMenu && !moreMenu.contains(event.target)) moreMenu.open = false;
      if (downloadMenu && !downloadMenu.contains(event.target)) downloadMenu.open = false;
    };
    const closeMenusOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      const openMenu = [moreMenuRef.current, downloadMenuRef.current]
        .find((menu) => menu?.open);
      if (!openMenu) return;
      event.preventDefault();
      openMenu.open = false;
      openMenu.querySelector('summary')?.focus();
    };

    document.addEventListener('pointerdown', closeMenusOutside);
    document.addEventListener('keydown', closeMenusOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeMenusOutside);
      document.removeEventListener('keydown', closeMenusOnEscape);
    };
  }, []);

  React.useEffect(() => {
    const workspace = toolbarRef.current?.closest('.lesson-note-wrapper');
    if (workspace) workspace.dataset.documentView = documentView;
  }, [documentView]);

  React.useEffect(() => {
    const sheet = toolbarRef.current?.closest('.lesson-note-wrapper')?.querySelector('.ges-document-sheet');
    if (!sheet) return undefined;
    const updateProgress = () => {
      const scrollableHeight = sheet.scrollHeight - sheet.clientHeight;
      setDocumentProgress(scrollableHeight > 0 ? Math.round((sheet.scrollTop / scrollableHeight) * 100) : 0);
    };
    updateProgress();
    sheet.addEventListener('scroll', updateProgress, { passive: true });
    return () => sheet.removeEventListener('scroll', updateProgress);
  }, []);

  return (
    <div ref={toolbarRef} className="no-print lesson-toolbar">
      <button
        type="button"
        onClick={() => {
          playSound('navigate');
          onBack();
        }}
        className="btn-toolbar btn-toolbar--ghost"
      >
        <ArrowLeft size={16} />
        <span className="btn-toolbar-label">{backLabel || 'New Plan'}</span>
      </button>

      {children}

      <div className="toolbar-info">
        {planId && (
          <span className="plan-id-tag">
            <BookmarkCheck size={14} className="text-emerald" /> Saved
          </span>
        )}
        {editor.editing && editor.dirty && (
          <span className="editor-dirty-tag">Unsaved changes</span>
        )}
      </div>

      <div className="toolbar-actions">
        <div className="document-view-controls" role="group" aria-label="Document size">
          <button
            type="button"
            className={documentView === 'fit-width' ? 'is-active' : ''}
            aria-pressed={documentView === 'fit-width'}
            onClick={() => setDocumentView('fit-width')}
          >
            Fit width
          </button>
          <button
            type="button"
            className={documentView === 'fit-page' ? 'is-active' : ''}
            aria-pressed={documentView === 'fit-page'}
            onClick={() => setDocumentView('fit-page')}
          >
            Fit page
          </button>
          <output className="document-position" aria-label={`Document position ${documentProgress} percent`}>
            {documentProgress}%
          </output>
        </div>
        {Array.isArray(templates) && templates.length > 0 && onTemplateChange && (
          <label className="template-selector-group">
            <span className="template-selector-label">Template</span>
            <select
              className="template-selector-select"
              value={templateId}
              onChange={(e) => {
                playSound('select');
                onTemplateChange(e.target.value);
              }}
              aria-label="Lesson plan template"
              disabled={busy}
            >
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.shortName || tpl.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {onLaunchSmartboard && (
          <button
            type="button"
            onClick={() => {
              playSound('click');
              onLaunchSmartboard();
            }}
            className="btn-toolbar btn-toolbar--ghost"
            title="Launch interactive full-screen Smartboard slide deck for classroom presentation."
          >
            <Tv size={16} />
            <span className="btn-toolbar-label">Smartboard</span>
          </button>
        )}

        {!editor.editing && editor.editedCount > 0 && (
          <button
            type="button"
            onClick={() => {
              playSound('click');
              editor.reset();
            }}
            className="btn-toolbar btn-toolbar--ghost"
            disabled={busy}
            title="Remove every edit and print the generated text again."
          >
            <RotateCcw size={16} />
            <span className="btn-toolbar-label">Revert</span>
          </button>
        )}

        {(onOpenRoadmap || onOpenCopilot) && (
          <details ref={moreMenuRef} className="toolbar-more-menu">
            <summary
              className="btn-toolbar btn-toolbar--neutral toolbar-more-trigger"
              aria-label="More plan tools"
              title="More plan tools"
            >
              <MoreHorizontal size={19} />
            </summary>
            <div className="toolbar-more-options" role="group" aria-label="Plan tools">
              {onOpenRoadmap && (
                <button
                  type="button"
                  onClick={() => {
                    moreMenuRef.current.open = false;
                    onOpenRoadmap();
                  }}
                >
                  <Layers size={16} />
                  Module roadmap
                </button>
              )}
              {onOpenCopilot && (
                <button
                  type="button"
                  onClick={() => {
                    moreMenuRef.current.open = false;
                    onOpenCopilot();
                  }}
                >
                  <Sparkles size={16} />
                  NaCCA standards &amp; AI copilot
                </button>
              )}
            </div>
          </details>
        )}

        <details ref={downloadMenuRef} className="toolbar-download-menu">
          <summary
            className="btn-toolbar btn-toolbar--neutral toolbar-download-trigger"
            aria-label="Download document"
            title="Download as Word or PDF"
            aria-disabled={editor.editing || busy}
          >
            <Download size={17} />
          </summary>
          <div className="toolbar-download-options" role="group" aria-label="Download format">
            <button
              type="button"
              onClick={() => {
                downloadMenuRef.current.open = false;
                playSound('click');
                onDownloadWord();
              }}
              disabled={editor.editing || busy}
            >
              <FileDown size={16} />
              Word document (.docx)
            </button>
            <button
              type="button"
              onClick={() => {
                downloadMenuRef.current.open = false;
                playSound('click');
                onDownloadPdf();
              }}
              disabled={editor.editing || busy}
            >
              <FileDown size={16} />
              PDF document
            </button>
          </div>
        </details>
      </div>
    </div>
  );
}

export function EditorActionDock({ editor, planId, onShare, content, onBeginEdit, portalTarget }) {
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

  // Keep the fixed dock outside the app's scroll container so it cannot be clipped.
  return createPortal(
    <div className="editor-action-group no-print">
      {content}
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
              <span className="btn-toolbar-label">Cancel</span>
            </button>
            <button
              type="button"
              onClick={editor.save}
              className="btn-toolbar btn-toolbar--primary"
              disabled={busy || !editor.dirty}
            >
              {busy ? <Loader2 size={16} className="spin-icon" /> : <Save size={16} />}
              <span className="btn-toolbar-label">{busy ? 'Saving...' : 'Save changes'}</span>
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
                    <FileDown size={16} /> Download Word document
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
              <span className="btn-toolbar-label">{sharing ? 'Preparing...' : 'Share document'}</span>
            </button>
            <button
              type="button"
              onClick={() => { setShareMenuOpen(false); (onBeginEdit || editor.begin)(); }}
              className="btn-toolbar btn-toolbar--primary"
              disabled={!planId}
              title={planId ? 'Edit this note' : 'This note has no saved record to edit yet.'}
            >
              <Pencil size={16} />
              <span className="btn-toolbar-label">Edit</span>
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
    </div>,
    portalTarget || document.body,
  );
}
