import assert from 'node:assert/strict';
import test from 'node:test';
import { getTopicSuggestions } from './topicSuggestions.js';

test('suggests Venn diagrams when learner types Ben Diagram', () => {
  const { didYouMean, suggestions } = getTopicSuggestions('Ben Diagram', { level: 'Basic 3' });
  assert.equal(didYouMean?.label, 'Venn diagrams');
  assert.ok(Array.isArray(suggestions));
});

test('prioritizes class-matched curriculum indicators in suggestions', () => {
  const indicators = [
    { id: 1, description: 'Add and subtract like fractions', level: 'Basic 4', subject: 'Mathematics' },
    { id: 2, description: 'Multiply improper fractions', level: 'JHS 1', subject: 'Mathematics' },
  ];
  const { suggestions } = getTopicSuggestions('frac', { level: 'Basic 4', indicators });
  assert.ok(suggestions.length > 0);
  assert.equal(suggestions[0].label, 'Add and subtract like fractions');
});

test('returns empty suggestions for very short input or exact match without didYouMean', () => {
  assert.deepEqual(getTopicSuggestions('a'), { didYouMean: null, suggestions: [] });
  const exact = getTopicSuggestions('Fractions');
  assert.equal(exact.didYouMean, null);
});
