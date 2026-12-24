import React from 'react';
import { Loader2, Zap } from 'lucide-react';
import RichText from '../RichText.jsx';
import { formatSheetDate, getConfiguredLessonDuration, normaliseKeyWords, toList, toTextList } from '../planViewUtils';
import { noteToPlainText, richHtmlToPlainText } from '../richText';
import CoverageRetryGuidance from './CoverageRetryGuidance';
import { EditableBlock, EditableDate } from '../components/PlanDocumentControls';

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

function formatCodeList(items, fallback = '') {
  if (!Array.isArray(items) || !items.length) return fallback;
  return items
    .map((item) => `${item.code}${item.description ? ` - ${item.description}` : ''}`)
    .filter(Boolean)
    .join('; ');
}

function resolveLessonStandards(lesson, meta) {
  if (Array.isArray(lesson.content_standards) && lesson.content_standards.length) {
    return formatCodeList(lesson.content_standards);
  }
  const codes = Array.isArray(lesson.indicator_codes) ? lesson.indicator_codes : [];
  if (codes.length && Array.isArray(meta.indicators) && Array.isArray(meta.content_standards)) {
    const standardCodes = new Set(
      meta.indicators
        .filter((item) => codes.includes(item.code) && item.content_standard_code)
        .map((item) => item.content_standard_code),
    );
    const matched = meta.content_standards.filter((item) => standardCodes.has(item.code));
    if (matched.length) return formatCodeList(matched);
  }
  if (Array.isArray(meta.content_standards) && meta.content_standards.length) {
    return formatCodeList(meta.content_standards);
  }
  return [meta.content_standard_code, meta.content_standard_description].filter(Boolean).join(' - ');
}

function resolveLessonIndicators(lesson, meta) {
  if (Array.isArray(lesson.official_indicators) && lesson.official_indicators.length) {
    return formatCodeList(lesson.official_indicators);
  }
  const codes = Array.isArray(lesson.indicator_codes) ? lesson.indicator_codes : [];
  if (codes.length && Array.isArray(meta.indicators)) {
    const matched = meta.indicators.filter((item) => codes.includes(item.code));
    if (matched.length) return formatCodeList(matched);
  }
  if (codes.length) return codes.join('; ');
  if (Array.isArray(meta.indicators) && meta.indicators.length > 1) {
    return formatCodeList(meta.indicators);
  }
  return [meta.indicator_code, meta.indicator_description].filter(Boolean).join(' - ');
}

function resolveLessonCompetencies(lesson, meta, overview) {
  const direct = toList(lesson.core_competencies);
  if (direct.length) return direct;
  const codes = Array.isArray(lesson.indicator_codes) ? lesson.indicator_codes : [];
  if (codes.length && Array.isArray(meta.indicators)) {
    const matched = unique(
      meta.indicators
        .filter((item) => codes.includes(item.code))
        .map((item) => item.core_competencies),
    );
    if (matched.length) return matched;
  }
  return toList(overview.core_competencies || meta.core_competencies);
}

function resolveLessonKeywords(lesson, overview, isSingleLesson) {
  const direct = normaliseKeyWords(lesson.key_words)
    .map(({ term, meaning }) => (meaning ? `${term}: ${meaning}` : term));
  if (direct.length) return direct.join(', ');
  if (!isSingleLesson) return '';
  return normaliseKeyWords(overview.key_words)
    .map(({ term, meaning }) => (meaning ? `${term}: ${meaning}` : term))
    .join(', ');
}

function resolveLessonPerformanceIndicators(lesson, basePath, overview, editor, isSingleLesson) {
  const path = basePath ? `${basePath}.performance_indicators` : 'lesson_overview.performance_indicators';
  const raw = toList(lesson.performance_indicators).length
    ? toList(lesson.performance_indicators)
    : (isSingleLesson ? toList(overview.performance_indicators) : []);
  if (!editor?.list) return raw;
  return editor.list(path, raw).map((item) => richHtmlToPlainText(String(item)));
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
          raw: lesson,
          basePath: `${collectionKey}[${index}]`,
          exemplarIndex: Number(lesson.exemplar_index) || index + 1,
          dayLabel: lesson.weekday || 'Not assigned',
          title: lesson.title || '',
          duration: lesson.duration || configuredDuration,
          starter: lessonPhases.phase_1_starter || lesson.starter || {},
          main: toList(lessonPhases.phase_2_main_activities || lesson.main_activities),
          reflection: lessonPhases.phase_3_reflection || lesson.reflection || {},
          exercises: toList(lessonPhases.class_exercises || lesson.class_exercises),
          differentiation: lesson.differentiation || differentiation,
          notes: lessonPhases.detailed_student_notes || null,
          resources: toTextList(lesson.teaching_learning_materials).length
            ? toTextList(lesson.teaching_learning_materials)
            : toTextList(overview.teaching_learning_materials),
        };
      })
    : [{
        raw: {
          ...overview,
          indicator_codes: meta.indicator_code ? [meta.indicator_code] : [],
          performance_indicators: overview.performance_indicators || [],
          key_words: overview.key_words || [],
          core_competencies: overview.core_competencies || meta.core_competencies || [],
        },
        basePath: '',
        exemplarIndex: 1,
        dayLabel: toList(planData.teaching_days)[0]?.weekday || 'Not assigned',
        title: overview.topic || '',
        duration: configuredDuration || 60,
        starter: phases.phase_1_starter || {},
        main: toList(phases.phase_2_main_activities),
        reflection: phases.phase_3_reflection || {},
        exercises: toList(phases.class_exercises),
        differentiation,
        notes: phases.detailed_student_notes || null,
        resources: toTextList(overview.teaching_learning_materials),
      }];

  const isSingleLesson = lessons.length === 1;
  const weekDate = meta.date_range?.end
    ? formatSheetDate(meta.date_range.end)
    : formatSheetDate(overview.date || planData.created_on || '');
  const missingTemplateMetadata =
    !richHtmlToPlainText(editor?.value ? editor.value('lesson_overview.term', meta.term || overview.term || '') : meta.term || overview.term || '').trim() ||
    !richHtmlToPlainText(editor?.value ? editor.value('lesson_overview.week', String(overview.week || '')) : String(overview.week || '')).trim() ||
    !richHtmlToPlainText(editor?.value ? editor.value('lesson_overview.date_range_start', meta.date_range?.start || '') : meta.date_range?.start || '').trim() ||
    !richHtmlToPlainText(editor?.value ? editor.value('lesson_overview.date_range_end', meta.date_range?.end || '') : meta.date_range?.end || '').trim();
  const reference = meta.reference || [meta.curriculum || 'NaCCA 2019 Curriculum', meta.subject, meta.level].filter(Boolean).join(' - ');

  return (
    <div
      className={`ges-document-sheet template-1-sheet${weeklyPlanMode ? ` weekly-plan-view--${weeklyPlanView}` : ''}`}
      id="printable-lesson-note"
      data-template-id="template_1"
      data-page-orientation="portrait"
    >
      {missingTemplateMetadata && (
        <div className="template-metadata-completion no-print" role="status">
          <div>
            <strong>Complete the template details</strong>
            <p>Insert the term, academic week, start date, and end date before exporting or printing.</p>
          </div>
          <button type="button" onClick={() => editor?.begin?.()}>
            Edit template details
          </button>
        </div>
      )}
      <div className="template-1-header">
        <p className="template-1-term">
          <EditableBlock
            editor={editor}
            path="lesson_overview.term"
            fallback={meta.term || overview.term || 'TERM: ______'}
            label="Academic term"
            paragraphClass="template-1-term"
          />
        </p>
        <h1 className="template-1-title">WEEKLY LESSON PLAN - {levelCode(meta.level)}</h1>
        <div className="template-1-week">
          <span>WEEK</span>
          <EditableBlock
            editor={editor}
            path="lesson_overview.week"
            fallback={String(overview.week || '________')}
            label="Academic week"
            paragraphClass="template-1-week-num"
          />
        </div>
      </div>

      {planData.artifact_type === 'coverage_plan' && <CoverageRetryGuidance />}

      {lessons.map((lesson, lessonIndex) => {
        const prefix = lesson.basePath ? `${lesson.basePath}.phases` : 'phases';
        const differentiationPath = lesson.basePath ? `${lesson.basePath}.differentiation` : 'differentiation';
        const formative = toTextList(lesson.reflection.formative_assessment_questions);
        const homework = toTextList(lesson.reflection.homework_or_project);
        const exerciseFallback = lesson.exercises;
        const noteFallback = lesson.notes ? noteToPlainText(lesson.notes) : '';
        const lessonStandards = resolveLessonStandards(lesson.raw, meta);
        const lessonIndicators = resolveLessonIndicators(lesson.raw, meta);
        const lessonCompetencies = resolveLessonCompetencies(lesson.raw, meta, overview);
        const lessonPerformanceIndicators = resolveLessonPerformanceIndicators(
          lesson.raw,
          lesson.basePath,
          overview,
          editor,
          isSingleLesson,
        );
        const lessonIndicatorCoverage = Array.isArray(lesson.raw.indicator_coverage)
          ? lesson.raw.indicator_coverage
          : [];
        const lessonKeywords = resolveLessonKeywords(lesson.raw, overview, isSingleLesson);
        const lessonResourcePath = lesson.basePath
          ? `${lesson.basePath}.teaching_learning_materials`
          : 'lesson_overview.teaching_learning_materials';
        const lessonResources = editor?.list
          ? editor.list(lessonResourcePath, lesson.resources).map((item) => richHtmlToPlainText(String(item)))
          : lesson.resources;
        const lessonCounter = isSingleLesson
          ? (overview.lesson_label || `${overview.lesson_number || 1} of ${overview.total_lessons || 1}`)
          : `${lessonIndex + 1} of ${lessons.length}`;
        const hasAssessment = (
          exerciseFallback.length > 0
          || formative.length > 0
          || Boolean(lesson.differentiation?.remedial_support)
          || Boolean(lesson.differentiation?.extension_activities)
        );
        const starterDuration = durationLabel(lesson.starter.duration, isBlankTemplate ? '' : '10 mins');
        const reflectionDuration = durationLabel(lesson.reflection.duration, isBlankTemplate ? '' : '10 mins');

        return (
          <section
            key={lesson.basePath || `lesson-${lessonIndex}`}
            className={`template-1-lesson-sheet${lessonIndex > 0 ? ' template-1-lesson-sheet--break' : ''}`}
            data-lesson-number={lessonIndex + 1}
          >
            {lessons.length > 1 && (
              <div className="template-1-lesson-banner">
                <span className="template-1-lesson-badge">LESSON {lessonIndex + 1} OF {lessons.length}</span>
                {lesson.title && <span className="template-1-lesson-banner-title">{richHtmlToPlainText(String(lesson.title))}</span>}
              </div>
            )}

            <div className="template-1-table-wrap">
              <table className="template-1-table template-1-meta-table">
                <colgroup>
                  <col style={{ width: '16%' }} /><col style={{ width: '16%' }} />
                  <col style={{ width: '16%' }} /><col style={{ width: '16%' }} />
                  <col style={{ width: '18%' }} /><col style={{ width: '18%' }} />
                </colgroup>
                <tbody>
                  {collectionKey === 'exemplar_lessons' && coverageRetry?.pendingSet.has(lesson.exemplarIndex) && (
                    <tr className="no-print">
                      <td colSpan={6}>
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
                  <tr className="template-1-meta-row">
                    <td colSpan={2} data-docx-fill="FBE4D5">
                      <b>Dates:</b>{' '}
                      <EditableDate
                        editor={editor}
                        path="lesson_overview.date_range_start"
                        fallback={meta.date_range?.start || ''}
                        label="Start date"
                      />
                      {' to '}
                      <EditableDate
                        editor={editor}
                        path="lesson_overview.date_range_end"
                        fallback={meta.date_range?.end || ''}
                        label="End date"
                      />
                    </td>
                    <td colSpan={1} data-docx-fill="FBE4D5"><b>Day:</b> {lesson.dayLabel}</td>
                    <td colSpan={3} data-docx-fill="FBE4D5"><b>Subject:</b> {meta.subject || '—'}</td>
                  </tr>
                  <tr className="template-1-meta-row">
                    <td colSpan={3} data-docx-fill="FBE4D5"><b>Duration:</b> {durationLabel(lesson.duration, '60 mins')}</td>
                    <td colSpan={3} data-docx-fill="FBE4D5"><b>Strand:</b> {[meta.strand_code, meta.strand_name].filter(Boolean).join(': ') || '—'}</td>
                  </tr>
                  <tr className="template-1-meta-row">
                    <td colSpan={2} data-docx-fill="FBE4D5"><b>Class:</b> {meta.level || 'Basic 5'}{meta.class_stream ? ` / ${meta.class_stream}` : ''}</td>
                    <td colSpan={1} data-docx-fill="FBE4D5"><b>Class Size:</b> {planData.class_size || '—'}</td>
                    <td colSpan={3} data-docx-fill="FBE4D5"><b>Sub Strand:</b> {[meta.sub_strand_code, meta.sub_strand_name || overview.topic].filter(Boolean).join(': ') || '—'}</td>
                  </tr>
                  <tr className="template-1-meta-row">
                    <td colSpan={2} data-docx-fill="FBE4D5">
                      <b>Content Standard:</b>{' '}
                      {lessonStandards || 'B*.*.*.*'}
                    </td>
                    <td colSpan={3} data-docx-fill="FBE4D5">
                      <b>Indicator:</b>{' '}
                      {lessonIndicators || 'B*.*.*.*.*'}
                    </td>
                    <td colSpan={1} data-docx-fill="FBE4D5">
                      <b>Lesson:</b>{' '}
                      {lessonCounter}
                    </td>
                  </tr>
                  <tr className="template-1-meta-row">
                    <td colSpan={4} data-docx-fill="FBE4D5">
                      <b>Performance Indicator:</b>
                      {planData.performance_indicators_source === 'ai' && (
                        <small className="template-1-indicator-source no-print">
                          {' '}AI drafted from the NaCCA indicator and exemplar
                        </small>
                      )}
                      {lessonPerformanceIndicators.length ? (
                        <ul className="clean-list">
                          {lessonPerformanceIndicators.map((item, idx) => (
                            <li key={idx}>{richHtmlToPlainText(String(item))}</li>
                          ))}
                        </ul>
                      ) : <span> — </span>}
                    </td>
                    <td colSpan={2} data-docx-fill="FBE4D5">
                      <b>Core Competencies:</b>
                      {lessonCompetencies.length ? (
                        <ul className="clean-list">
                          {lessonCompetencies.map((item, idx) => (
                            <li key={idx}>{richHtmlToPlainText(String(item))}</li>
                          ))}
                        </ul>
                      ) : <span> — </span>}
                    </td>
                  </tr>
                  {weeklyPlanMode && lessonIndicatorCoverage.length > 0 && (
                    <tr className="template-1-meta-row">
                      <td colSpan={6} data-docx-fill="FBE4D5">
                        <b>Performance Indicator Coverage:</b>
                        <ul className="clean-list">
                          {lessonIndicatorCoverage.map((item, coverageIndex) => (
                            <li key={`${item.indicator_code}-${coverageIndex}`}>
                              <b>{item.indicator_code}:</b> {richHtmlToPlainText(String(item.performance_indicator || ''))}
                              {' '}Teaching: Main activity {item.teaching_activity_index}.
                              {' '}Assessment: {richHtmlToPlainText(String(item.assessment_evidence || ''))}
                              {item.source_evidence?.length > 0 && (
                                <> {' '}Source: {item.source_evidence.map((source) => `${source.source_file} (${source.planned_use})`).join('; ')}. {richHtmlToPlainText(String(item.source_application || ''))}</>
                              )}
                              {!item.source_evidence?.length && item.source_note && <> {' '}Source review: {richHtmlToPlainText(String(item.source_note))}</>}
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  )}
                  <tr className="template-1-meta-row">
                    <td colSpan={6} data-docx-fill="FBE4D5"><b>References:</b> {reference}</td>
                  </tr>
                  <tr className="template-1-meta-row">
                    <td colSpan={6} data-docx-fill="FBE4D5"><b>Keywords:</b> {lessonKeywords || '—'}</td>
                  </tr>
                </tbody>
              </table>

              <table className="template-1-table template-1-phase-table">
                <colgroup>
                  <col style={{ width: '16%' }} />
                  <col style={{ width: '66%' }} />
                  <col style={{ width: '18%' }} />
                </colgroup>
                <thead>
                  <tr className="template-1-phase-header">
                    <th>Phase / Duration</th>
                    <th>Learners &amp; Teacher Activities</th>
                    <th>Resources</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="template-1-phase-row">
                    <td className="template-1-phase-cell">
                      <div className="template-1-phase-title">PHASE 1: STARTER</div>
                      {starterDuration && <div className="template-1-day-meta">{starterDuration}</div>}
                    </td>
                    <td>
                      <div className="template-1-sublabel">Teacher:</div>
                      {renderRich(editor, `${prefix}.phase_1_starter.teacher_activities`, lesson.starter.teacher_activities || '')}
                      {lesson.starter.learner_activities && (
                        <>
                          <div className="template-1-sublabel">Learners:</div>
                          {renderRich(editor, `${prefix}.phase_1_starter.learner_activities`, lesson.starter.learner_activities || '')}
                        </>
                      )}
                    </td>
                    <td className="template-1-resources-cell" />
                  </tr>

                  <tr className="template-1-phase-row">
                    <td className="template-1-phase-cell" rowSpan={hasAssessment ? 2 : 1}>
                      <div className="template-1-phase-title">PHASE 2: NEW LEARNING</div>
                    </td>
                    <td>
                      {lesson.main.map((step, stepIndex) => (
                        <div key={stepIndex} className="template-1-step-block">
                          <div className="template-1-step-heading">
                            {step.step || `Step ${stepIndex + 1}`}{' '}
                            {step.duration ? `(${durationLabel(step.duration)})` : ''}
                            {step.title ? ` - ${step.title}` : ''}
                          </div>
                          {renderRich(editor, `${prefix}.phase_2_main_activities[${stepIndex}].teacher_activities`, step.teacher_activities || '')}
                        </div>
                      ))}
                      {noteFallback && (
                        <div className="template-1-step-block">
                          <div className="template-1-sublabel">Board Summary / Core Notes:</div>
                          {renderRich(editor, `${prefix}.detailed_student_notes`, noteFallback)}
                        </div>
                      )}
                    </td>
                    <td className="template-1-resources-cell" rowSpan={hasAssessment ? 2 : 1}>
                      {lessonResources.length ? (
                        <ul className="clean-list template-1-resource-list">
                          {lessonResources.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      ) : (isBlankTemplate ? '' : 'Standard classroom materials and exercise books.')}
                    </td>
                  </tr>

                  {hasAssessment && (
                    <tr className="template-1-assessment-row">
                      <td>
                        <span className="template-1-assessment-label">Assessment</span>
                        {exerciseFallback.length > 0 && (
                          <>
                            <div className="template-1-sublabel">Class Exercises:</div>
                            {renderList(editor, `${prefix}.class_exercises`, exerciseFallback, true, 'exercises-list')}
                          </>
                        )}
                        {formative.length > 0 && (
                          <>
                            <div className="template-1-sublabel">Formative Questions:</div>
                            {renderList(editor, `${prefix}.phase_3_reflection.formative_assessment_questions`, formative)}
                          </>
                        )}
                        {lesson.differentiation?.remedial_support && (
                          <>
                            <div className="template-1-sublabel">Remedial Support:</div>
                            {renderRich(editor, `${differentiationPath}.remedial_support`, lesson.differentiation.remedial_support)}
                          </>
                        )}
                        {lesson.differentiation?.extension_activities && (
                          <>
                            <div className="template-1-sublabel">Extension Activities:</div>
                            {renderRich(editor, `${differentiationPath}.extension_activities`, lesson.differentiation.extension_activities)}
                          </>
                        )}
                      </td>
                    </tr>
                  )}

                  <tr className="template-1-phase-row template-1-reflection-row">
                    <td className="template-1-phase-cell">
                      <div className="template-1-phase-title">PHASE 3: REFLECTION</div>
                      {reflectionDuration && <div className="template-1-day-meta">{reflectionDuration}</div>}
                    </td>
                    <td>
                      {renderRich(editor, `${prefix}.phase_3_reflection.summary_plenary`, lesson.reflection.summary_plenary || '')}
                      {homework.length > 0 && (
                        <>
                          <div className="template-1-sublabel">Homework:</div>
                          {renderList(editor, `${prefix}.phase_3_reflection.homework_or_project`, homework)}
                        </>
                      )}
                    </td>
                    <td className="template-1-resources-cell" />
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        );
      })}

      <div className="doc-signoff-section">
        <div className="signoff-box"><h4 className="signoff-title">TEACHER&apos;S SELF-EVALUATION &amp; REMARKS:</h4><div className="blank-lines"><div className="line" /><div className="line" /></div><div className="signature-row"><span className="sig-item">Teacher&apos;s Signature: ______________________</span><span className="sig-item">Date: ____________</span></div></div>
        <div className="signoff-box"><h4 className="signoff-title">HEADTEACHER / CURRICULUM LEAD VETTING:</h4><div className="blank-lines"><div className="line" /><div className="line" /></div><div className="signature-row"><span className="sig-item">Vetted By: ___________________________</span><span className="sig-item">Date: ____________</span></div></div>
      </div>
      <footer className="doc-footer" aria-label="Document attribution">
        Generated by GenesisOs | GES NaCCA Lesson Plan (Template 1) | Indicator: {meta.indicator_code || '—'} | {meta.level || 'Basic 5'} {meta.subject || 'Science'}
      </footer>
    </div>
  );
}
