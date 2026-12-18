import assert from 'node:assert/strict';
import test from 'node:test';
import { formatTopicDescription, getKidTopicTitle } from './kidTopicTitles.js';

test('prefers explicit short field when present on indicator', () => {
  assert.equal(
    getKidTopicTitle({ kidTitle: 'Fractions on a number line', description: 'Compare and order proper fractions with unlike denominators' }),
    'Fractions on a number line',
  );
  assert.equal(
    getKidTopicTitle({ title: 'Water cycle', description: 'Demonstrate how evaporation and condensation happen' }),
    'Water cycle',
  );
});

test('shows full curriculum description without cutting off with ellipsis', () => {
  const full = 'Demonstrate understanding of the different sources of water in the community';
  assert.equal(getKidTopicTitle({ description: full }), full);
});

test('fixes theterm’s display typo without altering surrounding wording', () => {
  assert.equal(
    formatTopicDescription("Describe the meanings of theterm's algorithm, decomposition and abstraction"),
    "Describe the meanings of the term's algorithm, decomposition and abstraction",
  );
});
