import { createPortal } from 'react-dom';
import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Loader2, Zap, BookOpen, GraduationCap, X, Sparkles, AlertCircle, MoreHorizontal } from 'lucide-react';
import usePlanEditor from './usePlanEditor';
import {
  buildPlanFilename,
  copySheetToWordClipboard,
  downloadSheetAsPdf,
  downloadSheetAsWord,
  shareSheetAsWord,
} from './wordExport';
import { richHtmlToPlainText, noteToPlainText } from './richText';
import SmartboardPresenter from './SmartboardPresenter';
import NetlifyErrorBar from './components/NetlifyErrorBar';
import {
  BoardNote, DocumentToolbar, EditableBlock, EditableDate, EditableDuration, EditableList,
  EditorActionDock, EditorNotice,
} from './components/PlanDocumentControls';
import { getConfiguredLessonDuration, normaliseKeyWords, toList, toTextList } from './planViewUtils';
import { ConsolidatedWeeklyLearnerPlan, DetailedWeeklyLearnerPlan } from './WeeklyLearnerPlanViews';
import WeeklyPlanReview from './components/WeeklyPlanReview';
import { fetchLessonSupportNotes, generateLessonSupportNotes, generatePublicLessonSupportNotes, suggestPerformanceIndicators } from '../../../api/staff/lessons';
import { suggestPerformanceIndicatorsPublic } from '../../../api/public/lessons';
import { deduplicatePerformanceIndicators } from './performanceIndicatorDedupe';
import LessonPlanTemplateRenderer from './templates/TemplateRenderer';
import CoverageRetryGuidance from './templates/CoverageRetryGuidance';
import {
  LESSON_PLAN_TEMPLATES,
  getStoredTemplateId,
  getTemplateById,
  setStoredTemplateId,
} from './templates/templateRegistry';
import GoogleDocsPlanEditor from './components/GoogleDocsPlanEditor';
import ApaReferenceText from './components/ApaReferenceText';
import NotesStudyReader from '../../Learn/NotesStudio/reader/NotesStudyReader';
import NotesChatReader from '../../Learn/NotesChat/NotesChatReader';
import OrientationNextTaskBar from '../../Learn/TeacherOrientation/OrientationNextTaskBar';
import { readOrientationFromSearchParams } from '../../Learn/TeacherOrientation/orientationTracker';
import {
  formatApaReferencePlainText,
  resolvePhase2Competencies,
} from './components/apaReferenceUtils';

function capturePrintableSheetHtml() {
  const sheet = document.getElementById('printable-lesson-note');
  if (!sheet) return '<p></p>';
  const clone = sheet.cloneNode(true);
  const isTemplateOne = sheet.dataset.templateId === 'template_1';

  const weekHeader = isTemplateOne ? clone.querySelector('.template-1-week') : null;
  if (weekHeader) {
    const weekValue = weekHeader.querySelector('.template-1-week-num')?.textContent?.trim() || '';
    const combinedWeek = document.createElement('p');
    combinedWeek.className = 'template-1-week';
    const weekLabel = document.createElement('span');
    weekLabel.textContent = 'WEEK';
    const weekNumber = document.createElement('span');
    weekNumber.textContent = weekValue;
    combinedWeek.append(weekLabel, weekNumber);
    weekHeader.replaceWith(combinedWeek);
  }

  clone.querySelectorAll('.template-1-field-label').forEach((label) => {
    const strong = document.createElement('strong');
    strong.innerHTML = label.innerHTML;
    label.replaceWith(strong);
  });

  clone.querySelectorAll('.template-1-assessment-label').forEach((label) => {
    const paragraph = document.createElement('p');
    paragraph.className = label.className;
    paragraph.innerHTML = label.innerHTML;
    label.replaceWith(paragraph);
  });

  clone.querySelectorAll('.template-1-day-title, .template-1-day-meta, .template-1-sublabel, .template-1-step-heading').forEach((block) => {
    if (block.tagName.toLowerCase() !== 'div') return;
    const paragraph = document.createElement('p');
    paragraph.className = block.className;
    paragraph.innerHTML = block.innerHTML;
    block.replaceWith(paragraph);
  });

  const signoffSection = isTemplateOne ? clone.querySelector('.doc-signoff-section') : null;
  if (signoffSection) {
    const boxes = Array.from(signoffSection.querySelectorAll('.signoff-box'));
    const table = document.createElement('table');
    table.className = 'template-1-signoff-table';
    const body = document.createElement('tbody');
    const row = document.createElement('tr');
    boxes.forEach((box) => {
      const cell = document.createElement('td');
      cell.className = 'signoff-box';
      const title = box.querySelector('.signoff-title');
      if (title) {
        const heading = document.createElement('h4');
        heading.className = 'signoff-title';
        heading.textContent = title.textContent.trim();
        cell.appendChild(heading);
      }
      const lineCount = box.querySelectorAll('.blank-lines .line').length || 2;
      for (let index = 0; index < lineCount; index += 1) {
        const blankLine = document.createElement('p');
        blankLine.className = 'signoff-blank-line';
        blankLine.appendChild(document.createElement('br'));
        cell.appendChild(blankLine);
      }
      const signatureItems = Array.from(box.querySelectorAll('.signature-row .sig-item'))
        .map((item) => item.textContent.trim())
        .filter(Boolean);
      if (signatureItems.length) {
        const signature = document.createElement('p');
        signature.className = 'signature-row';
        signature.textContent = signatureItems.join('   ');
        cell.appendChild(signature);
      }
      row.appendChild(cell);
    });
    body.appendChild(row);
    table.appendChild(body);
    signoffSection.replaceWith(table);
  }

  if (isTemplateOne) clone.querySelectorAll('footer.doc-footer').forEach((footer) => {
    const paragraph = document.createElement('p');
    paragraph.className = 'doc-footer';
    paragraph.textContent = footer.textContent.trim();
    footer.replaceWith(paragraph);
  });

  const sourceTables = Array.from(sheet.querySelectorAll('table'));
  const clonedTables = Array.from(clone.querySelectorAll('table'));

  sourceTables.forEach((sourceTable, tableIndex) => {
    const sourceColumns = Array.from(sourceTable.querySelector('colgroup')?.children || []);
    const clonedTable = clonedTables[tableIndex];
    if (!clonedTable || !sourceColumns.length) return;

    const tableWidth = sourceTable.getBoundingClientRect().width;
    const columnWidths = sourceColumns.map((column) => {
      const computedWidth = Number.parseFloat(window.getComputedStyle(column).width);
      const percentageWidth = Number.parseFloat(column.style.width);
      const width = computedWidth || (percentageWidth ? tableWidth * percentageWidth / 100 : 0);
      return Math.round(width);
    });

    Array.from(clonedTable.rows).forEach((row) => {
      let columnIndex = 0;
      Array.from(row.cells).forEach((cell) => {
        const span = Math.max(1, cell.colSpan || 1);
        const widths = columnWidths.slice(columnIndex, columnIndex + span);
        if (widths.length === span && widths.every((width) => width > 0)) {
          cell.setAttribute('data-colwidth', widths.join(','));
        }
        columnIndex += span;
      });
    });

    clonedTable.querySelector('colgroup')?.remove();
  });

  clone.querySelectorAll('.no-print, [data-editor-chrome], script, style').forEach((node) => node.remove());
  return clone.innerHTML || '<p></p>';
}

// Render audit: the sheet was walked for values that can arrive as objects or
// numbers from the model, or from an older payload. Payload lists are coerced
// through `toTextList` for text output, `toList` preserves structured entries for
// their shape-aware consumers, dates go through `formatSheetDate`, and paragraph
// joins use explicit separators — so the sheet can no longer print
// `[object Object]` or `Invalid Date` on a teacher's document.

const TEACHING_WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

function SupportNotesActions({ planId, planData = {} }) {
  const [openType, setOpenType] = useState(null);
  const [lessonNumber, setLessonNumber] = useState(1);
  const [context, setContext] = useState('');
  const [indicators, setIndicators] = useState('');
  const [notes, setNotes] = useState([]);
  const [loadingType, setLoadingType] = useState(null);
  const [error, setError] = useState('');
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [suggestError, setSuggestError] = useState('');
  const [suggestNotice, setSuggestNotice] = useState('');
  const learnerNotesMenuRef = React.useRef(null);
  const existingIndicatorLines = indicators.split('\n').map((line) => line.trim()).filter(Boolean);
  const indicatorLimitReached = existingIndicatorLines.length >= 5;

  React.useEffect(() => {
    const menu = learnerNotesMenuRef.current;
    if (!menu) return undefined;
    const closeOnOutsidePointer = event => {
      if (!menu.contains(event.target)) menu.open = false;
    };
    const closeOnEscape = event => {
      if (event.key !== 'Escape' || !menu.open) return;
      event.preventDefault();
      menu.open = false;
      menu.querySelector('summary')?.focus();
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  const meta = planData?.curriculum_metadata || planData?.plan_data?.curriculum_metadata || {};
  const overview = planData?.lesson_overview || planData?.plan_data?.lesson_overview || {};
  const indicator = planData?.indicator || meta?.indicator || {};
  const indicatorCode = meta.indicator_code || indicator.code || planData?.indicator_code || '';
  const indicatorDesc = meta.indicator_description || indicator.description || '';
  const subject = meta.subject || planData?.subject || 'Science';
  const level = meta.level || planData?.level || 'Basic 5';
  const contentStandard = meta.content_standard_code
    ? `${meta.content_standard_code}${meta.content_standard_description ? ': ' + meta.content_standard_description : ''}`
    : (meta.content_standard_description || '');
  const lessonList = planData?.exemplar_lessons || planData?.teaching_days || planData?.plan_data?.exemplar_lessons || planData?.plan_data?.teaching_days || [];
  const lessonCount = Math.max(1, Array.isArray(lessonList) ? lessonList.length : 1);
  const activeLessonKey = `lesson-${lessonNumber}`;
  const selectedLesson = Array.isArray(lessonList) ? lessonList[lessonNumber - 1] : null;

  React.useEffect(() => {
    if (!openType || indicators.trim()) return;

    const lessonIndicators = [
      ...toTextList(overview?.performance_indicators),
      ...toTextList(planData?.lesson_performance_indicators),
      ...(Array.isArray(planData?.teaching_days) ? planData.teaching_days : [])
        .flatMap(day => toTextList(day?.performance_indicators)),
      ...(Array.isArray(planData?.plan_data?.teaching_days) ? planData.plan_data.teaching_days : [])
        .flatMap(day => toTextList(day?.performance_indicators)),
    ];
    const uniqueIndicators = [...new Set(lessonIndicators.map(value => value.trim()).filter(Boolean))];
    if (uniqueIndicators.length) setIndicators(uniqueIndicators.join('\n'));
  }, [
    openType,
    indicators,
    overview?.performance_indicators,
    planData?.lesson_performance_indicators,
    planData?.teaching_days,
    planData?.plan_data?.teaching_days,
    planData,
  ]);

  React.useEffect(() => {
    if (!planId || String(planId).startsWith('local_')) {
      if (planId && typeof window !== 'undefined') {
        try {
          const saved = window.localStorage.getItem(`genesis_guest_support_notes:${planId}`);
          const parsed = saved ? JSON.parse(saved) : [];
          setNotes(Array.isArray(parsed) ? parsed : []);
        } catch {
          setNotes([]);
        }
      } else {
        setNotes([]);
      }
      return;
    }
    fetchLessonSupportNotes(planId)
      .then(data => setNotes(data?.notes || []))
      .catch(() => {});
  }, [planId]);

  const handleAiSuggestIndicators = async () => {
    if (isSuggesting || !indicatorCode) return;
    setIsSuggesting(true);
    setSuggestError('');
    setSuggestNotice('');
    try {
      const isLocalPublic = String(planId).startsWith('local_');
      const fn = isLocalPublic ? suggestPerformanceIndicatorsPublic : suggestPerformanceIndicators;
      const existingLines = existingIndicatorLines;
      const res = await fn({
        indicator_code: indicatorCode,
        subject,
        language_variant: planData?.curriculum_metadata?.language_variant || '',
        level,
        doc_type: openType === 'learner' ? 'learner_notes' : 'lesson_plan',
        existing_performance_indicators: existingLines,
        max_additional_performance_indicators: Math.max(0, 5 - existingLines.length),
      });
      const suggested = Array.isArray(res?.performance_indicators) ? res.performance_indicators : [];
      if (!suggested.length) {
        if (existingLines.length) {
          setSuggestNotice(res?.message || 'Your existing outcomes already cover the distinct learning targets supported by this curriculum indicator.');
          return;
        }
        throw new Error('No indicator suggestions returned. You can enter your own below.');
      }
      const { indicators: nextIndicators, removed } = deduplicatePerformanceIndicators(suggested, existingLines);
      const backendRemoved = Array.isArray(res?.duplicate_indicators_removed)
        ? res.duplicate_indicators_removed.length
        : 0;
      setIndicators(nextIndicators.join('\n'));
      const removedCount = removed.length + backendRemoved;
      setSuggestNotice(removedCount
        ? `Skipped ${removedCount} repeated or overlapping suggestion${removedCount === 1 ? '' : 's'} based on your existing outcomes.`
        : 'Suggestions avoid the outcomes already listed. Review that each one has distinct learner evidence.');
    } catch (err) {
      console.error('Failed to suggest performance indicators:', err);
      setSuggestError(err?.data?.error || err?.message || 'Could not draft indicators. Please retry or enter manually.');
    } finally {
      setIsSuggesting(false);
    }
  };

  const generate = async () => {
    setLoadingType(openType);
    setError('');
    try {
      const payload = {
        note_type: openType,
        lesson_key: activeLessonKey,
        teacher_context: {
          emphasis: context,
          performance_indicators: indicators.split('\n').map(value => value.trim()).filter(Boolean),
        },
      };
      const isGuestPlan = String(planId).startsWith('local_');
      const data = isGuestPlan
        ? await generatePublicLessonSupportNotes({
            ...payload,
            lesson: selectedLesson || planData,
            curriculum: {
              subject,
              level,
              indicator_code: indicatorCode,
              indicator_description: indicatorDesc,
              content_standard: contentStandard,
            },
          })
        : await generateLessonSupportNotes(planId, payload);
      setNotes(current => {
        const next = [...current.filter(item => !(item.note_type === openType && item.lesson_key === activeLessonKey)), data];
        if (isGuestPlan && typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(`genesis_guest_support_notes:${planId}`, JSON.stringify(next));
          } catch (storageError) {
            console.warn('Guest notes were generated but could not be saved in this browser.', storageError);
          }
        }
        return next;
      });
      setOpenType(null);
    } catch (err) {
      setError(err?.data?.error || err?.message || 'Could not generate notes.');
    } finally {
      setLoadingType(null);
    }
  };

  if (!planId) return null;

  const hasNotes = type => notes.some(item => item.note_type === type && item.lesson_key === activeLessonKey);

  const previewTarget = typeof document !== 'undefined' ? document.getElementById('support-notes-previews') : null;

  const previewElements = ['teacher', 'learner'].map(type => {
    const note = notes.find(item => item.note_type === type && item.lesson_key === activeLessonKey);
    if (!note) return null;
    const study = note.content?.study_notes || {};
    const title = type === 'teacher'
      ? (note.content?.topic || 'Teacher Notes')
      : (study.topic || note.content?.topic || 'Learner Notes');
    const Icon = type === 'teacher' ? BookOpen : GraduationCap;
    return (
      <section key={type} className="support-notes-preview" aria-label={`${type} notes`}>
        <div className="support-notes-preview-heading">
          <div className="support-notes-preview-title-wrap">
            <div className={`support-notes-preview-icon-badge icon--${type}`}>
              <Icon size={18} />
            </div>
            <div>
              <h3>{title}</h3>
              <span className="support-notes-preview-subline">
                {type === 'teacher' ? 'Ghana GES Standard Pedagogical Reference' : 'NaCCA 2019 Aligned Study Material'}
              </span>
            </div>
          </div>
          {note.is_stale && (
            <span className="support-notes-stale">
              <AlertCircle size={14} />
              <span>Needs review after lesson changes</span>
            </span>
          )}
        </div>
        <div className="support-notes-preview-content">
          {type === 'teacher' ? (
            <TeacherSupportNoteContent content={note.content} />
          ) : (
            <LearnerSupportNoteContent content={study} />
          )}
        </div>
      </section>
    );
  }).filter(Boolean);

  return (
    <>
      <div className="support-notes-actions no-print">
        <label className="support-notes-lesson-picker">
          Prepare lesson
          <select value={lessonNumber} onChange={event => setLessonNumber(Number(event.target.value))} aria-label="Select lesson to prepare">
            {Array.from({ length: lessonCount }, (_, index) => <option key={index + 1} value={index + 1}>Lesson {index + 1}</option>)}
          </select>
        </label>
        <button
          type="button"
          className={`support-note-button support-note-button--primary${hasNotes('teacher') ? ' is-generated' : ''}`}
          onClick={() => { setOpenType('teacher'); setError(''); setSuggestError(''); }}
        >
          <BookOpen size={15} />
          {hasNotes('teacher') ? 'Preparation Guide ✓' : 'Prepare to teach'}
        </button>
        <details ref={learnerNotesMenuRef} className="support-notes-more-menu">
          <summary
            className="support-notes-more-trigger"
            aria-label="More lesson materials"
            title="More lesson materials"
          >
            <MoreHorizontal size={18} />
            <span>More</span>
          </summary>
          <div className="support-notes-more-options" role="group" aria-label="More lesson materials">
            <button
              type="button"
              className="support-note-menu-item"
              onClick={() => {
                learnerNotesMenuRef.current.open = false;
                setOpenType('learner');
                setError('');
                setSuggestError('');
              }}
            >
              <GraduationCap size={16} />
              {hasNotes('learner') ? 'Learner Notes ✓' : 'Generate Learner Notes'}
            </button>
          </div>
        </details>
      </div>

      {openType && typeof document !== 'undefined' && createPortal(
        <div className="support-notes-overlay" onClick={() => !loadingType && setOpenType(null)}>
          <div className="support-notes-dialog" onClick={e => e.stopPropagation()}>

            <div className="support-notes-header">
              <h3>{openType === 'teacher' ? `Prepare to teach · Lesson ${lessonNumber}` : 'Generate Learner Notes'}</h3>
              <button
                type="button"
                className="support-notes-close"
                onClick={() => setOpenType(null)}
                disabled={loadingType !== null}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="support-notes-body">
              {error && (
                <NetlifyErrorBar
                  inline
                  error={error}
                  primaryAction={String(planId).startsWith('local_')
                    ? { label: 'Sign in', onClick: () => window.location.assign('/login') }
                    : { label: 'Retry notes', onClick: generate }}
                />
              )}

              {(indicatorCode || contentStandard) && (
                <div className="support-notes-meta">
                  {indicatorCode && <span className="support-notes-meta-code">{indicatorCode}</span>}
                  {indicatorDesc && <span className="support-notes-meta-ind">{indicatorDesc}</span>}
                  {contentStandard && <span className="support-notes-meta-std">{contentStandard}</span>}
                </div>
              )}

              <div className="support-notes-field">
                <div className="support-notes-field-top">
                  <label htmlFor="support-indicators">
                    Performance indicators <small>Optional · one per line</small>
                  </label>
                  {indicatorCode && (
                    <button
                      type="button"
                      className="support-notes-suggest"
                      onClick={handleAiSuggestIndicators}
                      disabled={isSuggesting || loadingType !== null || indicatorLimitReached}
                      title={indicatorLimitReached
                        ? 'Remove some performance indicators before asking AI to draft more.'
                        : undefined}
                    >
                      {isSuggesting
                        ? <><Loader2 size={13} className="animate-spin" /> Drafting...</>
                        : <><Sparkles size={13} /> AI Suggest</>}
                    </button>
                  )}
                </div>
                <textarea
                  id="support-indicators"
                  rows={3}
                  placeholder={"e.g. Learners can identify functions of plant roots\nLearners can classify specimens by habitat"}
                  value={indicators}
                  onChange={e => {
                    const nextValue = e.target.value;
                    const nextCount = nextValue.split('\n').map((line) => line.trim()).filter(Boolean).length;
                    if (nextCount > 5) {
                      setSuggestNotice('This indicator can have at most 5 performance indicators. Remove some before adding more.');
                      return;
                    }
                    setIndicators(nextValue);
                    setSuggestNotice('');
                  }}
                />
                {suggestError && (
                  <NetlifyErrorBar
                    inline
                    error={suggestError}
                    primaryAction={{ label: 'Retry indicator suggestions', onClick: handleAiSuggestIndicators }}
                  />
                )}
                {indicatorLimitReached && (
                  <p className="support-notes-suggest-notice" role="status">
                    This indicator already has 5 outcomes. Remove some from the list before asking AI to draft more.
                  </p>
                )}
                {suggestNotice && <p className="support-notes-suggest-notice" role="status">{suggestNotice}</p>}
              </div>

              <div className="support-notes-field">
                <label htmlFor="support-context">
                  Emphasis or classroom context <small>Optional</small>
                </label>
                <textarea
                  id="support-context"
                  rows={2}
                  placeholder="e.g. Focus on local Ghanaian examples, practical demonstrations"
                  value={context}
                  onChange={e => setContext(e.target.value)}
                />
              </div>
            </div>

            <div className="support-notes-footer">
              <button
                type="button"
                className="support-notes-btn-cancel"
                onClick={() => setOpenType(null)}
                disabled={loadingType !== null}
              >
                Cancel
              </button>
              <button
                type="button"
                className="support-notes-btn-go"
                onClick={generate}
                disabled={loadingType !== null}
              >
                {loadingType === openType
                  ? <><Loader2 size={15} className="animate-spin" /> Generating...</>
                  : <><Sparkles size={15} /> Generate Notes</>}
              </button>
            </div>

          </div>
        </div>,
        document.body
      )}

      {previewElements.length > 0 && (
        previewTarget
          ? createPortal(previewElements, previewTarget)
          : previewElements
      )}
    </>
  );
}

function TeacherSupportNoteContent({ content }) {
  const sections = [
    ['Concept overview', content.concept_overview],
    ['Relationships and processes', content.relationships_and_processes],
    ['Common misconceptions', content.common_misconceptions],
    ['Anticipated questions', content.anticipated_questions],
    ['Teaching cautions', content.teaching_cautions],
    ['Ghanaian examples', content.ghanaian_examples],
    ['Extension questions', content.extension_questions],
  ];
  return (
    <div>
      {Array.isArray(content.key_definitions) && content.key_definitions.length > 0 && (
        <><h4>Key definitions</h4><ul>{content.key_definitions.map((item, index) => (
          <li key={index}><strong>{item.term}</strong> — {item.meaning}</li>
        ))}</ul></>
      )}
      {sections.map(([heading, items]) => {
        if (!items) return null;
        const values = Array.isArray(items) ? items : [items];
        if (!values.length) return null;
        return (
          <div key={heading}>
            <h4>{heading}</h4>
            <ul>{values.map((item, index) => (
              <li key={index}>{typeof item === 'string' ? item : JSON.stringify(item)}</li>
            ))}</ul>
          </div>
        );
      })}
    </div>
  );
}

function LearnerSupportNoteContent({ content }) {
  const sections = Array.isArray(content.sections) ? content.sections : [];
  const words = Array.isArray(content.key_words) ? content.key_words : [];
  const questions = Array.isArray(content.review_questions) ? content.review_questions : [];
  return (
    <div>
      {content.introduction && <p>{content.introduction}</p>}
      {sections.map((section, index) => (
        <div key={`${section.heading}-${index}`}>
          <h4>{section.heading}</h4>
          <ul>{(Array.isArray(section.points) ? section.points : []).map((point, pointIndex) => (
            <li key={pointIndex}>{point}</li>
          ))}</ul>
        </div>
      ))}
      {words.length > 0 && <><h4>Key words</h4><ul>{words.map((word, index) => (
        <li key={index}><strong>{word.term}</strong> — {word.meaning}</li>
      ))}</ul></>}
      {content.summary && <><h4>Summary</h4><p>{content.summary}</p></>}
      {questions.length > 0 && <><h4>Review questions</h4><ol>{questions.map((question, index) => (
        <li key={index}>{question}</li>
      ))}</ol></>}
    </div>
  );
}

const planExportFilename = (planData, editor, documentType, extension) => {
  const fallbackDate = planData?.lesson_overview?.date || planData?.created_on || '';
  const date = richHtmlToPlainText(editor.value('lesson_overview.date', fallbackDate));
  return buildPlanFilename({ planData, documentType, date, extension });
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
  'The AI could not complete this document. This is a blank template for you to fill in.';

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

export default function LessonPlanView({
  planData,
  planId,
  onBack,
  onSaved,
  onRegenerateRemaining,
  isRegenerating,
  regeneratingIndex,
  actionDockContent,
  actionPortalTarget,
  backLabel,
  onOpenRoadmap,
  onOpenCopilot,
  rateLimitBlocked = false,
  isGeneratingNotes = false,
  pendingNotesMeta = null,
  notesStreamKey = null,
  autoRetryState = null,
  onCancelGeneration = null,
  onStopGeneration = null,
  onContinueGeneration = null,
  liveStreamBlocks = null,
  liveStreamStatus = 'idle',
  liveThinkingLabel = '',
  streamedLive = false,
  onRetryGeneration = null,
  onPlanUpdated = null,
}) {
  const [copied, setCopied] = useState(false);
  const [copiedForWord, setCopiedForWord] = useState(false);
  const [showSmartboard, setShowSmartboard] = useState(false);
  const [isPublishedToPortal, setIsPublishedToPortal] = useState(planData?.is_published || false);
  const [templateId, setTemplateId] = useState(getStoredTemplateId);
  const [docEditorSeedHtml, setDocEditorSeedHtml] = useState('');
  const [notesUiMode, setNotesUiMode] = useState('chatgpt');
  const [searchParams] = useSearchParams();
  const {
    isFromOrientation,
    orientationStep,
  } = readOrientationFromSearchParams(
    searchParams,
    planData?.doc_type === 'learner_notes' ? 'study_note' : 'lesson_plan',
  );
  const editor = usePlanEditor({ planData, planId, onSaved });
  const savedCustomHtml = typeof planData?.edits?.custom_document_html === 'string'
    ? planData.edits.custom_document_html
    : '';
  const activeTemplate = getTemplateById(templateId);

  const handleTemplateChange = (nextId) => {
    setTemplateId(nextId);
    setStoredTemplateId(nextId);
  };

  const handleBeginDocumentEdit = () => {
    setDocEditorSeedHtml(savedCustomHtml || capturePrintableSheetHtml());
    editor.begin();
  };

  // Learner Notes are a different artifact from the GES lesson plan: they are
  // learner-facing study notes with no teaching steps. Keep this branch above
  // `if (!planData)` so the ChatGPT interface stays continuously mounted across
  // `isGeneratingNotes: true -> false` when the generated notes arrive.
  const isNotesPausedOrInterrupted = (
    liveStreamStatus === 'stopped'
    || liveStreamStatus === 'stopped_empty'
    || liveStreamStatus === 'interrupted'
  );
  if (isGeneratingNotes || isNotesPausedOrInterrupted || planData?.doc_type === 'learner_notes') {
    const renderNotesPrintSheet = (activePlan) => (
      <LearnerNotesDocument
        embeddedInReader
        planData={activePlan || planData}
        planId={planId}
        onBack={onBack}
        onSaved={onSaved}
        rateLimitBlocked={rateLimitBlocked}
        actionDockContent={actionDockContent}
        actionPortalTarget={actionPortalTarget}
        backLabel={backLabel}
        onOpenRoadmap={onOpenRoadmap}
        onOpenCopilot={onOpenCopilot}
      />
    );

    if (isGeneratingNotes || isNotesPausedOrInterrupted || notesUiMode === 'chatgpt') {
      return (
        <NotesChatReader
          planData={planData}
          planId={planId}
          onPlanUpdated={onPlanUpdated}
          onBack={onBack}
          backLabel={backLabel}
          actionDockContent={actionDockContent}
          actionPortalTarget={actionPortalTarget}
          renderPrintSheet={renderNotesPrintSheet}
          onSwitchToClassic={() => setNotesUiMode('classic')}
          isGenerating={isGeneratingNotes}
          pendingMeta={pendingNotesMeta}
          generationSessionKey={notesStreamKey}
          autoRetryState={autoRetryState}
          onCancelGeneration={onCancelGeneration}
          onStopGeneration={onStopGeneration}
          onContinueGeneration={onContinueGeneration}
          liveStreamBlocks={liveStreamBlocks}
          liveStreamStatus={liveStreamStatus}
          liveThinkingLabel={liveThinkingLabel}
          streamedLive={streamedLive}
          onRetryGeneration={onRetryGeneration}
        />
      );
    }

    return (
      <>
        {isFromOrientation && (
          <OrientationNextTaskBar
            stepId={orientationStep || 'study_note'}
            artifactRef={planId ? String(planId) : ''}
            isGenerating={false}
            isReady
          />
        )}
        <div className="gptn-classic-switch-bar no-print">
          <button
            type="button"
            className="gptn-classic-switch-btn"
            onClick={() => setNotesUiMode('chatgpt')}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>Switch to ChatGPT View</span>
          </button>
        </div>
        <NotesStudyReader
          planData={planData}
          planId={planId}
          onPlanUpdated={onPlanUpdated}
          onBack={onBack}
          backLabel={backLabel}
          onOpenRoadmap={onOpenRoadmap}
          onOpenCopilot={onOpenCopilot}
          actionDockContent={actionDockContent}
          actionPortalTarget={actionPortalTarget}
          renderPrintSheet={renderNotesPrintSheet}
        />
      </>
    );
  }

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
        actionPortalTarget={actionPortalTarget}
        backLabel={backLabel}
        onOpenRoadmap={onOpenRoadmap}
        onOpenCopilot={onOpenCopilot}
        teachingDaysMode
        weeklyPlanMode={planData.weekly_plan === true}
        templateId={templateId}
        onTemplateChange={handleTemplateChange}
      />
    );
  }

  // Coverage mode: the teacher asked for every NaCCA exemplar as its own lesson,
  // so the document is a stack of lesson sheets rather than a single one. It gets
  // its own renderer because the top-level `phases` block is a WEEK OVERVIEW here,
  // not a lesson — printing it as "PHASE 1/2/3" would misreport what it is.
  if (
    planData.artifact_type === 'coverage_plan' ||
    (Array.isArray(planData.exemplar_lessons) && planData.exemplar_lessons.length > 1)
  ) {
    return (
      <ExemplarCoverageDocument
        planData={planData}
        planId={planId}
        onBack={onBack}
        onSaved={onSaved}
        onRegenerateRemaining={onRegenerateRemaining}
        rateLimitBlocked={rateLimitBlocked}
        isRegenerating={isRegenerating}
        regeneratingIndex={regeneratingIndex}
        actionDockContent={actionDockContent}
        actionPortalTarget={actionPortalTarget}
        backLabel={backLabel}
        onOpenRoadmap={onOpenRoadmap}
        onOpenCopilot={onOpenCopilot}
        templateId={templateId}
        onTemplateChange={handleTemplateChange}
      />
    );
  }

  const meta = planData.curriculum_metadata || {};
  const overview = planData.lesson_overview || {};
  const isBlankTemplate = planData._ai_generated === false;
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
    (isBlankTemplate && planData.doc_type === 'learner_notes') ||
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

  const handleDownloadPdf = async () => {
    try {
      await downloadSheetAsPdf(planExportFilename(planData, editor, 'lesson-plan', 'pdf'));
    } catch (error) {
      console.error('Failed to download the PDF:', error);
    }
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

  const handleShareWord = (destination) =>
    shareSheetAsWord(
      'GES Weekly Lesson Plan',
      planExportFilename(planData, editor, 'lesson-plan', 'docx'),
      destination,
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
${(() => {
  const direct = toList(overview.core_competencies).length
    ? toList(overview.core_competencies)
    : toList(meta.core_competencies);
  const resolved = direct.length ? direct : resolvePhase2Competencies({}, phases);
  return resolved.length ? resolved.map(c => `- ${c}`).join('\n') : 'Not provided';
})()}

REFERENCES:
${formatApaReferencePlainText(overview.reference_apa || meta.reference_apa, overview.reference || meta.reference || '', meta)}

PERFORMANCE INDICATORS:
${joinList(overview.performance_indicators, '\n')}

TLMs:
${joinList(overview.teaching_learning_materials, ', ')}

PHASE 1: STARTER (${text('phases.phase_1_starter.duration', starter.duration || (isBlankTemplate ? '' : '10 mins'))})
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

PHASE 3: REFLECTION (${text('phases.phase_3_reflection.duration', reflection.duration || (isBlankTemplate ? '' : '10 mins'))})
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
      {isFromOrientation && (
        <OrientationNextTaskBar
          stepId={orientationStep || 'lesson_plan'}
          artifactRef={planId ? String(planId) : ''}
          isGenerating={false}
          isReady
        />
      )}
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
        onDownloadWord={handleDownloadWord}
        onDownloadPdf={handleDownloadPdf}
        onLaunchSmartboard={() => setShowSmartboard(true)}
        isPublished={isPublishedToPortal}
        onTogglePublish={() => setIsPublishedToPortal(prev => !prev)}
        editor={editor}
        backLabel={backLabel}
        onOpenRoadmap={onOpenRoadmap}
        onOpenCopilot={onOpenCopilot}
        templates={LESSON_PLAN_TEMPLATES}
        templateId={templateId}
        onTemplateChange={handleTemplateChange}
      >
        <SupportNotesActions planId={planId} planData={planData} />
      </DocumentToolbar>
      <div id="support-notes-previews" />
      <EditorNotice notice={editor.notice} onDismiss={editor.clearNotice} />
      <EditorActionDock
        editor={editor}
        planId={planId}
        onShare={handleShareWord}
        content={actionDockContent}
        onBeginEdit={handleBeginDocumentEdit}
        portalTarget={actionPortalTarget}
      />

      <div className={`document-viewport${editor.editing ? ' document-viewport--editing' : ''}`} role="region" aria-label="Lesson plan document" tabIndex={0}>
      {editor.editing ? (
        <GoogleDocsPlanEditor
          initialHtml={savedCustomHtml || docEditorSeedHtml}
          onChange={(html) => editor.setValue('custom_document_html', html)}
          onResetToTemplate={() => {
            editor.discard();
            editor.reset();
          }}
          templateId={templateId}
          pageOrientation={activeTemplate.pageOrientation}
        />
      ) : savedCustomHtml ? (
        <div
          className={`ges-document-sheet gdocs-custom-html-view${templateId === 'template_1' ? ' template-1-sheet' : ''}`}
          id="printable-lesson-note"
          data-template-id={templateId}
          data-page-orientation={activeTemplate.pageOrientation}
          dangerouslySetInnerHTML={{ __html: savedCustomHtml }}
        />
      ) : templateId !== 'classic' ? (
        <LessonPlanTemplateRenderer
          templateId={templateId}
          planData={planData}
          editor={editor}
          isBlankTemplate={isBlankTemplate}
        />
      ) : (
      /* Official GES Lesson Note Document (Print-ready A4) */
      <div className="ges-document-sheet" id="printable-lesson-note">
        {/* Document Institutional Header */}
        <div className="doc-header">
          <div className="doc-emblem-text">
            <h1 className="doc-ministry-title">GHANA EDUCATION SERVICE</h1>
            <h2 className="doc-sub-title">STANDARD WEEKLY LESSON PLAN (NaCCA 2019 ALIGNED)</h2>
            <div className="doc-meta-strip">
              {/* Single-indicator plans do not carry term context; never invent one. */}
              <span><strong>ACADEMIC TERM:</strong> {meta.term || overview.term || '________'}</span>
              <span><strong>CURRICULUM:</strong> NaCCA 2019</span>
              <span><strong>SUBJECT:</strong> {meta.subject || 'Science'}</span>
              <span><strong>CLASS:</strong> {meta.level || 'Basic 5'}{meta.class_stream ? ` / ${meta.class_stream}` : ''}</span>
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
                {meta.exemplar_note && <small className="indicator-exemplar-note">{meta.exemplar_note}</small>}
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
                    fallback={
                      toList(overview.core_competencies).length
                        ? toList(overview.core_competencies)
                        : toList(meta.core_competencies).length
                          ? toList(meta.core_competencies)
                          : resolvePhase2Competencies({}, phases)
                    }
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
              <th>REFERENCES:</th>
              <td colSpan="3">
                <ApaReferenceText
                  referenceApa={overview.reference_apa || meta.reference_apa}
                  fallbackText={overview.reference || meta.reference || ''}
                  meta={meta}
                />
              </td>
            </tr>
            <tr>
              <th>TLMs:</th>
              <td colSpan="3">
                {joinList(overview.teaching_learning_materials, '; ') || (isBlankTemplate ? '' : 'Standard classroom science materials and exercise books.')}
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

        <div className="plan-table-scroll" role="region" aria-label="Teaching and learning activities table" tabIndex={0}>
          <p className="plan-table-scroll-hint">Swipe horizontally to view all columns.</p>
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
                <EditableDuration
                  editor={editor}
                  path="phases.phase_1_starter.duration"
                  label="Phase 1 duration"
                  fallback={starter.duration || (isBlankTemplate ? '' : '10 Mins')}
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
            {mainActivities.length > 0 && <tr className="phase-main-group-heading"><th colSpan="3">PHASE 2: MAIN PHASE</th></tr>}
            {mainActivities.map((step, idx) => (
              <tr key={idx} className="phase-row phase-main">
                <td>
                  <div className="phase-title">{step.step || `STEP ${idx + 1}`}</div>
                  {/* The step's own minutes, printed rather than carried silently
                      in the payload: they are what the pacing guard checks, and
                      what a teacher has to adjust when a lesson runs long. */}
                  <EditableDuration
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
                <EditableDuration
                  editor={editor}
                  path="phases.phase_3_reflection.duration"
                  label="Phase 3 duration"
                  fallback={reflection.duration || (isBlankTemplate ? '' : '10 Mins')}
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
        </div>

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
      )}
      </div>
      {isFromOrientation && (
        <OrientationNextTaskBar
          stepId={orientationStep || 'lesson_plan'}
          artifactRef={planId ? String(planId) : ''}
          isGenerating={false}
          isReady
        />
      )}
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
function CoverageLessonSheet({ lesson, index, total, editor, text, isPending, canRegenerate, isBusy, isRegeneratingDay, onRegenerateDay, lessonCollection = 'exemplar_lessons', dayMode = false, weeklyPlanMode = false, weeklyPacing = null, indicatorMetadata = [], meta = {}, overview = {}, rateLimitBlocked = false, isBlankTemplate = false }) {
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
  const lessonCompetencies = (() => {
    const direct = toTextList(lesson.core_competencies);
    if (direct.length) return direct;
    const fromPhase2 = resolvePhase2Competencies(lesson, phases);
    if (fromPhase2.length) return fromPhase2;
    const fromOverview = toTextList(overview?.core_competencies);
    if (fromOverview.length) return fromOverview;
    return toTextList(meta?.core_competencies);
  })();

  return (
    <div className="coverage-lesson-sheet">
      <div className="doc-section-heading coverage-lesson-heading">
        {isPending && (
          <span className="coverage-regenerate-slot no-print">
            <button
              type="button"
              className="btn-regenerate-day btn-regenerate-day--on-dark"
              disabled={isBusy || rateLimitBlocked || !canRegenerate}
              onClick={() => onRegenerateDay && onRegenerateDay(lesson.exemplar_index || index + 1)}
              title={
                canRegenerate
                  ? `Ask the AI to retry only this ${dayMode ? 'day' : 'lesson'} and merge it into this document`
                  : `This document must be saved before this ${dayMode ? 'day' : 'lesson'} can be retried`
              }
            >
              {isRegeneratingDay ? (
                <>
                  <Loader2 size={13} className="spin-icon" /> Retrying…
                </>
              ) : (
                <>
                  <Zap size={13} /> {dayMode ? 'Retry this day' : 'Retry this lesson'}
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
                <>
                  <p className="phase-duration">
                    {weeklyPacing?.valid
                      ? weeklyPacing.planned
                      : '—'}
                  </p>
                  {editor.editing && (
                    <small className="duration-edit-hint">Adjust the phase times below; this total updates automatically.</small>
                  )}
                </>
              ) : (
                <EditableDuration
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
          <tr>
            <th>CORE COMPETENCIES:</th>
            <td colSpan="3">
              <div className="print-pills">
                <EditableList
                  editor={editor}
                  path={`${lessonPath}.core_competencies`}
                  fallback={lessonCompetencies}
                  label={`Lesson ${index + 1} core competency`}
                  ordered={false}
                  listClass="print-pills"
                  paragraphClass="activity-text"
                  emptyLabel="Not provided"
                  itemClassName="doc-pill competency"
                />
              </div>
            </td>
          </tr>
          {weeklyPlanMode && Array.isArray(lesson.indicator_coverage) && lesson.indicator_coverage.length > 0 && (
            <tr>
              <th>INDICATOR COVERAGE:</th>
              <td colSpan="3">
                <ul className="clean-list">
                  {lesson.indicator_coverage.map((item, coverageIndex) => (
                    <li key={`${item.indicator_code}-${coverageIndex}`}>
                      <strong>{item.indicator_code}:</strong> {item.performance_indicator}
                      {' '}Teaching: Main activity {item.teaching_activity_index}.
                      {' '}Assessment: {item.assessment_evidence}
                      {item.source_evidence?.length > 0 && (
                        <> {' '}Source: {item.source_evidence.map((source) => `${source.source_file} (${source.planned_use})`).join('; ')}. {item.source_application}</>
                      )}
                      {!item.source_evidence?.length && item.source_note && <> {' '}Source review: {item.source_note}</>}
                    </li>
                  ))}
                </ul>
              </td>
            </tr>
          )}
          <tr>
            <th>REFERENCES:</th>
            <td colSpan="3">
              <ApaReferenceText
                referenceApa={lesson.reference_apa || meta.reference_apa}
                fallbackText={lesson.reference || meta.reference || ''}
                meta={meta}
              />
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

      <div className="plan-table-scroll" role="region" aria-label="Teaching and learning activities table" tabIndex={0}>
        <p className="plan-table-scroll-hint">Swipe horizontally to view all columns.</p>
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
              <EditableDuration
                editor={editor}
                path={`${basePath}.phase_1_starter.duration`}
                label={`Lesson ${index + 1} Phase 1 duration`}
                fallback={starter.duration || (isBlankTemplate ? '' : '10 Mins')}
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

          {mainActivities.length > 0 && <tr className="phase-main-group-heading"><th colSpan="3">PHASE 2: MAIN PHASE</th></tr>}
          {mainActivities.map((step, stepIdx) => (
            <tr key={stepIdx} className="phase-row phase-main">
              <td>
                <div className="phase-title">{step.step || `STEP ${stepIdx + 1}`}</div>
                <EditableDuration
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
              <EditableDuration
                editor={editor}
                path={`${basePath}.phase_3_reflection.duration`}
                label={`Lesson ${index + 1} Phase 3 duration`}
                fallback={reflection.duration || (isBlankTemplate ? '' : '10 Mins')}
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
      </div>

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
function LearnerNotesDocument({ planData, planId, onBack, onSaved, actionDockContent, actionPortalTarget, backLabel, onOpenRoadmap, onOpenCopilot, embeddedInReader = false }) {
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

  const handleShareWord = (destination) =>
    shareSheetAsWord(
      'NaCCA Learner Study Notes',
      planExportFilename(planData, editor, 'learner-notes', 'docx'),
      destination,
    );

  const handleDownloadPdf = async () => {
    try {
      await downloadSheetAsPdf(planExportFilename(planData, editor, 'learner-notes', 'pdf'));
    } catch (error) {
      console.error('Failed to download the PDF:', error);
    }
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

ACTIVITY:
${text('study_notes.activity', notes.activity || '')}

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
        onBack={embeddedInReader ? null : handleBack}
        planId={planId}
        onDownloadWord={handleDownloadWord}
        onDownloadPdf={handleDownloadPdf}
        onLaunchSmartboard={() => setShowSmartboard(true)}
        isPublished={isPublishedToPortal}
        onTogglePublish={() => setIsPublishedToPortal(prev => !prev)}
        backLabel={backLabel || 'New Plan'}
        editor={editor}
        onOpenRoadmap={onOpenRoadmap}
        onOpenCopilot={onOpenCopilot}
      >
        {!embeddedInReader && <SupportNotesActions planId={planId} planData={planData} />}
      </DocumentToolbar>
      <div id="support-notes-previews" />
      <EditorNotice notice={editor.notice} onDismiss={editor.clearNotice} />
      <EditorActionDock
        editor={editor}
        planId={planId}
        onShare={handleShareWord}
        content={actionDockContent}
        portalTarget={actionPortalTarget}
      />

      {/* Learner Study Notes Document (Print-ready A4) */}
      <div className={`document-viewport${editor.editing ? ' document-viewport--editing' : ''}`} role="region" aria-label="Learner notes document" tabIndex={0}>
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

            {(text('study_notes.activity') || editor.editing) && (
              <div className="learner-note-section">
                <h4 className="learner-note-heading">ACTIVITY</h4>
                <EditableBlock
                  editor={editor}
                  path="study_notes.activity"
                  label="Learner activity"
                  paragraphClass="learner-note-summary"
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
function ExemplarCoverageDocument({ planData, planId, onBack, onSaved, onRegenerateRemaining, isRegenerating, regeneratingIndex, actionDockContent, actionPortalTarget, backLabel = 'New Plan', onOpenRoadmap, onOpenCopilot, teachingDaysMode = false, weeklyPlanMode = false, rateLimitBlocked = false, templateId = 'template_1', onTemplateChange }) {
  const [copied, setCopied] = useState(false);
  const [copiedForWord, setCopiedForWord] = useState(false);
  const [showSmartboard, setShowSmartboard] = useState(false);
  const [weeklyPlanView, setWeeklyPlanView] = useState('review');
  const [isPublishedToPortal, setIsPublishedToPortal] = useState(planData?.is_published || false);
  const [docEditorSeedHtml, setDocEditorSeedHtml] = useState('');
  const [searchParams] = useSearchParams();
  const {
    isFromOrientation,
    orientationStep,
  } = readOrientationFromSearchParams(searchParams, 'lesson_plan');
  const editor = usePlanEditor({ planData, planId, onSaved });
  const savedCustomHtml = typeof planData?.edits?.custom_document_html === 'string'
    ? planData.edits.custom_document_html
    : '';
  const activeTemplate = getTemplateById(templateId);

  const handleBeginDocumentEdit = () => {
    setDocEditorSeedHtml(savedCustomHtml || capturePrintableSheetHtml());
    editor.begin();
  };
  const documentTitle = weeklyPlanMode
    ? 'GES Weekly Lesson Plan'
    : teachingDaysMode ? 'GES Multi-Day Lesson Plan' : 'GES Week-Long Coverage Plan';

  const meta = planData.curriculum_metadata || {};
  const overview = planData.lesson_overview || {};
  const isBlankTemplate = planData._ai_generated === false;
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
  const configuredLessonDuration = getConfiguredLessonDuration(planData, lessons);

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
  const downloadsBlocked = hasPendingDays;
  const downloadBlockedReason = 'Retry every pending lesson successfully before downloading the plan.';
  const downloadBlockedReasonId = 'coverage-download-blocked-reason';
  const canRegenerate = Boolean(planId) && typeof onRegenerateRemaining === 'function';
  const dayExemplarIndex = (lesson, idx) => Number(lesson?.exemplar_index) || idx + 1;
  const regenerateDay = (exemplarIndex) => {
    if (!canRegenerate || isRegenerating || rateLimitBlocked) return;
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

  const handleDownloadPdf = async () => {
    if (downloadsBlocked) return;
    try {
      await downloadSheetAsPdf(planExportFilename(
        planData, editor, weeklyPlanMode ? 'weekly-plan' : teachingDaysMode ? 'teaching-sessions' : 'coverage-plan', 'pdf',
      ));
    } catch (error) {
      console.error('Failed to download the PDF:', error);
    }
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
    if (downloadsBlocked) return;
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

  const handleShareWord = (destination) => {
    if (downloadsBlocked && !['whatsapp', 'x', 'copy'].includes(destination)) {
      return 'download-blocked';
    }
    return shareSheetAsWord(
      documentTitle,
      planExportFilename(
        planData, editor, weeklyPlanMode ? 'weekly-plan' : teachingDaysMode ? 'teaching-sessions' : 'coverage-plan', 'docx',
      ),
      destination,
    );
  };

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
        `Class: ${meta.level || 'Basic 5'}${meta.class_stream ? ` / ${meta.class_stream}` : ''}`,
        ...(weeklyPlanMode ? [`Class size: ${planData.class_size || '—'} learners`, `View: ${weeklyPlanView === 'detailed' ? 'Detailed lessons' : 'Consolidated week'}`] : []),
        `Term: ${meta.term || overview.term || '—'}`,
        `Week: ${overview.week || 1} | ${lessons.length} lesson${lessons.length === 1 ? '' : 's'}`,
        ...(meta.date_range ? [`Date range: ${meta.date_range.start} to ${meta.date_range.end}`] : []),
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
        if (weeklyPlanMode) {
          const phaseContent = [
            `PHASE 1: STARTER (${text(`${base}.phase_1_starter.duration`, starter.duration || '')})`,
            `Teacher Activities: ${text(`${base}.phase_1_starter.teacher_activities`, starter.teacher_activities || '')}`,
            `Learner Activities: ${text(`${base}.phase_1_starter.learner_activities`, starter.learner_activities || '')}`,
            ...steps.flatMap((step, stepIndex) => [
              `PHASE 2: ${step.title || `NEW LEARNING ${stepIndex + 1}`} (${text(`${base}.phase_2_main_activities[${stepIndex}].duration`, step.duration || '')})`,
              `Teacher Activities: ${text(`${base}.phase_2_main_activities[${stepIndex}].teacher_activities`, step.teacher_activities || '')}`,
              `Learner Activities: ${text(`${base}.phase_2_main_activities[${stepIndex}].learner_activities`, step.learner_activities || '')}`,
            ]),
            'CLASS EXERCISES:',
            ...items(`${base}.class_exercises`, toList(phases.class_exercises)).map((exercise, exerciseIndex) => `${exerciseIndex + 1}. ${exercise}`),
            `PHASE 3: REFLECTION (${text(`${base}.phase_3_reflection.duration`, reflection.duration || '')})`,
            `Teacher Activities: ${text(`${base}.phase_3_reflection.summary_plenary`, reflection.summary_plenary || '')}`,
            'Learner Activities / Assessment:',
            'Assessment Questions:',
            ...items(`${base}.phase_3_reflection.formative_assessment_questions`, toList(reflection.formative_assessment_questions)).map((question, questionIndex) => `${questionIndex + 1}. ${question}`),
            'HOMEWORK:',
            ...items(`${base}.phase_3_reflection.homework_or_project`, toList(reflection.homework_or_project)).map((task, taskIndex) => `${taskIndex + 1}. ${task}`),
          ];
          return [
            `LESSON ${idx + 1} OF ${lessons.length} — ${lesson.title || lesson.focus || ''}`,
            `Day: ${text(`${lessonPath}.weekday`, lesson.weekday || '') || 'Not assigned'}`,
            `Indicators: ${(lesson.indicator_codes || []).join(', ')}`,
            `Performance indicators: ${toTextList(lesson.performance_indicators).join(' | ')}`,
            `Resources: ${joinList(lesson.teaching_learning_materials, ', ')}`,
            '',
            ...phaseContent,
          ].join('\n');
        }
        return [
          `${teachingDaysMode ? `${weeklyPlanMode ? 'LESSON' : 'SESSION'} ${lesson.day_number || idx + 1}` : `LESSON ${idx + 1}`} OF ${lessons.length} — ${lesson.title || ''}`,
          ...(teachingDaysMode
            ? [
                `Focus: ${text(`${lessonPath}.focus`, lesson.focus || '')}`,
                `Weekday: ${text(`${lessonPath}.weekday`, lesson.weekday || '') || 'Not assigned'}`,
                ...(weeklyPlanMode ? [
                  `Indicators: ${(lesson.indicator_codes || []).join(', ')}`,
                  `Time: ${lesson.planned_duration_minutes === lesson.available_duration_minutes
                    ? `${lesson.planned_duration_minutes} minutes planned (full lesson time)`
                    : `${lesson.duration} planned / ${lesson.available_duration} available; ${lesson.unallocated_minutes} minutes unallocated`}`,
                ] : []),
              ]
            : [`Official exemplar: ${lesson.exemplar || ''}`]),
          `Duration: ${weeklyPlanMode
            ? (pacing?.valid
              ? pacing.unallocated === 0
                ? `${pacing.planned} mins planned — full lesson time`
                : `${pacing.planned} mins planned of ${pacing.available} available; ${
                    pacing.unallocated > 0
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
      {isFromOrientation && (
        <OrientationNextTaskBar
          stepId={orientationStep || 'lesson_plan'}
          artifactRef={planId ? String(planId) : ''}
          isGenerating={false}
          isReady
        />
      )}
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
        onDownloadWord={handleDownloadWord}
        onDownloadPdf={handleDownloadPdf}
        downloadsBlocked={downloadsBlocked}
        downloadBlockedReason={downloadBlockedReason}
        downloadBlockedReasonId={downloadBlockedReasonId}
        onLaunchSmartboard={() => setShowSmartboard(true)}
        isPublished={isPublishedToPortal}
        onTogglePublish={() => setIsPublishedToPortal((prev) => !prev)}
        backLabel={backLabel}
        editor={editor}
        onOpenRoadmap={onOpenRoadmap}
        onOpenCopilot={onOpenCopilot}
        templates={LESSON_PLAN_TEMPLATES}
        templateId={templateId}
        onTemplateChange={onTemplateChange}
      >
        <SupportNotesActions planId={planId} planData={planData} />
      </DocumentToolbar>
      <div id="support-notes-previews" />
      <EditorNotice notice={editor.notice} onDismiss={editor.clearNotice} />
      <EditorActionDock
        editor={editor}
        planId={planId}
        onShare={handleShareWord}
        downloadsBlocked={downloadsBlocked}
        downloadBlockedReason={downloadBlockedReason}
        downloadBlockedReasonId={downloadBlockedReasonId}
        content={actionDockContent}
        onBeginEdit={handleBeginDocumentEdit}
        portalTarget={actionPortalTarget}
      />
      {downloadsBlocked && (
        <span id={downloadBlockedReasonId} className="coverage-download-reason no-print">
          {downloadBlockedReason}
        </span>
      )}

      {!editor.editing && weeklyPlanMode && (
        <div className="weekly-plan-format-control no-print" role="group" aria-label="Weekly plan format">
          <div>
            <strong>Plan view</strong>
          </div>
          <div className="weekly-plan-format-options">
            <button type="button" className={weeklyPlanView === 'review' ? 'is-active' : ''} aria-pressed={weeklyPlanView === 'review'} onClick={() => setWeeklyPlanView('review')}>
              Review workspace
            </button>
            <button type="button" className={weeklyPlanView === 'detailed' ? 'is-active' : ''} aria-pressed={weeklyPlanView === 'detailed'} onClick={() => setWeeklyPlanView('detailed')}>
              Detailed lessons
            </button>
            <button type="button" className={weeklyPlanView === 'consolidated' ? 'is-active' : ''} aria-pressed={weeklyPlanView === 'consolidated'} onClick={() => setWeeklyPlanView('consolidated')}>
              Consolidated week
            </button>
          </div>
        </div>
      )}

      {!editor.editing && !savedCustomHtml && weeklyPlanMode && weeklyPlanView === 'review' && (
        <WeeklyPlanReview
          title={overview.topic || meta.sub_strand_name || documentTitle}
          metadata={meta}
          overview={overview}
          lessons={lessons}
          pendingSet={pendingSet}
          canRegenerate={canRegenerate}
          isRegenerating={isRegenerating}
          regeneratingIndex={regeneratingIndex}
          rateLimitBlocked={rateLimitBlocked}
          onRegenerateLesson={regenerateDay}
          onBack={handleBack}
          backLabel={backLabel || 'Back to Plans'}
          onSaveDraft={editor.isDirty ? editor.save : undefined}
          isSavingDraft={editor.saving}
          hasUnsavedChanges={editor.isDirty}
          saveStatusLabel={
            editor.saving
              ? 'Saving…'
              : editor.isDirty
                ? 'Unsaved changes'
                : planId
                  ? 'Saved'
                  : ''
          }
          onExport={handleDownloadWord}
          onFinalize={() => setWeeklyPlanView('detailed')}
          exportsBlocked={downloadsBlocked}
        />
      )}

      <div
        className={`document-viewport${editor.editing ? ' document-viewport--editing' : ''}`}
        role="region"
        aria-label="Lesson plan document"
        tabIndex={0}
        hidden={!editor.editing && !savedCustomHtml && weeklyPlanMode && weeklyPlanView === 'review'}
      >
      {editor.editing ? (
        <GoogleDocsPlanEditor
          initialHtml={savedCustomHtml || docEditorSeedHtml}
          onChange={(html) => editor.setValue('custom_document_html', html)}
          onResetToTemplate={() => {
            editor.discard();
            editor.reset();
          }}
          templateId={templateId}
          pageOrientation={activeTemplate.pageOrientation}
        />
      ) : savedCustomHtml ? (
        <div
          className={`ges-document-sheet gdocs-custom-html-view${templateId === 'template_1' ? ' template-1-sheet' : ''}${weeklyPlanMode ? ` weekly-plan-view--${weeklyPlanView}` : ''}`}
          id="printable-lesson-note"
          data-template-id={templateId}
          data-page-orientation={activeTemplate.pageOrientation}
          dangerouslySetInnerHTML={{ __html: savedCustomHtml }}
        />
      ) : templateId !== 'classic' ? (
        <LessonPlanTemplateRenderer
          templateId={templateId}
          planData={planData}
          editor={editor}
          isBlankTemplate={isBlankTemplate}
          weeklyPlanMode={weeklyPlanMode}
          weeklyPlanView={weeklyPlanView}
          coverageRetry={{
            pendingSet,
            canRegenerate,
            isBusy: isRegenerating,
            regeneratingIndex,
            rateLimitBlocked,
            onRegenerateDay: regenerateDay,
          }}
        />
      ) : (
      <div className={`ges-document-sheet${weeklyPlanMode ? ` weekly-plan-view--${weeklyPlanView}` : ''}`} id="printable-lesson-note">
        <div className="doc-header">
          <div className="doc-emblem-text">
            <h1 className="doc-ministry-title">LEARNER PLAN</h1>

            <div className="doc-meta-strip">
              <span><strong>SCHOOL:</strong> {meta.school_name || '________'}</span>
              <span><strong>TEACHER:</strong> {meta.teacher_name || '________'}</span>
              <span><strong>ACADEMIC TERM:</strong> {meta.term || overview.term || '________'}</span>
              <span><strong>CURRICULUM:</strong> NaCCA 2019</span>
              <span><strong>SUBJECT:</strong> {meta.subject || 'Science'}</span>
              <span><strong>CLASS:</strong> {meta.level || 'Basic 5'}{meta.class_stream ? ` / ${meta.class_stream}` : ''}</span>
            </div>
          </div>
        </div>

        {!teachingDaysMode && <CoverageRetryGuidance />}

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
                {`${lessons.length} lesson${lessons.length === 1 ? '' : 's'} • ${configuredLessonDuration} mins per lesson`}
              </td>
            </tr>
            <tr>
              <th>CLASS SIZE:</th>
              <td>{planData.class_size || '—'} Learners</td>
              <th>{meta.date_range ? 'DATE RANGE:' : 'DATE:'}</th>
              <td>
                {meta.date_range
                  ? `${meta.date_range.start} to ${meta.date_range.end}`
                  : <EditableDate
                      editor={editor}
                      path="lesson_overview.date"
                      fallback={overview.date || planData.created_on || ''}
                      label="Plan date"
                    />}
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
            {weeklyPlanMode && Array.isArray(meta.content_standards) && meta.content_standards.length > 0 && (
              <tr>
                <th>CONTENT STANDARDS:</th>
                <td colSpan="3">
                  {meta.content_standards.map((standard) => (
                    <div key={standard.code}><strong>{standard.code}:</strong> {standard.description}</div>
                  ))}
                </td>
              </tr>
            )}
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
            <tr>
              <th>CORE COMPETENCIES:</th>
              <td colSpan="3">
                <div className="print-pills">
                  {(() => {
                    const merged = Array.from(new Set([
                      ...toTextList(overview.core_competencies),
                      ...toTextList(meta.core_competencies),
                      ...lessons.flatMap((l) => [
                        ...toTextList(l.core_competencies),
                        ...resolvePhase2Competencies(l, l.phases),
                      ]),
                    ]));
                    return merged.length
                      ? merged.map((comp, idx) => (
                        <span key={idx} className="doc-pill competency">{comp}</span>
                      ))
                      : <span>Not provided</span>;
                  })()}
                </div>
              </td>
            </tr>
            <tr>
              <th>REFERENCES:</th>
              <td colSpan="3">
                <ApaReferenceText
                  referenceApa={meta.reference_apa || overview.reference_apa}
                  fallbackText={meta.reference || overview.reference || ''}
                  meta={meta}
                />
              </td>
            </tr>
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
        <div className={`plan-table-scroll${weeklyPlanMode ? ' weekly-plan-overview-schedule' : ''}`} role="region" aria-label="Lesson schedule table" tabIndex={0}>
          <p className="plan-table-scroll-hint">Swipe horizontally to view all columns.</p>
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
                    ? `${weeklyPlanMode ? 'Lesson' : 'Session'} ${lesson.day_number || idx + 1}`
                    : lesson.lesson_label || `Lesson ${idx + 1} of ${lessons.length}`}
                </td>
                <td>
                  {teachingDaysMode
                    ? text(`${lessonCollection}[${idx}].focus`, lesson.focus || lesson.title || '')
                    : lesson.title || lesson.exemplar || ''}
                </td>
                <td>{configuredLessonDuration} mins</td>
                {teachingDaysMode && (
                  <td>
                    {text(`${lessonCollection}[${idx}].weekday`, lesson.weekday || '') || 'Not assigned'}
                  </td>
                )}
                {hasPendingDays && (
                  <td className="no-print coverage-ai-cell">
                    {pendingSet.has(dayExemplarIndex(lesson, idx)) ? (
                      <button
                        type="button"
                        className="btn-regenerate-day"
                        disabled={isRegenerating || rateLimitBlocked || !canRegenerate}
                        onClick={() => regenerateDay(dayExemplarIndex(lesson, idx))}
                        title={
                          canRegenerate
                            ? `Ask the AI to retry only this ${teachingDaysMode ? 'day' : 'lesson'} and merge it into this document`
                            : `This document must be saved before this ${teachingDaysMode ? 'day' : 'lesson'} can be retried`
                        }
                      >
                        {regeneratingIndex === dayExemplarIndex(lesson, idx) ? (
                          <>
                            <Loader2 size={13} className="spin-icon" /> Retrying…
                          </>
                        ) : (
                          <>
                            <Zap size={13} /> Retry lesson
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
        </div>
        {teachingDaysMode && (
        <div className="teaching-day-assignments no-print" aria-label="Assign teaching days to weekdays">
          {lessons.map((lesson, idx) => (
            <label key={lesson.day_number || idx} className="teaching-day-assignment-control">
              <span>{weeklyPlanMode ? 'Lesson' : 'Session'} {lesson.day_number || idx + 1}: {text(`${lessonCollection}[${idx}].focus`, lesson.focus || lesson.title || 'Teaching session')}</span>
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

        {/* Failed or incomplete exemplars stay in the document and can be retried
            without regenerating lessons that are already complete. */}
        {Array.isArray(planData.exemplars_pending) && planData.exemplars_pending.length > 0 && (
          <div className="notes-unavailable-notice">
            <strong>Exemplars needing attention:</strong>{' '}
            {planData.exemplars_pending.map((n) => `E${n}`).join(', ')}.
            Retry only these lessons; the generated content for the rest of the plan is preserved.{' '}
            <span role="status">{downloadBlockedReason}</span>
            <div style={{ marginTop: '8px' }}>
              <button
                type="button"
                className="btn-generate no-print"
                disabled={isRegenerating || rateLimitBlocked || !planId}
                onClick={() => onRegenerateRemaining && !rateLimitBlocked && onRegenerateRemaining(planData.exemplars_pending)}
                title={
                  planId
                    ? 'Ask the AI to retry only these incomplete lessons and merge them into this document'
                    : 'Save this document before retrying incomplete lessons'
                }
              >
                {isRegenerating ? (
                  <>
                    <Loader2 size={16} className="spin-icon" /> Retrying…
                  </>
                ) : (
                  <>
                    <Zap size={16} /> Retry pending exemplars with AI
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {!teachingDaysMode && overviewSteps.length > 0 && (
          <div className="plan-table-scroll" role="region" aria-label="Teaching and learning activities table" tabIndex={0}>
            <p className="plan-table-scroll-hint">Swipe horizontally to view all columns.</p>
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
                  <EditableDuration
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

              {overviewSteps.length > 0 && <tr className="phase-main-group-heading"><th colSpan="3">PHASE 2: MAIN PHASE</th></tr>}
              {overviewSteps.map((step, stepIdx) => (
                <tr key={stepIdx} className="phase-row phase-main">
                  <td>
                    <div className="phase-title">{step.step || `STEP ${stepIdx + 1}`}</div>
                    <EditableDuration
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
                  <EditableDuration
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
          </div>
        )}

        {/* One complete lesson per exemplar. Each starts on its own printed page so
            a single lesson can be detached and taken into class. */}
        {weeklyPlanMode ? (
          weeklyPlanView === 'detailed' ? (
            <DetailedWeeklyLearnerPlan
              lessons={lessons}
              lessonCollection={lessonCollection}
              editor={editor}
              metadata={meta}
              overview={overview}
              classSize={planData.class_size}
            />
          ) : (
            <ConsolidatedWeeklyLearnerPlan
              lessons={lessons}
              lessonCollection={lessonCollection}
              editor={editor}
              metadata={meta}
            />
          )
        ) : lessons.map((lesson, idx) => (
          <React.Fragment key={lesson.exemplar_index || lesson.day_number || idx}>
            <CoverageLessonSheet
              lesson={lesson}
              index={idx}
              total={lessons.length}
              editor={editor}
              text={text}
              isPending={!teachingDaysMode && pendingSet.has(dayExemplarIndex(lesson, idx))}
              canRegenerate={canRegenerate}
              rateLimitBlocked={rateLimitBlocked}
              isBusy={isRegenerating}
              isRegeneratingDay={regeneratingIndex === dayExemplarIndex(lesson, idx)}
              onRegenerateDay={regenerateDay}
              lessonCollection={lessonCollection}
              dayMode={teachingDaysMode}
              weeklyPlanMode={weeklyPlanMode}
              weeklyPacing={weeklyPlanMode ? getWeeklyPacing(lesson, idx) : null}
              indicatorMetadata={meta.indicators || []}
              meta={meta}
              overview={overview}
              isBlankTemplate={isBlankTemplate}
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
      )}
      </div>
    </div>
  );
}
