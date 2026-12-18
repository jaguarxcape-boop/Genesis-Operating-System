import assert from 'node:assert/strict';
import test from 'node:test';
import { LESSONS_KEY, LESSON_DRAFT_KEY, clearLessonDraft, deleteLesson, readLessonDraft, readLessons, saveLesson, saveLessonDraft } from './learnerLessonStorage.js';

function memoryStorage() {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  };
}

function entry(id) {
  const section = {
    title: 'Parts', content: 'Equal parts', example: 'One half',
    check: { question: 'Which?', options: { A: '1/2', B: '1/3', C: '1/4' }, correct_answer: 'A', explanation: 'Two parts' },
  };
  return {
    id, generationId: Number(id), visitorId: 'visitor', createdAt: '2026-01-01T00:00:00.000Z',
    choices: { source: 'student', topic: 'Fractions', level: 'Basic 5' },
    lesson: { title: 'Fractions', objective: 'Learn halves', sections: [section, section], summary: 'Equal parts' },
    progress: { step: 0, answers: {} },
  };
}

test('saves multiple lessons, updates progress and deletes only the selected lesson', () => {
  const storage = memoryStorage();
  const first = entry('1');
  saveLesson(storage, first);
  saveLesson(storage, entry('2'));
  saveLesson(storage, { ...first, progress: { step: 1, answers: { 0: { choice: 'A', revealed: true } } } });
  const lessons = readLessons(storage);
  assert.equal(lessons.length, 2);
  assert.equal(lessons.find((item) => item.id === '1').progress.step, 1);
  assert.deepEqual(deleteLesson(storage, '2').map((item) => item.id), ['1']);
});

test('does not overwrite damaged saved data or hide storage failures', () => {
  const storage = memoryStorage();
  storage.setItem(LESSONS_KEY, '{bad');
  assert.throws(() => saveLesson(storage, entry('1')));
  assert.equal(storage.getItem(LESSONS_KEY), '{bad');
  assert.throws(() => saveLesson({ getItem: () => null, setItem: () => { throw new Error('full'); } }, entry('1')), /full/);
});

test('preserves sequential lessons and progress alongside legacy whole lessons', () => {
  const storage = memoryStorage();
  const legacy = { ...entry('1'), objectives: ['Find a half', 'Compare fractions'] };
  const first = {
    ...entry('2'), choices: { ...entry('2').choices, goal: 'understand', familiarity: 'new' },
    objectives: ['Find a half', 'Compare fractions'], seriesId: '2', objectiveIndex: 0, focusQuestion: 'What is a half?',
    progress: { step: 3, answers: { 0: { choice: 'A', revealed: true } } },
  };
  const second = { ...first, id: '3', generationId: 3, objectiveIndex: 1, progress: { step: 1, answers: {} } };
  [legacy, first, second].forEach((item) => saveLesson(storage, item));
  const lessons = readLessons(storage);
  assert.deepEqual(lessons.find((item) => item.id === '1'), legacy);
  assert.deepEqual(lessons.find((item) => item.seriesId === '2' && item.objectiveIndex === 0), first);
  assert.deepEqual(lessons.find((item) => item.seriesId === '2' && item.objectiveIndex === 1), second);
});

test('rejects incomplete or out-of-range sequence metadata', () => {
  const storage = memoryStorage();
  const first = {
    ...entry('1'), choices: { ...entry('1').choices, goal: 'understand', familiarity: 'new' },
    objectives: ['Find a half'], seriesId: '1', objectiveIndex: 0, focusQuestion: '',
  };
  for (const invalid of [
    { ...first, seriesId: undefined }, { ...first, objectiveIndex: 1 },
    { ...first, objectiveIndex: -1 }, { ...first, focusQuestion: undefined },
    { ...first, choices: entry('1').choices },
  ]) assert.throws(() => saveLesson(storage, invalid), /Invalid lesson/);
});

test('preserves editable objective drafts, including unfinished fields, until explicitly cleared', () => {
  const storage = memoryStorage();
  const draft = { choices: { source: 'student', topic: 'Fractions', level: 'Basic 5', goal: 'understand', familiarity: 'new' }, focusQuestion: '', objectives: ['Find one half', ''] };
  saveLessonDraft(storage, draft);
  assert.deepEqual(readLessonDraft(storage), draft);
  clearLessonDraft(storage);
  assert.equal(readLessonDraft(storage), null);
});

test('does not overwrite an unreadable objective draft', () => {
  const storage = memoryStorage();
  storage.setItem(LESSON_DRAFT_KEY, '{bad');
  assert.throws(() => saveLessonDraft(storage, { objectives: ['new'] }));
  assert.equal(storage.getItem(LESSON_DRAFT_KEY), '{bad');
});
