import React from 'react';
import { Loader2, Zap } from 'lucide-react';
import RichText from '../RichText.jsx';
import { formatSheetDate, getConfiguredLessonDuration, normaliseKeyWords, toList, toTextList } from '../planViewUtils';
import { noteToPlainText, richHtmlToPlainText } from '../richText';
import CoverageRetryGuidance from './CoverageRetryGuidance';

const joined = (value, separator = ', ') => toTextList(value).join(separator);
const unique = (values) => {
  const seen = new Set();
  return values.flatMap((value) => toTextList(value)).filter((value) => {
    const key = value.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

function richValue(editor, path, fallback = '') {
  return editor?.value ? editor.value(path, fallback) : fallback;
}

function renderRich(editor, path, fallback = '', className = 'activity-text') {
  return <RichText value={richValue(editor, path, fallback)} paragraphClass={className} />;
}

function renderList(editor, path, fallback, ordered = false, className = 'clean-list') {
  const items = editor?.list ? editor.list(path, fallback) : fallback;
  if (!items.length) return null;
  const List = ordered ? 'ol' : 'ul';
  return (
    <List className={className}>
      {items.map((item, index) => (
        <li key={`${path}-${index}`}>
          <RichText value={item} paragraphClass="activity-text" listClass={className} />
        </li>
      ))}
    </List>
  );
}

function levelCode(value) {
  const match = String(value || '').match(/(?:basic|b)\s*(\d+)/i);
  return match ? `B${match[1]}` : value || 'B*';
}

function termLabel(value) {
  const term = String(value || '').trim();
  if (!term) return 'TERM: ________';
  return /term/i.test(term) ? term.toUpperCase() : `${term.toUpperCase()} TERM`;
}

function durationLabel(value, fallback = '') {
  const text = richHtmlToPlainText(String(value || fallback || '')).trim();
  if (!text) return '';
  return /^\d+$/.test(text) ? `${text} mins` : text;
}

export default function Template1Sheet({
  planData = {},
  editor,
  isBlankTemplate = false,
  weeklyPlanMode = false,
  weeklyPlanView = 'detailed',
  coverageRetry,
}) {
  const meta = planData.curriculum_metadata || {};
  const overview = planData.lesson_overview || {};
  const phases = planData.phases || {};
  const differentiation = planData.differentiation || {};
  const collectionKey = Array.isArray(planData.exemplar_lessons) && planData.exemplar_lessons.length
    ? 'exemplar_lessons'
    : Array.isArray(planData.lessons) && planData.lessons.length
      ? 'lessons'
      : Array.isArray(planData.teaching_days) && planData.teaching_days.length
        ? 'teaching_days'
        : '';
  const rawLessons = collectionKey ? planData[collectionKey] : [];
  const configuredDuration = getConfiguredLessonDuration(planData, rawLessons);
  const isMultiLesson = weeklyPlanMode || rawLessons.length > 1 || collectionKey === 'exemplar_lessons';
  const lessons = isMultiLesson && rawLessons.length
    ? rawLessons.map((lesson, index) => {
        const lessonPhases = lesson.phases || lesson;
        return {
          basePath: `${collectionKey}[${index}]`,
          exemplarIndex: Number(lesson.exemplar_index) || index + 1,
          dayLabel: lesson.weekday || 'Not assigned',
          duration: configuredDuration,
          starter: lessonPhases.phase_1_starter || lesson.starter || {},
          main: toList(lessonPhases.phase_2_main_activities || lesson.main_activities),
          reflection: lessonPhases.phase_3_reflection || lesson.reflection || {},
          exercises: toList(lessonPhases.class_exercises || lesson.class_exercises),
          differentiation: lesson.differentiation || differentiation,
          notes: lessonPhases.detailed_student_notes || null,
        };
      })
    : [{
        basePath: '',
        dayLabel: toList(planData.teaching_days)[0]?.weekday || 'Not assigned',
        duration: configuredDuration || 60,
        starter: phases.phase_1_starter || {},
        main: toList(phases.phase_2_main_activities),
        reflection: phases.phase_3_reflection || {},
        exercises: toList(phases.class_exercises),
        differentiation,
        notes: phases.detailed_student_notes || null,
      }];
  const weekDate = meta.date_range?.end
    ? formatSheetDate(meta.date_range.end)
    : formatSheetDate(overview.date || planData.created_on || '');
  const daySummary = [...new Set(lessons.map((lesson) => lesson.dayLabel).filter((day) => day !== 'Not assigned'))].join(', ') || 'Not assigned';
  const standards = Array.isArray(meta.content_standards) && meta.content_standards.length
    ? meta.content_standards.map((item) => `${item.code}${item.description ? ` - ${item.description}` : ''}`).join('; ')
    : [meta.content_standard_code, meta.content_standard_description].filter(Boolean).join(' - ');
  const indicators = Array.isArray(meta.indicators) && meta.indicators.length > 1
    ? meta.indicators.map((item) => `${item.code}${item.description ? ` - ${item.description}` : ''}`).join('; ')
    : [meta.indicator_code, meta.indicator_description].filter(Boolean).join(' - ');
  const indicatorFallback = collectionKey === 'exemplar_lessons'
    ? unique(rawLessons.map((lesson) => lesson.performance_indicators))
    : toList(overview.performance_indicators).length
      ? toList(overview.performance_indicators)
      : unique(rawLessons.map((lesson) => lesson.performance_indicators));
  const performanceIndicators = collectionKey === 'exemplar_lessons'
    ? unique(rawLessons.map((lesson, index) => editor?.list
        ? editor.list(`${collectionKey}[${index}].performance_indicators`, lesson.performance_indicators)
            .map((item) => richHtmlToPlainText(String(item)))
        : lesson.performance_indicators))
    : indicatorFallback;
  const competencies = toList(overview.core_competencies || meta.core_competencies);
  const resources = toTextList(overview.teaching_learning_materials).length
    ? toTextList(overview.teaching_learning_materials)
    : unique(rawLessons.map((lesson) => lesson.teaching_learning_materials));
  const resourceText = (editor?.list ? editor.list('lesson_overview.teaching_learning_materials', resources) : resources)
    .map((item) => richHtmlToPlainText(String(item))).join('; ') ||
    (isBlankTemplate ? '' : 'Standard classroom materials and exercise books.');
  const keywords = normaliseKeyWords(overview.key_words)
    .map(({ term, meaning }) => meaning ? `${term}: ${meaning}` : term);
  const keywordText = keywords.length ? keywords.join(', ') : unique(rawLessons.map((lesson) => lesson.key_words)).join(', ');
  const reference = meta.reference || [meta.curriculum || 'NaCCA 2019 Curriculum', meta.subject, meta.level].filter(Boolean).join(' - ');
  const lessonCount = isMultiLesson
    ? overview.lesson_label || `${lessons.length} Lesson${lessons.length === 1 ? '' : 's'}`
    : overview.lesson_label || `${overview.lesson_number || 1} of ${overview.total_lessons || 1}`;

  return (
    <div className={`ges-document-sheet template-1-sheet${weeklyPlanMode ? ` weekly-plan-view--${weeklyPlanView}` : ''}`} id="printable-lesson-note" data-template-id="template_1" data-page-orientation="portrait">
      <div className="template-1-header">
        <p className="template-1-term">{termLabel(meta.term || overview.term)}</p>
        <h1 className="template-1-title">WEEKLY LESSON PLAN - {levelCode(meta.level)}</h1>
        <div className="template-1-week">
          <span>WEEK</span>
          {renderRich(editor, 'lesson_overview.week', String(overview.week || 1), 'template-1-week-num')}
        </div>
      </div>

      {planData.artifact_type === 'coverage_plan' && <CoverageRetryGuidance />}

      <div className="template-1-table-wrap">
        <table className="template-1-table">
          <colgroup>
            <col style={{ width: '14%' }} /><col style={{ width: '12%' }} />
            <col style={{ width: '10%' }} /><col style={{ width: '12%' }} />
            <col style={{ width: '13%' }} /><col style={{ width: '13%' }} />
            <col style={{ width: '13%' }} /><col style={{ width: '13%' }} />
          </colgroup>
          <tbody>
            <tr className="template-1-meta-row">
              <td colSpan={3} data-docx-fill="FBE4D5"><b>Week Ending:</b> {weekDate || '________'}</td>
              <td colSpan={1} data-docx-fill="FBE4D5"><b>DAY:</b> {daySummary}</td>
              <td colSpan={4} data-docx-fill="FBE4D5"><b>Subject:</b> {meta.subject || '—'}</td>
            </tr>
            <tr className="template-1-meta-row">
              <td colSpan={4} data-docx-fill="FBE4D5"><b>Duration:</b> {durationLabel(configuredDuration, '60 mins')}</td>
              <td colSpan={4} data-docx-fill="FBE4D5"><b>Strand:</b> {[meta.strand_code, meta.strand_name].filter(Boolean).join(': ') || '—'}</td>
            </tr>
            <tr className="template-1-meta-row">
              <td colSpan={3} data-docx-fill="FBE4D5"><b>Class:</b> {meta.level || 'Basic 5'}{meta.class_stream ? ` / ${meta.class_stream}` : ''}</td>
              <td colSpan={1} data-docx-fill="FBE4D5"><b>Class Size:</b> {planData.class_size || '—'}</td>
              <td colSpan={4} data-docx-fill="FBE4D5"><b>Sub Strand:</b> {[meta.sub_strand_code, meta.sub_strand_name || overview.topic].filter(Boolean).join(': ') || '—'}</td>
            </tr>
            <tr className="template-1-meta-row">
              <td colSpan={2} data-docx-fill="FBE4D5"><b>Content Standard:</b> {standards || 'B*.*.*.*'}</td>
              <td colSpan={4} data-docx-fill="FBE4D5"><b>Indicator:</b> {indicators || 'B*.*.*.*.*'}</td>
              <td colSpan={2} data-docx-fill="FBE4D5"><b>Lesson:</b> {lessonCount}</td>
            </tr>
            <tr className="template-1-meta-row">
              <td colSpan={5} data-docx-fill="FBE4D5">
                <b>Performance Indicator:</b>
                {planData.performance_indicators_source === 'ai' && (
                  <small className="template-1-indicator-source no-print">
                    AI drafted from the NaCCA indicator and exemplar
                  </small>
                )}
                {performanceIndicators.length ? (
                  <ul className="clean-list">{performanceIndicators.map((item, index) => <li key={index}>{richHtmlToPlainText(String(item))}</li>)}</ul>
                ) : <span> — </span>}
              </td>
              <td colSpan={3} data-docx-fill="FBE4D5">
                <b>Core Competencies:</b>
                {competencies.length ? <ul className="clean-list">{competencies.map((item, index) => <li key={index}>{richHtmlToPlainText(String(item))}</li>)}</ul> : <span> — </span>}
              </td>
            </tr>
            <tr className="template-1-meta-row">
              <td colSpan={2} data-docx-fill="FBE4D5"><b>Teaching/Learning Resources</b></td>
              <td colSpan={6} data-docx-fill="FBE4D5">{resourceText}</td>
            </tr>
            <tr className="template-1-meta-row">
              <td colSpan={2} data-docx-fill="FBE4D5"><b>Key words</b></td>
              <td colSpan={6} data-docx-fill="FBE4D5">{keywordText || '—'}</td>
            </tr>
            <tr className="template-1-meta-row"><td colSpan={8} data-docx-fill="FBE4D5"><b>Reference:</b> {reference}</td></tr>
            <tr className="template-1-spacer-row"><td colSpan={7} /><td colSpan={1} /></tr>
            <tr className="template-1-phase-header">
              <th colSpan={1}>Days</th><th colSpan={2}>Phase 1: Starter</th>
              <th colSpan={4}>Phase 2: Main Learning</th><th colSpan={1}>Phase 3: Reflection</th>
            </tr>
            {lessons.map((lesson, lessonIndex) => {
              const prefix = lesson.basePath ? `${lesson.basePath}.phases` : 'phases';
              const differentiationPath = lesson.basePath ? `${lesson.basePath}.differentiation` : 'differentiation';
              const formative = toTextList(lesson.reflection.formative_assessment_questions);
              const homework = toTextList(lesson.reflection.homework_or_project);
              const exerciseFallback = lesson.exercises;
              const noteFallback = lesson.notes ? noteToPlainText(lesson.notes) : '';
              return (
                <React.Fragment key={lesson.basePath || 'single-lesson'}>
                  {collectionKey === 'exemplar_lessons' && coverageRetry?.pendingSet.has(lesson.exemplarIndex) && (
                    <tr className="no-print">
                      <td colSpan={8}>
                        <div className="template-1-retry">
                          <span>Lesson {lessonIndex + 1} needs planning</span>
                          <button
                            type="button"
                            className="btn-regenerate-day"
                            aria-label={`Retry lesson ${lessonIndex + 1}`}
                            disabled={coverageRetry.isBusy || coverageRetry.rateLimitBlocked || !coverageRetry.canRegenerate}
                            onClick={() => coverageRetry.onRegenerateDay(lesson.exemplarIndex)}
                            title={coverageRetry.canRegenerate
                              ? 'Ask the AI to retry only this lesson and merge it into this document'
                              : 'This document must be saved before this lesson can be retried'}
                          >
                            {coverageRetry.regeneratingIndex === lesson.exemplarIndex ? (
                              <><Loader2 size={13} className="spin-icon" /> Retrying…</>
                            ) : (
                              <><Zap size={13} /> Retry this lesson</>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td className="template-1-day-cell"><div className="template-1-day-title">{lesson.dayLabel}</div><div className="template-1-day-meta">{durationLabel(lesson.duration)}</div></td>
                    <td colSpan={2}>
                      <div className="template-1-step-heading">{durationLabel(lesson.starter.duration, isBlankTemplate ? '' : '10 mins')}</div>
                      <div className="template-1-sublabel">Teacher:</div>
                      {renderRich(editor, `${prefix}.phase_1_starter.teacher_activities`, lesson.starter.teacher_activities || '')}
                    </td>
                    <td colSpan={4}>
                      {lesson.main.map((step, stepIndex) => (
                        <div key={stepIndex} className="template-1-step-block">
                          <div className="template-1-step-heading">{step.step || `Step ${stepIndex + 1}`} {step.duration ? `(${durationLabel(step.duration)})` : ''}{step.title ? ` - ${step.title}` : ''}</div>
                          {renderRich(editor, `${prefix}.phase_2_main_activities[${stepIndex}].teacher_activities`, step.teacher_activities || '')}
                        </div>
                      ))}
                      {noteFallback && <div className="template-1-step-block"><div className="template-1-sublabel">Board Summary / Core Notes:</div>{renderRich(editor, `${prefix}.detailed_student_notes`, noteFallback)}</div>}
                    </td>
                    <td>
                      <div className="template-1-step-heading">{durationLabel(lesson.reflection.duration, isBlankTemplate ? '' : '10 mins')}</div>
                      {renderRich(editor, `${prefix}.phase_3_reflection.summary_plenary`, lesson.reflection.summary_plenary || '')}
                      {homework.length > 0 && <><div className="template-1-sublabel">Homework:</div>{renderList(editor, `${prefix}.phase_3_reflection.homework_or_project`, homework)}</>}
                    </td>
                  </tr>
                  <tr className="template-1-assessment-row">
                    <td colSpan={1} /><td colSpan={2} />
                    <td colSpan={4}>
                      <span className="template-1-assessment-label">Assessment</span>
                      {exerciseFallback.length > 0 && <><div className="template-1-sublabel">Class Exercises:</div>{renderList(editor, `${prefix}.class_exercises`, exerciseFallback, true, 'exercises-list')}</>}
                      {formative.length > 0 && <><div className="template-1-sublabel">Formative Questions:</div>{renderList(editor, `${prefix}.phase_3_reflection.formative_assessment_questions`, formative)}</>}
                      {lesson.differentiation?.remedial_support && <><div className="template-1-sublabel">Remedial Support:</div>{renderRich(editor, `${differentiationPath}.remedial_support`, lesson.differentiation.remedial_support)}</>}
                      {lesson.differentiation?.extension_activities && <><div className="template-1-sublabel">Extension Activities:</div>{renderRich(editor, `${differentiationPath}.extension_activities`, lesson.differentiation.extension_activities)}</>}
                    </td>
                    <td colSpan={1} />
                  </tr>
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="doc-signoff-section">
        <div className="signoff-box"><h4 className="signoff-title">TEACHER'S SELF-EVALUATION &amp; REMARKS:</h4><div className="blank-lines"><div className="line" /><div className="line" /></div><div className="signature-row"><span className="sig-item">Teacher's Signature: ______________________</span><span className="sig-item">Date: ____________</span></div></div>
        <div className="signoff-box"><h4 className="signoff-title">HEADTEACHER / CURRICULUM LEAD VETTING:</h4><div className="blank-lines"><div className="line" /><div className="line" /></div><div className="signature-row"><span className="sig-item">Vetted By: ___________________________</span><span className="sig-item">Date: ____________</span></div></div>
      </div>
      <footer className="doc-footer" aria-label="Document attribution">
        Generated by GenesisOs | GES NaCCA Lesson Plan (Template 1) | Indicator: {meta.indicator_code || '—'} | {meta.level || 'Basic 5'} {meta.subject || 'Science'}
      </footer>
    </div>
  );
}
