import assert from 'node:assert/strict';
import test from 'node:test';
import { getKidTopicTitle } from './kidTopicTitles.js';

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

test('uses flagged short title overrides for long curriculum sentences', () => {
  assert.equal(
    getKidTopicTitle({
      description: 'Identify networking devices (router, switch, modem, network interface card) and their uses',
    }),
    'Networking devices',
  );
  assert.equal(
    getKidTopicTitle({
      description: 'Model numbers up to 1,000,000 using graph sheets and multi-base blocks',
    }),
    'Big numbers up to 1,000,000',
  );
});

test('falls back to first 6 words with ellipsis when no short title exists', () => {
  assert.equal(
    getKidTopicTitle({
      description: 'Demonstrate understanding of the different sources of water in the community',
    }),
    'Demonstrate understanding of the different sources…',
  );
});
