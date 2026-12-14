import assert from 'node:assert/strict';
import test from 'node:test';
import { getDocumentScale } from './documentScale.js';

test('fit width preserves the paper width on small phones and does not enlarge it on desktop', () => {
  for (const width of [320, 375, 480]) {
    const result = getDocumentScale('fit-width', width, 700, 'portrait');
    assert.equal(result.paperWidth, 816);
    assert.equal(result.paperWidth * result.scale, width);
  }
  assert.equal(getDocumentScale('fit-width', 1200, 900, 'portrait').scale, 1);
});

test('fit page accounts for the dock and landscape orientation', () => {
  const result = getDocumentScale('fit-page', 800, 500, 'landscape');
  assert.equal(result.paperWidth, 1056);
  assert.equal(result.scale * 816, 404);
  assert.ok(result.scale * result.paperWidth <= 800);
});

test('actual size remains readable and unmeasurable viewports are deferred', () => {
  assert.equal(getDocumentScale('actual-size', 320, 600, 'portrait').scale, 1);
  assert.equal(getDocumentScale('fit-width', 0, 600, 'portrait'), null);
  assert.equal(getDocumentScale('fit-page', 320, 96, 'portrait'), null);
});
