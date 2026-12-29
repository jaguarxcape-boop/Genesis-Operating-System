import test from 'node:test';
import assert from 'node:assert/strict';

import {
  compileStreamBlocksToLessonPreview,
  compileStreamBlocksToOutlinePreview,
} from './lessonStreamAdapter.js';

test('compileStreamBlocksToLessonPreview progressively builds Starter, Main, Notes, Exercises, and Reflection', () => {
  const blocks = [
    { slot_id: 'materials', kind: 'materials', text: '- Flashcards\n- Chalkboard', closed: true },
    { slot_id: 'starter_teacher', kind: 'starter_teacher', attrs: { duration: '10' }, text: '1. Show diagram of housefly.', closed: true },
    { slot_id: 'starter_learner', kind: 'starter_learner', text: '1. Discuss breeding sites in pairs.', closed: true },
    {
      slot_id: 'activity_teacher:1',
      kind: 'activity_teacher',
      attrs: { index: '1', title: 'Sequence stages', duration: '25', competencies: 'Critical Thinking and Problem Solving (CP)' },
      text: '1. Distribute stage cards.',
      closed: true,
    },
    { slot_id: 'activity_learner:1', kind: 'activity_learner', text: '1. Arrange egg, larva, pupa, adult.', closed: true },
    { slot_id: 'board_notes', kind: 'board_notes', attrs: { title: 'Housefly Stages' }, text: '- Egg hatches into larva.', closed: true },
    { slot_id: 'exercises', kind: 'exercises', text: '1. List all four stages.\n2. Name the resting stage.', closed: true },
    { slot_id: 'reflection_plenary', kind: 'reflection_plenary', attrs: { duration: '10' }, text: 'Review stages together.', closed: false },
  ];

  const preview = compileStreamBlocksToLessonPreview(blocks);
  assert.equal(preview.activePhase, 'phase_3_reflection');
  assert.equal(preview.activeSlotId, 'reflection_plenary');
  assert.match(preview.activeLabel, /Reflection/i);

  const { phases, teaching_learning_materials: tlms } = preview.partialLesson;
  assert.deepEqual(tlms, ['Flashcards', 'Chalkboard']);
  assert.equal(phases.phase_1_starter.duration, '10 mins');
  assert.equal(phases.phase_1_starter.teacher_activities, '1. Show diagram of housefly.');
  assert.equal(phases.phase_2_main_activities.length, 1);
  assert.equal(phases.phase_2_main_activities[0].title, 'Sequence stages');
  assert.equal(phases.phase_2_main_activities[0].duration, '25 mins');
  assert.equal(phases.class_exercises.length, 2);
  assert.match(phases.detailed_student_notes, /Housefly Stages/);
  assert.equal(phases.phase_3_reflection.summary_plenary, 'Review stages together.');
});

test('compileStreamBlocksToLessonPreview preserves untouched phases during a single-phase retry', () => {
  const baseLesson = {
    phases: {
      phase_1_starter: {
        duration: '10 mins',
        teacher_activities: 'Existing starter teacher',
        learner_activities: 'Existing starter learner',
      },
    },
  };
  const blocks = [
    { slot_id: 'reflection_plenary', kind: 'reflection_plenary', attrs: { duration: '10' }, text: 'Streaming new reflection…', closed: false },
  ];
  const preview = compileStreamBlocksToLessonPreview(blocks, baseLesson);
  assert.equal(preview.partialLesson.phases.phase_1_starter.teacher_activities, 'Existing starter teacher');
  assert.equal(preview.partialLesson.phases.phase_3_reflection.summary_plenary, 'Streaming new reflection…');
});

test('compileStreamBlocksToOutlinePreview parses live outline cards progressively', () => {
  const blocks = [
    { slot_id: 'outline_title', kind: 'outline_title', text: 'Housefly Life Cycle', closed: true },
    { slot_id: 'outline_rationale', kind: 'outline_rationale', text: 'Two lessons allow guided observation and application.', closed: true },
    {
      slot_id: 'outline_lesson:1',
      kind: 'outline_lesson',
      attrs: { day: '1', title: 'Lesson 1: Stages', codes: 'B7.2.2.1.1' },
      text: 'Focus: Sequence the four stages.\nOutcome [PI1] (B7.2.2.1.1): Learners can describe the four stages.',
      closed: false,
    },
  ];
  const preview = compileStreamBlocksToOutlinePreview(blocks);
  assert.equal(preview.title, 'Housefly Life Cycle');
  assert.equal(preview.lessons.length, 1);
  assert.equal(preview.lessons[0].title, 'Lesson 1: Stages');
  assert.deepEqual(preview.lessons[0].outcomes, ['Learners can describe the four stages.']);
  assert.equal(preview.lessons[0].closed, false);
});
