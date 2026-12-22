import test from 'node:test';
import assert from 'node:assert/strict';
import { explainCurriculumCode } from './curriculumCodeHelp.js';

test('explains a full B1-B9 indicator code into level, strand, sub-strand, standard, and indicator', () => {
  const result = explainCurriculumCode('B4.1.3.2.1');
  assert.ok(result);
  assert.equal(result.code, 'B4.1.3.2.1');
  assert.deepEqual(result.breakdown, [
    { token: 'B4', label: 'Level', meaning: 'Basic 4' },
    { token: '1', label: 'Strand', meaning: 'Strand 1' },
    { token: '3', label: 'Sub-Strand', meaning: 'Sub-Strand 3' },
    { token: '2', label: 'Content Standard', meaning: 'Content Standard 2' },
    { token: '1', label: 'Indicator', meaning: 'Indicator 1' },
  ]);
});

test('explains JHS B7-B9 strand and content standard codes', () => {
  const result = explainCurriculumCode('B7.2.1.1');
  assert.ok(result);
  assert.equal(result.breakdown[0].meaning, 'JHS 1 (B7)');
  assert.equal(result.breakdown.length, 4);
});

test('returns null for non-B1-B9 or SHS codes', () => {
  assert.equal(explainCurriculumCode('SHS1.1.1.1'), null);
  assert.equal(explainCurriculumCode(''), null);
  assert.equal(explainCurriculumCode('B4 1.1'), null);
});
