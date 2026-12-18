import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, ChevronDown, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { focusWithScroll } from '../../utils/scrollUtils';
import { LEARNER_FAMILIARITY, LEARNER_GOALS } from './learnerLessonApi';
import { LEARNER_STRINGS } from './learnerStrings';
import LearnerPath from './LearnerPath';
import MathContent from './MathContent';
import useLearnerSpeech from './useLearnerSpeech';

export default function LearnerPreparing({ kind, choices, slow, focusQuestion, objective, objectiveLabel, onStop, onGoalHistory }) {
  const headingRef = useRef(null);
  const [progress, setProgress] = useState(14);
  const [factIndex, setFactIndex] = useState(0);
  const speech = useLearnerSpeech();
  const isPractice = kind === 'practice';
  const title = LEARNER_STRINGS.preparing.titles[kind] || LEARNER_STRINGS.preparing.titles.lesson;
  const lessonDetails = ['topic', 'class', 'goal', 'starting point'];
  if (focusQuestion) lessonDetails.push('selected question');
  if (objective) lessonDetails.push('objective');
  if (choices.source === 'curriculum') lessonDetails.push('curriculum subject');
  const lessonDetailsText = `${lessonDetails.slice(0, -1).join(', ')} and ${lessonDetails.at(-1)}`;

  useLayoutEffect(() => {
    focusWithScroll(headingRef.current);
  }, []);

  useEffect(() => {
    const progressTimer = window.setInterval(() => {
      setProgress((current) => (current >= 92 ? 92 : Math.min(92, current + (current < 60 ? 6 : 2))));
    }, 1000);
    const factTimer = window.setInterval(() => {
      setFactIndex((current) => (current + 1) % LEARNER_STRINGS.funFacts.length);
    }, 6000);
    return () => {
      window.clearInterval(progressTimer);
      window.clearInterval(factTimer);
    };
  }, []);

  const currentFact = LEARNER_STRINGS.funFacts[factIndex];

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
            <p className="learner-preparing-eyebrow">{LEARNER_STRINGS.preparing.eyebrow}</p>
            <h1 id="learner-preparing-title" ref={headingRef} tabIndex={-1}>{title}</h1>
            <p className="learner-preparing-context">{choices.topic}</p>
            <span className="learner-preparing-level">{choices.level}</span>
            <div className="learner-preparing-progress-wrap">
              <progress
                className="learner-preparing-progress"
                aria-label={title}
                value={progress}
                max={100}
              />
            </div>
            <div className="learner-preparing-dots" aria-hidden="true"><span /><span /><span /></div>
            <p className="learner-preparing-status" role="status" aria-live="polite">
              {slow ? LEARNER_STRINGS.preparing.statusSlow : LEARNER_STRINGS.preparing.statusInitial}
            </p>
            <div className="learner-preparing-fact" aria-live="off">
              <strong><Sparkles size={16} aria-hidden="true" /> {LEARNER_STRINGS.preparing.funFactLabel}</strong>
              <p>{currentFact}</p>
            </div>
            <div className="learner-preparing-actions">
              {onGoalHistory && <button type="button" className="learner-practice-secondary" onClick={onGoalHistory}>My learning progress</button>}
              {speech.supported && (
                <button
                  type="button"
                  className="learner-practice-secondary learner-read-aloud-btn"
                  aria-pressed={speech.speaking}
                  onClick={() => {
                    if (speech.speaking) speech.stop();
                    else speech.speak(`${title} ${choices.topic}, ${choices.level}. ${currentFact}`);
                  }}
                >
                  {speech.speaking ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
                  {speech.speaking ? LEARNER_STRINGS.setup.stopReading : LEARNER_STRINGS.setup.readItToMe}
                </button>
              )}
              <button type="button" className="learner-practice-secondary learner-preparing-stop" onClick={() => { speech.stop(); onStop(); }}>
                {LEARNER_STRINGS.preparing.goBack}
              </button>
            </div>
            <details className="learner-preparing-details">
              <summary>{LEARNER_STRINGS.preparing.choicesSummary} <ChevronDown size={17} aria-hidden="true" /></summary>
              <div className="learner-preparing-details-content">
                <dl className="learner-lesson-context">
                  <div><dt>{LEARNER_STRINGS.setup.summaryTopic}</dt><dd>{choices.topic}</dd></div>
                  <div><dt>{LEARNER_STRINGS.setup.classLabel}</dt><dd>{choices.level}</dd></div>
                  <div><dt>Your goal</dt><dd>{LEARNER_GOALS.find(([value]) => value === choices.goal)?.[1]}</dd></div>
                  <div><dt>Your starting point</dt><dd>{LEARNER_FAMILIARITY.find(([value]) => value === choices.familiarity)?.[1]}</dd></div>
                  {focusQuestion && <div><dt>Question to focus on</dt><dd><MathContent>{focusQuestion}</MathContent></dd></div>}
                  {objective && <div><dt>{objectiveLabel || 'Objective for this lesson'}</dt><dd>{objective}</dd></div>}
                </dl>
                <p>{isPractice
                  ? 'Your topic and class are sent to an AI provider to make your questions. An anonymous browser ID is sent to Genesis.'
                  : `Your ${lessonDetailsText} are sent to an AI provider to make your lesson. An anonymous browser ID is sent to Genesis. Your other answers are not sent.`}</p>
              </div>
            </details>
          </div>
        </div>
        <div className="learner-preparing-path"><LearnerPath current={isPractice ? 'practice' : kind === 'objectives' ? 'objectives' : 'lesson'} /></div>
      </div>
    </section>
  );
}
