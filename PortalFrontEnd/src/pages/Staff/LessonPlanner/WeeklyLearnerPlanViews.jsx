import React from 'react';
import { BoardNote, EditableBlock, EditableDuration, EditableList } from './components/PlanDocumentControls';
import ApaReferenceText from './components/ApaReferenceText';
import { formatSheetDate, toList, toTextList } from './planViewUtils';

const DEFAULT_ACTIVITY_COLUMN_WIDTHS = [12, 29, 39, 20];
const MIN_ACTIVITY_COLUMN_WIDTHS = [12, 15, 18, 12];

function resizeColumnPair(widths, columnIndex, delta) {
  const next = [...widths];
  const maxDelta = next[columnIndex + 1] - MIN_ACTIVITY_COLUMN_WIDTHS[columnIndex + 1];
  const minDelta = MIN_ACTIVITY_COLUMN_WIDTHS[columnIndex] - next[columnIndex];
  const appliedDelta = Math.min(maxDelta, Math.max(minDelta, delta));
  next[columnIndex] += appliedDelta;
  next[columnIndex + 1] -= appliedDelta;
  return next;
}

function useActivityColumnWidths() {
  const [columnWidths, setColumnWidths] = React.useState(DEFAULT_ACTIVITY_COLUMN_WIDTHS);
  return { columnWidths, setColumnWidths };
}

function ColumnResizeHandle({ columnIndex, columnName, columnWidths, setColumnWidths }) {
  const drag = React.useRef(null);

  const onPointerDown = (event) => {
    if (event.button !== 0) return;
    const table = event.currentTarget.closest('table');
    if (!table) return;
    event.preventDefault();
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      tableWidth: table.getBoundingClientRect().width,
      startWidths: columnWidths,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event) => {
    const activeDrag = drag.current;
    if (!activeDrag || activeDrag.pointerId !== event.pointerId || !activeDrag.tableWidth) return;
    const delta = ((event.clientX - activeDrag.startX) / activeDrag.tableWidth) * 100;
    setColumnWidths(resizeColumnPair(activeDrag.startWidths, columnIndex, delta));
  };

  const onPointerUp = () => {
    drag.current = null;
  };

  const onKeyDown = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 2 : -2;
    setColumnWidths((current) => resizeColumnPair(current, columnIndex, delta));
  };

  return (
    <button
      type="button"
      className="weekly-column-resize-handle no-print"
      aria-label={`Resize ${columnName} column`}
      title={`Drag to resize ${columnName}; use arrow keys when focused`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onLostPointerCapture={onPointerUp}
      onKeyDown={onKeyDown}
      onClick={(event) => event.preventDefault()}
    />
  );
}

function ActivityColumnGroup({ columnWidths }) {
  const names = ['Phase and duration', 'Teacher activities', 'Learner activities', 'Resources'];
  return (
    <colgroup>
      {columnWidths.map((width, index) => (
        <col key={names[index]} style={{ width: `${width}%` }} />
      ))}
    </colgroup>
  );
}

const phaseRowsFor = (lesson) => {
  const phases = lesson.phases || {};
  return [
    { type: 'starter', label: 'PHASE 1: STARTER', phase: phases.phase_1_starter || {} },
    ...toList(phases.phase_2_main_activities).map((phase) => ({
      type: 'activity', label: 'PHASE 2: NEW LEARNING', phase,
    })),
    ...(toList(phases.class_exercises).length ? [{ type: 'exercise', label: 'Assessment', phase: { exercises: toList(phases.class_exercises) } }] : []),
    { type: 'reflection', label: 'PHASE 3: REFLECTION', phase: phases.phase_3_reflection || {} },
  ];
};

const scheduledDateFor = (endDate, weekday) => {
  if (!endDate || !weekday) return endDate;
  const date = new Date(`${endDate}T00:00:00`);
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayIndex = days.indexOf(weekday);
  if (Number.isNaN(date.getTime()) || dayIndex < 0) return endDate;
  date.setDate(date.getDate() - ((date.getDay() - dayIndex + 7) % 7));
  return date.toISOString().slice(0, 10);
};

function LearnerPhaseContent({ lesson, index, lessonPath, row, editor }) {
  if (row.type === 'exercise') {
    return (
      <EditableList
        editor={editor}
        path={`${lessonPath}.phases.class_exercises`}
        fallback={row.phase.exercises}
        label={`Lesson ${index + 1} class exercise`}
        ordered
        paragraphClass="activity-text"
        listClass="clean-list clean-list--spaced"
      />
    );
  }
  const phaseIndex = row.type === 'activity'
    ? toList(lesson.phases?.phase_2_main_activities).indexOf(row.phase)
    : -1;
  const path = row.type === 'starter'
    ? `${lessonPath}.phases.phase_1_starter`
    : row.type === 'reflection'
      ? `${lessonPath}.phases.phase_3_reflection`
      : `${lessonPath}.phases.phase_2_main_activities[${phaseIndex}]`;
  return (
    <>
      {row.type === 'activity' && (
        <div className="weekly-learner-subactivity-heading">
          <strong>{row.phase.title || `Sub-activity ${phaseIndex + 1}`}</strong>
          <EditableDuration
            editor={editor}
            path={`${path}.duration`}
            label={`Lesson ${index + 1} ${row.phase.title || `sub-activity ${phaseIndex + 1}`} duration`}
            fallback={row.phase.duration || ''}
          />
        </div>
      )}
      {row.type === 'reflection' && (
        <div className="weekly-learner-assessment">
          <strong>Learner assessment:</strong>
          <EditableList
            editor={editor}
            path={`${path}.formative_assessment_questions`}
            fallback={toList(row.phase.formative_assessment_questions)}
            label={`Lesson ${index + 1} assessment question`}
            ordered
            paragraphClass="activity-text"
            listClass="clean-list clean-list--spaced"
          />
          <strong>Homework:</strong>
          <EditableList
            editor={editor}
            path={`${path}.homework_or_project`}
            fallback={toList(row.phase.homework_or_project)}
            label={`Lesson ${index + 1} homework`}
            ordered
            paragraphClass="activity-text"
            listClass="clean-list clean-list--spaced"
          />
        </div>
      )}
      {row.type !== 'reflection' && (
        <EditableBlock
          editor={editor}
          path={`${path}.learner_activities`}
          fallback={row.phase.learner_activities || ''}
          label={`Lesson ${index + 1} ${row.label} learner activities`}
          paragraphClass="activity-text"
        />
      )}
    </>
  );
}

function TeacherPhaseContent({ lesson, index, lessonPath, row, editor }) {
  if (row.type === 'exercise') return null;

  const phaseIndex = row.type === 'activity'
    ? toList(lesson.phases?.phase_2_main_activities).indexOf(row.phase)
    : -1;
  const path = row.type === 'starter'
    ? `${lessonPath}.phases.phase_1_starter`
    : row.type === 'reflection'
      ? `${lessonPath}.phases.phase_3_reflection`
      : `${lessonPath}.phases.phase_2_main_activities[${phaseIndex}]`;

  if (row.type === 'reflection') {
    return (
      <>
        <strong>Teacher-led reflection and feedback</strong>
        <EditableBlock
          editor={editor}
          path={`${path}.summary_plenary`}
          fallback={row.phase.summary_plenary || ''}
          label={`Lesson ${index + 1} reflection and teacher guidance`}
          paragraphClass="activity-text"
        />
        {row.phase.evaluation && (
          <>
            <strong>Evaluation</strong>
            <EditableBlock
              editor={editor}
              path={`${path}.evaluation`}
              fallback={row.phase.evaluation}
              label={`Lesson ${index + 1} evaluation`}
              paragraphClass="activity-text"
            />
          </>
        )}
      </>
    );
  }

  return (
    <EditableBlock
      editor={editor}
      path={`${path}.teacher_activities`}
      fallback={row.phase.teacher_activities || ''}
      label={`Lesson ${index + 1} ${row.label} teacher activities`}
      paragraphClass="activity-text"
    />
  );
}

function LessonDetails({ lesson, index, total, lessonPath, editor, metadata, overview, classSize, rows, columnWidths, setColumnWidths }) {
  const indicatorMap = new Map((metadata.indicators || []).map((indicator) => [indicator.code, indicator]));
  const indicators = (lesson.indicator_codes || []).map((code) => indicatorMap.get(code)).filter(Boolean);
  const standards = (metadata.content_standards || []).filter((standard) =>
    indicators.some((indicator) => indicator.content_standard_code === standard.code));
  const competencies = (() => {
    const direct = toTextList(lesson.core_competencies);
    if (direct.length) return direct;
    const fromPhases = [...new Set(rows.flatMap(({ phase }) => toTextList(phase.core_competencies_applied)))];
    if (fromPhases.length) return fromPhases;
    const fromOverview = toTextList(overview?.core_competencies);
    if (fromOverview.length) return fromOverview;
    return toTextList(metadata?.core_competencies);
  })();
  const scheduledDate = scheduledDateFor(metadata.date_range?.end, lesson.weekday);

  return (
    <>
      <header className="weekly-learner-lesson-heading">
        <div>{metadata.term ? `${metadata.term} · ` : ''}{overview.week ? `WEEK ${overview.week}` : 'WEEKLY LESSON NOTES'}</div>
        <h2>{lesson.title || lesson.focus || `Lesson ${index + 1}`}</h2>
        <span>LESSON {index + 1} OF {total}</span>
      </header>
      <div className="plan-table-scroll" role="region" aria-label={`Lesson ${index + 1} curriculum details`} tabIndex={0}>
      <p className="plan-table-scroll-hint">Swipe horizontally to view all details.</p>
      <table className="ges-table ges-meta-table weekly-learner-meta-table">
        <tbody>
          <tr>
            <th>Week ending</th><td>{formatSheetDate(metadata.date_range?.end) || '—'}</td>
            <th>Day</th><td>{lesson.weekday || 'Not assigned'}{scheduledDate && scheduledDate !== metadata.date_range?.end ? ` · ${formatSheetDate(scheduledDate)}` : ''}</td>
            <th>Subject</th><td>{metadata.subject || '—'}</td>
          </tr>
          <tr>
            <th>Duration</th><td>{lesson.planned_duration_minutes || lesson.duration || '—'}{typeof lesson.planned_duration_minutes === 'number' ? ' minutes' : ''}</td>
            <th>Strand</th><td colSpan="3">{metadata.strand_name || '—'}</td>
          </tr>
          <tr>
            <th>Class</th><td>{metadata.level || '—'}{metadata.class_stream ? ` · ${metadata.class_stream}` : ''}</td>
            <th>Class size</th><td>{classSize || '—'}</td>
            <th>Sub-strand</th><td>{metadata.sub_strand_name || overview.topic || '—'}</td>
          </tr>
          {standards.length > 0 && (
            <tr><th>Content standard</th><td colSpan="5">{standards.map((item) => <div key={item.code}><strong>{item.code}</strong> {item.description}</div>)}</td></tr>
          )}
          {indicators.length > 0 && (
            <tr>
              <th>Indicator</th><td colSpan="3">{indicators.map((item) => <div key={item.code}><strong>{item.code}</strong> {item.description}</div>)}</td>
              <th>Lesson</th><td>{index + 1} of {total}</td>
            </tr>
          )}
          {toTextList(lesson.performance_indicators).length > 0 && (
            <tr><th>Performance indicator</th><td colSpan="5"><ul className="weekly-learner-plain-list">{toTextList(lesson.performance_indicators).map((item) => <li key={item}>{item}</li>)}</ul></td></tr>
          )}
          {competencies.length > 0 && (
            <tr><th>Core competencies</th><td colSpan="5">{competencies.join(', ')}</td></tr>
          )}
          {Array.isArray(lesson.indicator_coverage) && lesson.indicator_coverage.length > 0 && (
            <tr>
              <th>Performance indicator coverage</th>
              <td colSpan="5">
                <ul className="weekly-learner-plain-list">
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
            <th>References</th>
            <td colSpan="5">
              <ApaReferenceText
                referenceApa={lesson.reference_apa || metadata.reference_apa}
                fallbackText={lesson.reference || metadata.reference || ''}
                meta={metadata}
              />
            </td>
          </tr>
        </tbody>
      </table>
      </div>
      <div className="plan-table-scroll" role="region" aria-label={`Lesson ${index + 1} teaching and learner activities`} tabIndex={0}>
      <p className="plan-table-scroll-hint">Swipe horizontally to view all columns. Drag a header separator to resize columns.</p>
      <table className="ges-table ges-activities-table weekly-learner-activities-table">
        <ActivityColumnGroup columnWidths={columnWidths} />
        <thead>
          <tr>
            <th>Phase / Duration<ColumnResizeHandle columnIndex={0} columnName="phase and duration" columnWidths={columnWidths} setColumnWidths={setColumnWidths} /></th>
            <th>Teacher Activities<ColumnResizeHandle columnIndex={1} columnName="teacher activities" columnWidths={columnWidths} setColumnWidths={setColumnWidths} /></th>
            <th>Learner Activities<ColumnResizeHandle columnIndex={2} columnName="learner activities" columnWidths={columnWidths} setColumnWidths={setColumnWidths} /></th>
            <th>Resources</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => {
            const mainActivityCount = rows.filter((item) => item.type === 'activity').length;
            const isFirstMainActivity = row.type === 'activity'
              && rows.slice(0, rowIndex).every((item) => item.type !== 'activity');
            return (
              <tr key={`${row.type}-${rowIndex}`}>
                {row.type === 'activity'
                  ? isFirstMainActivity && <th className="weekly-learner-phase-cell" rowSpan={mainActivityCount}><strong>PHASE 2: MAIN PHASE</strong></th>
                  : <th className="weekly-learner-phase-cell">
                    <strong>{row.label}</strong>
                    {row.type !== 'exercise' && (
                    <EditableDuration
                      editor={editor}
                      path={row.type === 'starter'
                        ? `${lessonPath}.phases.phase_1_starter.duration`
                        : row.type === 'reflection'
                          ? `${lessonPath}.phases.phase_3_reflection.duration`
                          : `${lessonPath}.phases.phase_2_main_activities[${toList(lesson.phases?.phase_2_main_activities).indexOf(row.phase)}].duration`}
                      label={`Lesson ${index + 1} ${row.label} duration`}
                      fallback={row.phase.duration || ''}
                    />
                    )}
                  </th>}
                {row.type === 'exercise' ? (
                  <td colSpan={2}><LearnerPhaseContent lesson={lesson} index={index} lessonPath={lessonPath} row={row} editor={editor} /></td>
                ) : (
                  <>
                    <td><TeacherPhaseContent lesson={lesson} index={index} lessonPath={lessonPath} row={row} editor={editor} /></td>
                    <td><LearnerPhaseContent lesson={lesson} index={index} lessonPath={lessonPath} row={row} editor={editor} /></td>
                  </>
                )}
                {rowIndex === 0 && (
                  <td rowSpan={rows.length} className="weekly-learner-resources">
                    <ul className="weekly-learner-plain-list">{toTextList(lesson.teaching_learning_materials).map((item) => <li key={item}>{item}</li>)}</ul>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
      <div className="learner-delivery-section weekly-learner-delivery-section">
        <h3 className="doc-section-heading">DETAILED LEARNER NOTES — LESSON {index + 1}</h3>
        <div className="learner-notes-sheet">
          <BoardNote
            editor={editor}
            path={`${lessonPath}.phases.detailed_student_notes`}
            label={`Lesson ${index + 1} learner notes`}
          />
        </div>
      </div>
    </>
  );
}

export function DetailedWeeklyLearnerPlan({ lessons, lessonCollection, editor, metadata, overview, classSize }) {
  const { columnWidths, setColumnWidths } = useActivityColumnWidths();
  return lessons.map((lesson, index) => {
    const lessonPath = `${lessonCollection}[${index}]`;
    const rows = phaseRowsFor(lesson);
    return (
      <section className="weekly-learner-detail-sheet" key={lesson.day_number || index}>
        <LessonDetails
          lesson={lesson}
          index={index}
          total={lessons.length}
          lessonPath={lessonPath}
          editor={editor}
          metadata={metadata}
          overview={overview}
          classSize={classSize}
          rows={rows}
          columnWidths={columnWidths}
          setColumnWidths={setColumnWidths}
        />
      </section>
    );
  });
}

export function ConsolidatedWeeklyLearnerPlan({ lessons, lessonCollection, editor, metadata }) {
  const { columnWidths, setColumnWidths } = useActivityColumnWidths();
  return (
    <section className="weekly-learner-consolidated">
      <div className="weekly-learner-consolidated-heading">
        <h3>Consolidated weekly lesson plan</h3>
        <p>Teacher guidance, learner activities, time, and resources together in one continuous view.</p>
      </div>
      <div className="plan-table-scroll" role="region" aria-label="Consolidated weekly lesson plan" tabIndex={0}>
        <p className="plan-table-scroll-hint">Swipe horizontally to view all columns. Drag a header separator to resize columns.</p>
        <table className="ges-table weekly-learner-consolidated-table">
          <ActivityColumnGroup columnWidths={columnWidths} />
          <thead>
            <tr>
              <th>Phase / Duration<ColumnResizeHandle columnIndex={0} columnName="phase and duration" columnWidths={columnWidths} setColumnWidths={setColumnWidths} /></th>
              <th>Teacher Activities<ColumnResizeHandle columnIndex={1} columnName="teacher activities" columnWidths={columnWidths} setColumnWidths={setColumnWidths} /></th>
              <th>Learner Activities<ColumnResizeHandle columnIndex={2} columnName="learner activities" columnWidths={columnWidths} setColumnWidths={setColumnWidths} /></th>
              <th>Resources</th>
            </tr>
          </thead>
          <tbody>
            {lessons.map((lesson, index) => {
              const lessonPath = `${lessonCollection}[${index}]`;
              const rows = phaseRowsFor(lesson);
              const mainActivityCount = rows.filter((item) => item.type === 'activity').length;
              return (
                <React.Fragment key={lesson.day_number || index}>
                  <tr className="weekly-learner-consolidated-title">
                    <th colSpan="4">
                      <strong>Lesson {index + 1}: {lesson.title || lesson.focus || 'Learning session'}</strong>
                      <span>{lesson.weekday || 'Day not assigned'} · {lesson.planned_duration_minutes || lesson.duration || '—'} minutes</span>
                      <small>{(lesson.indicator_codes || []).map((code) => {
                        const indicator = (metadata.indicators || []).find((item) => item.code === code);
                        return indicator ? `${code} ${indicator.description}` : code;
                      }).join(' · ')}</small>
                    </th>
                  </tr>
                  {rows.map((row, rowIndex) => (
                    <tr key={`${row.type}-${rowIndex}`}>
                      {row.type === 'activity'
                        ? rows.slice(0, rowIndex).every((item) => item.type !== 'activity')
                          && <th className="weekly-learner-phase-cell" rowSpan={mainActivityCount}><strong>PHASE 2: MAIN PHASE</strong></th>
                        : <th className="weekly-learner-phase-cell">
                          <strong>{row.label}</strong>
                          {row.type !== 'exercise' && <EditableDuration
                          editor={editor}
                          path={row.type === 'starter'
                            ? `${lessonPath}.phases.phase_1_starter.duration`
                            : row.type === 'reflection'
                              ? `${lessonPath}.phases.phase_3_reflection.duration`
                              : `${lessonPath}.phases.phase_2_main_activities[${toList(lesson.phases?.phase_2_main_activities).indexOf(row.phase)}].duration`}
                          label={`Lesson ${index + 1} ${row.label} duration`}
                          fallback={row.phase.duration || ''}
                        />}
                        </th>}
                      {row.type === 'exercise' ? (
                        <td colSpan={2}><LearnerPhaseContent lesson={lesson} index={index} lessonPath={lessonPath} row={row} editor={editor} /></td>
                      ) : (
                        <>
                          <td><TeacherPhaseContent lesson={lesson} index={index} lessonPath={lessonPath} row={row} editor={editor} /></td>
                          <td><LearnerPhaseContent lesson={lesson} index={index} lessonPath={lessonPath} row={row} editor={editor} /></td>
                        </>
                      )}
                      {rowIndex === 0 && <td rowSpan={rows.length} className="weekly-learner-resources"><ul className="weekly-learner-plain-list">{toTextList(lesson.teaching_learning_materials).map((item) => <li key={item}>{item}</li>)}</ul></td>}
                    </tr>
                  ))}
                  <tr className="weekly-learner-notes-row">
                    <td colSpan={4}>
                      <h3 className="doc-section-heading">DETAILED LEARNER NOTES — LESSON {index + 1}</h3>
                      <div className="learner-notes-sheet">
                        <BoardNote
                          editor={editor}
                          path={`${lessonPath}.phases.detailed_student_notes`}
                          label={`Lesson ${index + 1} learner notes`}
                        />
                      </div>
                    </td>
                  </tr>
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
