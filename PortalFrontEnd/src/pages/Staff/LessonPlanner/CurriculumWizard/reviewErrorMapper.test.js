import test from 'node:test';
import assert from 'node:assert/strict';

import {
  resolveLessonReviewError,
  suggestPerformanceIndicatorFixClient,
} from './reviewErrorMapper.js';

test('suggestPerformanceIndicatorFixClient rewrites "Learners can be able to" and abstract verbs cleanly', () => {
  assert.equal(
    suggestPerformanceIndicatorFixClient('Learners can be able to identify adjectives in sentences'),
    'Learners can identify adjectives in sentences.',
  );
  assert.equal(
    suggestPerformanceIndicatorFixClient('Learners can understand how plants make food.'),
    'Learners can explain how plants make food.',
  );
  assert.equal(
    suggestPerformanceIndicatorFixClient('Learners can know three parts of a flower.'),
    'Learners can state three parts of a flower.',
  );
});

test('resolveLessonReviewError maps structured performance indicator error with conspicuous tap fix', () => {
  const err = {
    status: 400,
    data: {
      error: 'Invalid approved performance indicators for B1.5.5.1.1: Performance indicator 1 ("Learners can be able to identify adjectives in sentences"): “be” is not an approved observable action verb for a lesson outcome.',
      source_field: 'performance_indicators',
      error_code: 'invalid_performance_indicator',
      field_context: {
        indicator_code: 'B1.5.5.1.1',
        item_index: 1,
        item_text: 'Learners can be able to identify adjectives in sentences',
        invalid_verb: 'be',
      },
      suggested_fix: {
        kind: 'replace_performance_indicator',
        indicator_code: 'B1.5.5.1.1',
        item_index: 1,
        original_text: 'Learners can be able to identify adjectives in sentences',
        replacement_text: 'Learners can identify adjectives in sentences.',
        label: 'Approve & apply suggested wording',
      },
    },
  };

  const resolved = resolveLessonReviewError(err, { indicator_codes: ['B1.5.5.1.1'] });
  assert.equal(resolved.sourceField, 'performance_indicators');
  assert.equal(resolved.step, 4);
  assert.equal(resolved.indicatorCode, 'B1.5.5.1.1');
  assert.equal(resolved.itemIndex, 1);
  assert.equal(resolved.actionLabel, 'Edit performance indicator #1');
  assert.equal(resolved.suggestedFix.kind, 'replace_performance_indicator');
  assert.equal(resolved.suggestedFix.previewAfter, 'Learners can identify adjectives in sentences.');
});

test('resolveLessonReviewError maps non-PI fields (teaching_time, class_details, source_material, class_subject)', () => {
  const cap = resolveLessonReviewError({
    status: 400,
    data: {
      error: 'The 9 approved performance indicators require at least 3 lessons, but 2 lessons were requested.',
      source_field: 'teaching_time',
      error_code: 'weekly_lesson_capacity_exceeded',
      secondary_field: 'performance_indicators',
      field_context: { field: 'lesson_count', min_lessons: 3 },
      suggested_fix: { kind: 'set_lesson_count', lesson_count: 3, label: 'Switch to 3 lessons' },
    },
  });
  assert.equal(cap.sourceField, 'teaching_time');
  assert.equal(cap.step, 6);
  assert.equal(cap.suggestedFix.lesson_count, 3);
  assert.equal(cap.secondaryAction.sourceField, 'performance_indicators');
  assert.equal(cap.secondaryAction.step, 4);

  const duration = resolveLessonReviewError({
    status: 400,
    data: {
      error: 'Available minutes per lesson must be between 30 and 120.',
      source_field: 'teaching_time',
      field_context: { field: 'duration_minutes' },
    },
  }, { duration_minutes: 150 });
  assert.equal(duration.sourceField, 'teaching_time');
  assert.equal(duration.step, 6);
  assert.equal(duration.focusSubfield, 'duration_minutes');
  assert.equal(duration.actionLabel, 'Fix lesson duration');
  assert.equal(duration.suggestedFix.kind, 'set_duration');
  assert.equal(duration.suggestedFix.duration_minutes, 120);

  const classSize = resolveLessonReviewError({
    status: 400,
    data: { error: 'Class size must be between 5 and 100 learners.', source_field: 'class_details', field_context: { field: 'class_size' } },
  }, { class_size: 200 });
  assert.equal(classSize.sourceField, 'class_details');
  assert.equal(classSize.step, 6);
  assert.equal(classSize.suggestedFix.class_size, 100);

  const dialect = resolveLessonReviewError({
    status: 400,
    data: { error: 'Select a valid Ghanaian Language variety (Asante Twi, Akuapem Twi, or Fante).', source_field: 'class_subject', field_context: { field: 'language_variant' } },
  });
  assert.equal(dialect.sourceField, 'class_subject');
  assert.equal(dialect.step, 2);
  assert.equal(dialect.focusSubfield, 'language_variant');
  assert.equal(dialect.actionLabel, 'Choose Ghanaian language');

  const source = resolveLessonReviewError({
    status: 400,
    data: { error: 'Add the teacher-provided poem text.', source_field: 'source_material', field_context: { scope: 'teacher_source' } },
  });
  assert.equal(source.sourceField, 'source_material');
  assert.equal(source.step, 4);
  assert.equal(source.suggestedFix.kind, 'set_source_type_poem');

  const studyNotesSource = resolveLessonReviewError({
    status: 400,
    data: { error: 'Upload source material before continuing.', source_field: 'source_material', field_context: { scope: 'teacher_source' } },
  }, null, { isLearnerNotes: true });
  assert.equal(studyNotesSource.sourceField, 'source_material');
  assert.equal(studyNotesSource.step, 7);
});

test('resolveLessonReviewError never falsely highlights fields on transient 429/502/503 errors', () => {
  assert.equal(resolveLessonReviewError({ status: 429, data: { error: 'Rate limit reached.' } }), null);
  assert.equal(resolveLessonReviewError({ status: 503, data: { error: 'AI provider unavailable.' } }), null);
  assert.equal(resolveLessonReviewError({ status: 502, data: { error: 'Bad gateway.' } }), null);
});
