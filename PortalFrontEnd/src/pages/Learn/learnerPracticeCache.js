import { isValidQuestionVisual } from './questionVisual.js';

const CACHE_PREFIX = 'genesis_dev_practice_questions_v1:';

function cacheKey(choices) {
  const topic = choices.source === 'student'
    ? choices.topic.trim().replace(/\s+/g, ' ').toLowerCase()
    : String(choices.indicatorId);
  return CACHE_PREFIX + JSON.stringify([choices.source, topic, choices.level, choices.goal, choices.familiarity]);
}

export function isValidPracticeQuestion(question) {
  const text = (value) => typeof value === 'string' && value.trim();
  return question && text(question.question_text) && text(question.explanation)
    && question.options && typeof question.options === 'object' && !Array.isArray(question.options)
    && Object.values(question.options).every(text)
    && ['A', 'B', 'C', 'D'].every((key) => text(question.options[key]))
    && ['A', 'B', 'C', 'D'].includes(question.correct_answer)
    && (question.visual == null || isValidQuestionVisual(question.visual));
}

export function readPracticeQuestions(storage, choices) {
  const raw = storage.getItem(cacheKey(choices));
  if (!raw) return null;
  const saved = JSON.parse(raw);
  if (!saved || !saved.generationId || !Array.isArray(saved.questions) || !saved.questions.length
    || !saved.questions.every(isValidPracticeQuestion) || !Number.isInteger(saved.requestedCount) || saved.requestedCount < 1) {
    throw new Error('Invalid saved practice questions.');
  }
  return saved;
}

export function saveFirstPracticeQuestions(storage, choices, questions) {
  if (readPracticeQuestions(storage, choices)) return;
  if (!questions.generationId || !Array.isArray(questions.questions) || !questions.questions.length
    || !questions.questions.every(isValidPracticeQuestion) || !Number.isInteger(questions.requestedCount) || questions.requestedCount < 1) {
    throw new Error('Invalid practice questions.');
  }
  storage.setItem(cacheKey(choices), JSON.stringify(questions));
}

