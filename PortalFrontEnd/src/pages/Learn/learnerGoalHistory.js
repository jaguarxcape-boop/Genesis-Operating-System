export const GOAL_HISTORY_KEY = 'genesis_learner_goal_history_v1';

export const GOAL_STATUS = Object.freeze({
  STARTED: 'started',
  HALFWAY: 'halfway',
  FINISHED: 'finished',
});

const GOALS = new Set(['understand', 'practice', 'exam', 'improve']);
const STATUSES = new Set(Object.values(GOAL_STATUS));

function isRecord(record) {
  return Boolean(record && typeof record.id === 'string' && record.id
    && GOALS.has(record.goal) && typeof record.subject === 'string'
    && typeof record.topic === 'string' && typeof record.level === 'string'
    && STATUSES.has(record.status) && typeof record.startedAt === 'string'
    && typeof record.updatedAt === 'string' && Number.isFinite(record.progress)
    && record.progress >= 0 && record.progress <= 1);
}

export function readGoalHistory(storage) {
  const raw = storage.getItem(GOAL_HISTORY_KEY);
  if (!raw) return [];
  const records = JSON.parse(raw);
  if (!Array.isArray(records) || records.some((record) => !isRecord(record))) {
    throw new Error('Invalid saved goal history.');
  }
  return records;
}

export function createGoalAttemptId() {
  return globalThis.crypto?.randomUUID?.()
    || `goal-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function statusFor(progress, finished) {
  if (finished || progress >= 1) return GOAL_STATUS.FINISHED;
  return progress >= 0.5 ? GOAL_STATUS.HALFWAY : GOAL_STATUS.STARTED;
}

export function saveGoalAttempt(storage, attempt) {
  const records = readGoalHistory(storage);
  const previous = records.find((record) => record.id === attempt.id);
  const progress = Math.max(previous?.progress || 0, Math.min(1, Math.max(0, attempt.progress || 0)));
  const record = {
    ...previous,
    ...attempt,
    subject: attempt.subject?.trim() || 'My topics',
    progress,
    status: statusFor(progress, Boolean(attempt.finished) || previous?.status === GOAL_STATUS.FINISHED),
    startedAt: previous?.startedAt || attempt.startedAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  delete record.finished;
  if (!isRecord(record)) throw new Error('Invalid goal attempt.');
  const next = previous
    ? records.map((item) => item.id === record.id ? record : item)
    : [record, ...records];
  storage.setItem(GOAL_HISTORY_KEY, JSON.stringify(next));
  return next;
}

export function updateQuizAttempt(storage, session) {
  if (!session?.attemptId) return readGoalHistory(storage);
  const total = session.questions?.length || 0;
  const progress = total ? Math.min(1, session.index / total) : 0;
  return saveGoalAttempt(storage, {
    id: session.attemptId,
    goal: session.goal,
    subject: session.subject,
    topic: session.topic,
    level: session.level,
    source: session.source,
    activity: 'practice',
    progress,
    finished: total > 0 && session.index >= total,
    session,
  });
}

export function updateLessonAttempt(storage, entry) {
  const attemptId = entry?.attemptId || entry?.choices?.attemptId;
  if (!attemptId) return readGoalHistory(storage);
  const objectives = entry.objectives || [entry.lesson.objective];
  const objectiveIndex = Number.isInteger(entry.objectiveIndex) ? entry.objectiveIndex : 0;
  const stepCount = entry.lesson.sections.length + 1;
  const lessonProgress = Math.min(1, entry.progress.step / stepCount);
  const progress = Math.min(1, (objectiveIndex + lessonProgress) / objectives.length);
  const finished = objectiveIndex >= objectives.length - 1 && entry.progress.step >= stepCount;
  return saveGoalAttempt(storage, {
    id: attemptId,
    goal: entry.choices.goal,
    subject: entry.choices.subject,
    topic: entry.choices.topic,
    level: entry.choices.level,
    source: entry.choices.source,
    activity: 'lesson',
    progress,
    finished,
    lessonSeriesId: entry.seriesId,
  });
}

export function removeGoalAttempt(storage, id) {
  const next = readGoalHistory(storage).filter((record) => record.id !== id);
  storage.setItem(GOAL_HISTORY_KEY, JSON.stringify(next));
  return next;
}
