import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildDiverseIndicatorPreview,
  getQuickSubjectSuggestions,
} from './curriculumSearchPreview.js';

function makeIndicators(subject, level, count, startId = 1) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `${subject}-${level}-${startId + idx}`,
    code: `${subject.slice(0, 3).toUpperCase()}.${level}.${idx + 1}`,
    subject,
    level,
    description: `${subject} indicator ${idx + 1}`,
  }));
}

test('buildDiverseIndicatorPreview prevents single-subject alphabetical dominance', () => {
  const pool = [
    ...makeIndicators('Additional Mathematics', 'SHS 1', 40),
    ...makeIndicators('Science', 'Basic 5', 10),
    ...makeIndicators('English Language', 'JHS 1', 10),
    ...makeIndicators('Mathematics', 'Basic 4', 10),
    ...makeIndicators('Social Studies', 'JHS 2', 10),
    ...makeIndicators('Creative Arts', 'Basic 3', 10),
  ];

  const preview = buildDiverseIndicatorPreview(pool, 24);
  assert.equal(preview.length, 24);

  const uniqueSubjects = new Set(preview.map((item) => item.subject));
  assert.equal(uniqueSubjects.size, 6);

  // First 6 results should each represent a distinct subject, starting with core subjects
  const firstSixSubjects = preview.slice(0, 6).map((item) => item.subject);
  assert.equal(new Set(firstSixSubjects).size, 6);
  assert.notEqual(firstSixSubjects[0], 'Additional Mathematics');
  assert.equal(firstSixSubjects[0], 'Science');
});

test('buildDiverseIndicatorPreview spreads across levels when filtered to one subject', () => {
  const pool = [
    ...makeIndicators('Mathematics', 'Basic 1', 12),
    ...makeIndicators('Mathematics', 'JHS 1', 12),
    ...makeIndicators('Mathematics', 'SHS 1', 12),
  ];

  const preview = buildDiverseIndicatorPreview(pool, 9);
  assert.equal(preview.length, 9);
  const firstThreeLevels = preview.slice(0, 3).map((item) => item.level);
  assert.deepEqual(firstThreeLevels, ['Basic 1', 'JHS 1', 'SHS 1']);
});

test('buildDiverseIndicatorPreview handles empty and short pools safely', () => {
  assert.deepEqual(buildDiverseIndicatorPreview([], 24), []);
  assert.deepEqual(buildDiverseIndicatorPreview(null, 24), []);
  const small = makeIndicators('Biology', 'SHS 2', 3);
  assert.equal(buildDiverseIndicatorPreview(small, 24).length, 3);
});

test('getQuickSubjectSuggestions prioritizes recognizable core subjects ahead of alphabetical tail', () => {
  const subjects = [
    'Additional Mathematics',
    'Agricultural Science',
    'Biology',
    'Computing',
    'Creative Arts',
    'English Language',
    'Ghanaian Language',
    'Mathematics',
    'Religious and Moral Education',
    'Science',
    'Social Studies',
  ];

  const chips = getQuickSubjectSuggestions(subjects, 6);
  assert.deepEqual(chips, [
    'Science',
    'English Language',
    'Mathematics',
    'Social Studies',
    'Computing',
    'Religious and Moral Education',
  ]);
});
