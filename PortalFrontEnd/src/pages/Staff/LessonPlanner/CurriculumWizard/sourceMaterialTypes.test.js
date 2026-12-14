import assert from 'node:assert/strict';
import test from 'node:test';
import { getSourceMaterialTypes } from './sourceMaterialTypes.js';

const valuesFor = (subject, options) => (
  getSourceMaterialTypes(subject, options).map((type) => type.value)
);

test('English Language receives literary source types', () => {
  const types = valuesFor('English Language');
  assert.ok(types.includes('poem'));
  assert.ok(types.includes('story'));
  assert.ok(types.includes('passage'));
  assert.ok(!types.includes('map'));
});

test('Science receives practical and visual source types', () => {
  const types = valuesFor('Science');
  assert.ok(types.includes('apparatus'));
  assert.ok(types.includes('diagram'));
  assert.ok(!types.includes('poem'));
});

test('poetry-dependent context restricts selection to a poem', () => {
  assert.deepEqual(valuesFor('Science', { poetryContext: true }), ['poem']);
});

test('unclassified subjects retain the complete source-type list', () => {
  const types = valuesFor('A new curriculum subject');
  assert.ok(types.includes('poem'));
  assert.ok(types.includes('map'));
  assert.ok(types.includes('apparatus'));
  assert.ok(types.includes('other'));
});
