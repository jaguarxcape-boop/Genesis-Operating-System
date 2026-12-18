export const LESSONS_KEY = 'genesis_learner_lessons_v1';
export const LESSON_DRAFT_KEY = 'genesis_learner_lesson_draft_v1';

function validDraft(draft) {
  return Boolean(draft && draft.choices && ['student', 'curriculum'].includes(draft.choices.source)
    && typeof draft.choices.topic === 'string' && draft.choices.topic.trim()
    && typeof draft.choices.level === 'string' && draft.choices.level.trim()
    && typeof draft.choices.goal === 'string' && typeof draft.choices.familiarity === 'string'
    && (draft.choices.source !== 'curriculum' || draft.choices.indicatorId != null)
    && typeof draft.focusQuestion === 'string' && Array.isArray(draft.objectives)
    && draft.objectives.length >= 1 && draft.objectives.length <= 5
    && draft.objectives.every((item) => typeof item === 'string' && item.length <= 240));
}

export function readLessonDraft(storage) {
  const raw = storage.getItem(LESSON_DRAFT_KEY);
  if (!raw) return null;
  const draft = JSON.parse(raw);
  if (!validDraft(draft)) {
    throw new Error('Invalid saved objective draft.');
  }
  return draft;
}

export function saveLessonDraft(storage, draft) {
  readLessonDraft(storage);
  if (!validDraft(draft)) throw new Error('Invalid objective draft.');
  storage.setItem(LESSON_DRAFT_KEY, JSON.stringify(draft));
}

export function clearLessonDraft(storage) {
  storage.removeItem(LESSON_DRAFT_KEY);
}

export function isValidLessonEntry(item) {
  const lesson = item?.lesson;
  const text = (value) => typeof value === 'string' && value.trim().length > 0;
  return Boolean(item && text(item.id) && item.generationId && text(item.visitorId)
    && text(item.createdAt) && !Number.isNaN(Date.parse(item.createdAt))
    && item.choices && ['student', 'curriculum'].includes(item.choices.source)
    && text(item.choices.level) && text(item.choices.topic)
    && (item.choices.source !== 'curriculum' || item.choices.indicatorId != null)
    && lesson && text(lesson.title) && text(lesson.objective) && text(lesson.summary)
    && (item.objectives === undefined || (Array.isArray(item.objectives)
      && item.objectives.length >= 1 && item.objectives.length <= 5 && item.objectives.every(text)))
    && ((item.objectiveIndex === undefined && item.seriesId === undefined)
      || (Number.isInteger(item.objectiveIndex) && text(item.seriesId) && Array.isArray(item.objectives)
        && item.objectiveIndex >= 0 && item.objectiveIndex < item.objectives.length
        && item.objectives.every((objective) => objective.length <= 240)
        && text(item.choices.goal) && text(item.choices.familiarity)
        && typeof item.focusQuestion === 'string'))
    && Array.isArray(lesson.sections) && lesson.sections.length >= 2 && lesson.sections.length <= 4
    && lesson.sections.every((section) => section && text(section.title) && text(section.content)
      && text(section.example) && section.check && text(section.check.question) && text(section.check.explanation)
      && section.check.options && ['A', 'B', 'C'].every((key) => text(section.check.options[key]))
      && ['A', 'B', 'C'].includes(section.check.correct_answer))
    && item.progress && Number.isInteger(item.progress.step)
    && item.progress.step >= 0 && item.progress.step <= lesson.sections.length + 1
    && item.progress.answers && typeof item.progress.answers === 'object' && !Array.isArray(item.progress.answers));
}

export function readLessons(storage) {
  const raw = storage.getItem(LESSONS_KEY);
  if (!raw) return [];
  const data = JSON.parse(raw);
  if (!Array.isArray(data) || data.some((item) => !isValidLessonEntry(item))) {
    throw new Error('Invalid saved lessons.');
  }
  return data;
}

export function saveLesson(storage, entry) {
  if (!isValidLessonEntry(entry)) throw new Error('Invalid lesson.');
  const lessons = readLessons(storage);
  const index = lessons.findIndex((item) => item.id === entry.id);
  if (index < 0) lessons.unshift(entry);
  else lessons[index] = entry;
  storage.setItem(LESSONS_KEY, JSON.stringify(lessons));
  return lessons;
}

export function deleteLesson(storage, id) {
  const lessons = readLessons(storage).filter((item) => item.id !== id);
  storage.setItem(LESSONS_KEY, JSON.stringify(lessons));
  return lessons;
}
