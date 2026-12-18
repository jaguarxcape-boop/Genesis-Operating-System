import { useLayoutEffect, useRef } from 'react';
import { BookOpen, ChevronDown, Sparkles } from 'lucide-react';
import { focusWithScroll } from '../../utils/scrollUtils';
import { LEARNER_FAMILIARITY, LEARNER_GOALS } from './learnerLessonApi';
import LearnerPath from './LearnerPath';
import MathContent from './MathContent';

const TITLES = {
  practice: 'Preparing your practice',
  objectives: 'Preparing your objectives',
  lesson: 'Preparing your lesson',
  'next-lesson': 'Preparing your next lesson',
};

export default function LearnerPreparing({ kind, choices, slow, focusQuestion, objective, objectiveLabel, onStop }) {
  const headingRef = useRef(null);
  const isPractice = kind === 'practice';
  const lessonDetails = ['topic', 'class', 'goal', 'starting point'];
  if (focusQuestion) lessonDetails.push('selected question');
  if (objective) lessonDetails.push('objective');
  if (choices.source === 'curriculum') lessonDetails.push('curriculum subject');
  const lessonDetailsText = `${lessonDetails.slice(0, -1).join(', ')} and ${lessonDetails.at(-1)}`;

  useLayoutEffect(() => {
    focusWithScroll(headingRef.current);
  }, []);

  return (
    <section className="learner-practice learner-preparing" aria-labelledby="learner-preparing-title">
      <div className="learner-layout">
        <div className="learner-main">
          <div className="learner-preparing-card">
            <div className="learner-preparing-art" aria-hidden="true">
              <span className="learner-preparing-orbit" />
              <span className="learner-preparing-page learner-preparing-page-back" />
              <span className="learner-preparing-page learner-preparing-page-front"><BookOpen size={37} strokeWidth={1.7} /></span>
              <Sparkles className="learner-preparing-sparkle" size={23} />
            </div>
            <p className="learner-preparing-eyebrow">Your learning space</p>
            <h1 id="learner-preparing-title" ref={headingRef} tabIndex={-1}>{TITLES[kind]}</h1>
            <p className="learner-preparing-context">{choices.topic}</p>
            <span className="learner-preparing-level">{choices.level}</span>
            <div className="learner-preparing-dots" aria-hidden="true"><span /><span /><span /></div>
            <p className="learner-preparing-status" role="status">
              {slow ? 'This is taking longer than expected. You can keep waiting or stop waiting.' : 'This may take a little while.'}
            </p>
            <button type="button" className="learner-practice-secondary learner-preparing-stop" onClick={onStop}>Stop waiting</button>
            <details className="learner-preparing-details">
              <summary>Your choices &amp; privacy <ChevronDown size={17} aria-hidden="true" /></summary>
              <div className="learner-preparing-details-content">
                <dl className="learner-lesson-context">
                  <div><dt>Topic</dt><dd>{choices.topic}</dd></div>
                  <div><dt>Class</dt><dd>{choices.level}</dd></div>
                  <div><dt>Your goal</dt><dd>{LEARNER_GOALS.find(([value]) => value === choices.goal)?.[1]}</dd></div>
                  <div><dt>Your starting point</dt><dd>{LEARNER_FAMILIARITY.find(([value]) => value === choices.familiarity)?.[1]}</dd></div>
                  {focusQuestion && <div><dt>Question to focus on</dt><dd><MathContent>{focusQuestion}</MathContent></dd></div>}
                  {objective && <div><dt>{objectiveLabel || 'Objective for this lesson'}</dt><dd>{objective}</dd></div>}
                </dl>
                <p>{isPractice
                  ? 'Your topic or curriculum indicator is sent for AI generation. An anonymous browser ID is sent to Genesis.'
                  : `Your ${lessonDetailsText} are sent to an AI provider. An anonymous browser ID is sent to Genesis. Your other answers are not sent.`}</p>
              </div>
            </details>
          </div>
        </div>
        <div className="learner-preparing-path"><LearnerPath current={isPractice ? 'practice' : kind === 'objectives' ? 'objectives' : 'lesson'} /></div>
      </div>
    </section>
  );
}
