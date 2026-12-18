import { API_BASE_URL } from '../../api/config';
import { getPublicQuestionVisitorId } from '../../utils/publicQuestionAnalytics';
import { isValidLessonEntry } from './learnerLessonStorage';
import { LearnerRequestError, readLearnerResponse } from './learnerRequest';

export const LEARNER_GOALS = [
  ['understand', 'Learn something new'], ['practice', 'Practice questions'],
  ['exam', 'Get ready for a test'], ['improve', 'Get better at a subject'],
];
export const LEARNER_FAMILIARITY = [
  ['new', "I'm new to this"], ['some', 'I know a little'],
  ['comfortable', 'I know a lot'], ['unsure', "I'm not sure"],
];

export function lessonPayload(choices, focusQuestion = '') {
  return {
    source: choices.source, goal: choices.goal, familiarity: choices.familiarity, visitor_id: getPublicQuestionVisitorId(),
    ...(choices.source === 'student'
      ? { topic: choices.topic, class_level: choices.level }
      : { indicator: choices.indicatorId }),
    ...(focusQuestion ? { focus_question: focusQuestion } : {}),
  };
}

export async function requestObjectiveLesson(choices, focusQuestion, objectives, objectiveIndex, seriesId, signal) {
  const response = await fetch(`${API_BASE_URL}/ai-coach/question-generator/public/learner-lesson/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...lessonPayload(choices, focusQuestion), objectives: [objectives[objectiveIndex]] }), signal,
  });
  const data = await readLearnerResponse(response, 'Could not prepare your lesson. Please try again.',
    'Check that your objective is short and contains no links or contact details.');
  if (!data.lesson || !data.generation_id || !data.visitor_id) throw new LearnerRequestError('The lesson was incomplete. Please try again.');
  const entry = {
    id: String(data.generation_id), generationId: data.generation_id, visitorId: data.visitor_id,
    seriesId: seriesId || String(data.generation_id), objectiveIndex, focusQuestion,
    lesson: data.lesson, choices, objectives, createdAt: new Date().toISOString(), progress: { step: 0, answers: {} },
  };
  if (!isValidLessonEntry(entry)) throw new LearnerRequestError('The lesson was incomplete. Please try again.');
  return entry;
}
