import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeMathContent } from './sanitizeMathContent.js';

test('repairs JSON-corrupted \\bullet and \\ullet degree expressions', () => {
  assert.equal(
    sanitizeMathContent('A regular polygon has an interior angle of $140^\\ullet$.'),
    'A regular polygon has an interior angle of $140^\\circ$.',
  );
  assert.equal(
    sanitizeMathContent('Angle is $140^\x08ullet$'),
    'Angle is $140^\\circ$',
  );
  assert.equal(
    sanitizeMathContent('Angle is $90^\\bullet$ or $45^o$'),
    'Angle is $90^\\circ$ or $45^\\circ$',
  );
});

test('repairs JSON-corrupted \\frac, \\times, \\theta, \\right escapes', () => {
  assert.equal(
    sanitizeMathContent('$\x0crac{1}{2} \x09imes \x09heta + \x0dight)$'),
    '$\\frac{1}{2} \\times \\theta + \\right)$',
  );
});
