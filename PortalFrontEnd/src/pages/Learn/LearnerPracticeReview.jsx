import { useId, useRef, useState } from 'react';
import MathContent from './MathContent';
import LearnerNotice from './LearnerNotice';
import QuestionVisual from './QuestionVisual';
import { questionVisualUnavailable } from './questionVisual';
import { filterPracticeAnswers } from './learnerPracticeResults';
import AnswerChallengePanel from './AnswerChallenge/AnswerChallengePanel';

const FILTERS = [
  { id: 'correct', label: 'Correct', heading: 'Correct answers', empty: 'No correct answers yet. Keep practising.' },
  { id: 'missed', label: 'To review', heading: 'Questions to review', empty: 'There are no questions to review.' },
  { id: 'answered', label: 'Answered', heading: 'Answered questions', empty: 'No answered questions are available.' },
];

export default function LearnerPracticeReview({
  results,
  lessonFocus,
  onLessonFocusChange,
  canFocus,
  subject = '',
  classLevel = '',
  generationId = null,
  onChallengeResult,
}) {
  const [filter, setFilter] = useState(null);
  const filterButtons = useRef({});
  const panelId = useId();
  const active = FILTERS.find((item) => item.id === filter);
  const items = active ? filterPracticeAnswers(results, filter) : [];
  const counts = { correct: results.correctCount, missed: results.missed.length, answered: results.answers.length };

  return (
    <div className="learner-results-review">
      <div className="learner-result-stats" aria-label="Choose questions to view">
        {FILTERS.map(({ id, label }) => (
          <button key={id} type="button" ref={(element) => { filterButtons.current[id] = element; }} aria-expanded={filter === id}
            aria-controls={panelId} onClick={() => setFilter(filter === id ? null : id)}>
            <strong>{counts[id]}</strong><span>{label}</span>
          </button>
        ))}
      </div>
      <p className="learner-results-review-hint">Choose a count to see those questions.</p>
      <section id={panelId} className="learner-review-panel" hidden={!active} aria-label={active?.heading}>
        {active && <>
          <div className="learner-review-panel-heading">
            <div><h2>{active.heading}</h2><p>{items.length} {items.length === 1 ? 'question' : 'questions'}</p></div>
            <button type="button" className="learner-link-button" onClick={() => {
              filterButtons.current[filter]?.focus();
              setFilter(null);
            }}>Close</button>
          </div>
          {items.length === 0 ? <p className="learner-review-empty">{active.empty}</p>
            : <div className="learner-practice-review">
              {items.map(({ question, answer, index, correct, overturned }) => {
                const unavailable = questionVisualUnavailable(question);
                const focusUnavailable = Boolean(question.visual) || unavailable;
                const selected = lessonFocus === String(index);
                return (
                  <article className={`learner-practice-review-item${selected ? ' is-selected' : ''}`} key={index}>
                    <p className={`learner-practice-kicker ${correct ? 'is-correct' : 'is-missed'}`}>
                      Question {index + 1} · {overturned ? 'Overturned on challenge' : correct ? 'Correct' : 'Needs another look'}
                    </p>
                    <h3><MathContent>{question.question_text}</MathContent></h3>
                    {unavailable ? <LearnerNotice type="warning">The figure for this saved question is unavailable.</LearnerNotice>
                      : question.visual && <QuestionVisual visual={question.visual} />}
                    <div className="learner-review-answers">
                      <p><strong>Your answer</strong><MathContent>{question.options[answer.choice]}</MathContent></p>
                      <p><strong>Correct answer</strong><MathContent>{question.options[question.correct_answer]}</MathContent></p>
                    </div>
                    <details className="learner-review-explanation">
                      <summary>See explanation</summary>
                      <p><MathContent>{question.explanation}</MathContent></p>
                      {question.answer_visual && <QuestionVisual visual={question.answer_visual} />}
                    </details>
                    {onChallengeResult && !unavailable && (
                      <AnswerChallengePanel
                        key={`${index}-${generationId || 'local'}`}
                        question={question}
                        selectedOption={answer.choice}
                        subject={subject}
                        classLevel={classLevel}
                        indicatorCode={question.indicator_code || ''}
                        generationId={generationId}
                        initialResult={answer.challenge || null}
                        onResult={(challengeResult) => onChallengeResult(index, challengeResult)}
                      />
                    )}
                    {!correct && canFocus && (focusUnavailable
                      ? <small>Questions with figures can’t be used as lesson focus yet.</small>
                      : <button type="button" className="learner-practice-secondary learner-review-focus"
                        aria-pressed={selected} onClick={() => onLessonFocusChange(selected ? '' : String(index))}>
                        {selected ? 'Selected for your lesson' : 'Focus lesson on this question'}
                      </button>)}
                  </article>
                );
              })}
            </div>}
        </>}
      </section>
    </div>
  );
}
