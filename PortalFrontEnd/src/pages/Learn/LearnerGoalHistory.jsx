import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, Clock3, RotateCcw } from 'lucide-react';
import { readLessons } from './learnerLessonStorage';
import { GOAL_STATUS, readGoalHistory } from './learnerGoalHistory';
import LearnerNotice from './LearnerNotice';
import './LearnerPractice.css';

const STATUS_SECTIONS = [
  { id: GOAL_STATUS.FINISHED, title: 'Finished', description: 'Goals you have completed.' },
  { id: GOAL_STATUS.STARTED, title: 'Started', description: 'Goals you have begun.' },
  { id: GOAL_STATUS.HALFWAY, title: 'Halfway', description: 'Goals where you have made it at least halfway.' },
];

const GOAL_LABELS = {
  understand: 'Learn a new idea',
  practice: 'Try quiz questions',
  exam: 'Test myself',
  improve: 'Fix tricky spots',
};

function getProgress(record) {
  const percentage = Math.round(record.progress * 100);
  return `${percentage}% complete`;
}

function getStartedDate(record) {
  const date = new Date(record.startedAt);
  return Number.isNaN(date.getTime()) ? 'Attempt saved' : `Started ${date.toLocaleDateString()}`;
}

export default function LearnerGoalHistory({ onClose, onOpen }) {
  const [saved] = useState(() => {
    let records = [];
    let lessons = [];
    const errors = [];
    try {
      records = readGoalHistory(window.localStorage);
    } catch (error) {
      console.error('Could not read learner goal history.', error);
      errors.push('Saved goal history could not be read. It has not been deleted.');
    }
    try {
      lessons = readLessons(window.localStorage);
    } catch (error) {
      console.error('Could not read saved lessons for learner goal history.', error);
      errors.push('Saved lessons could not be read. Their history entries are still shown.');
    }
    return { records, lessons, error: errors.join(' ') };
  });
  const grouped = useMemo(() => STATUS_SECTIONS.map((status) => {
    const bySubject = new Map();
    saved.records.filter((record) => record.status === status.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .forEach((record) => {
        const subject = record.subject || 'My topics';
        if (!bySubject.has(subject)) bySubject.set(subject, []);
        bySubject.get(subject).push(record);
      });
    return { ...status, subjects: [...bySubject.entries()] };
  }), [saved.records]);

  return (
    <section className="learner-practice" aria-labelledby="learner-goal-history-title">
      <div className="learner-layout"><div className="learner-main">
        <header className="learner-practice-header learner-goal-history-header">
          <p className="learner-practice-kicker"><Clock3 size={16} aria-hidden="true" /> Your learning</p>
          <h1 id="learner-goal-history-title" tabIndex={-1}>My learning progress</h1>
          <p>Your learning attempts are saved on this device and grouped by progress and subject.</p>
          <button type="button" className="learner-back-link" onClick={onClose}><ArrowLeft size={17} aria-hidden="true" /> Back to learning</button>
        </header>
        {saved.error && <LearnerNotice type="warning" role="alert">{saved.error}</LearnerNotice>}
        {!saved.records.length ? (
          <div className="learner-practice-card learner-goal-history-empty">
            <span className="learner-goal-history-empty-icon"><BookOpen size={24} aria-hidden="true" /></span>
            <h2>Your learning history will appear here</h2>
            <p>Start a goal and you can return here to continue it or review what you have completed.</p>
            <button type="button" className="learner-practice-primary" onClick={onClose}>Choose a learning goal <ArrowRight size={18} aria-hidden="true" /></button>
          </div>
        ) : grouped.map((status) => (
          <section className="learner-goal-status-section" key={status.id} aria-labelledby={`goal-status-${status.id}`}>
            <div className="learner-goal-status-heading">
              <div><h2 id={`goal-status-${status.id}`}>{status.title}</h2><p>{status.description}</p></div>
              <span>{status.subjects.reduce((count, [, records]) => count + records.length, 0)}</span>
            </div>
            {status.subjects.length === 0 ? <p className="learner-goal-empty-status">No goals here yet.</p> : status.subjects.map(([subject, records]) => (
              <section className="learner-goal-subject-group" key={subject} aria-label={`${subject} ${status.title.toLowerCase()} goals`}>
                <h3>{subject}</h3>
                <div className="learner-goal-attempt-list">
                  {records.map((record) => {
                    const lesson = record.activity === 'lesson'
                      ? saved.lessons.filter((item) => (item.attemptId || item.choices?.attemptId) === record.id)
                        .sort((a, b) => (b.objectiveIndex || 0) - (a.objectiveIndex || 0))[0]
                      : null;
                    const canOpen = Boolean(record.session || lesson || record.choices);
                    return (
                      <article className="learner-goal-attempt" key={record.id}>
                        <div className="learner-goal-attempt-main">
                          <span className={`learner-goal-status-icon is-${record.status}`} aria-hidden="true">
                            {record.status === GOAL_STATUS.FINISHED ? <Check size={17} /> : record.status === GOAL_STATUS.HALFWAY ? <RotateCcw size={17} /> : <Clock3 size={17} />}
                          </span>
                          <div><h4>{record.topic}</h4><p>{GOAL_LABELS[record.goal] || 'Learning goal'} · {record.level} · {getStartedDate(record)}</p></div>
                        </div>
                        <div className="learner-goal-attempt-action">
                          <span>{getProgress(record)}</span>
                          <button type="button" className="learner-practice-secondary" disabled={!canOpen}
                            aria-label={`${record.status === GOAL_STATUS.FINISHED ? 'Review' : 'Continue'} ${record.topic}`}
                            onClick={() => onOpen(record, lesson)}>
                            {record.status === GOAL_STATUS.FINISHED ? 'Review' : 'Continue'} <ArrowRight size={17} aria-hidden="true" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </section>
        ))}
        <p className="learner-goal-history-privacy">History is stored only in this browser. Anyone who uses this device may be able to see it.</p>
      </div><aside className="learner-aside"><div className="learner-goal-history-tip"><BookOpen size={20} aria-hidden="true" /><strong>Keep learning at your pace</strong><p>Started and halfway goals stay here so you can pick them up later.</p></div></aside></div>
    </section>
  );
}
