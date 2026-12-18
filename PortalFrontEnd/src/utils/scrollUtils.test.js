import assert from 'node:assert/strict';
import test from 'node:test';
import { focusWithScroll, getScrollBehavior } from './scrollUtils.js';

test('focuses immediately and scrolls the target smoothly without forcing an alignment', () => {
  const previousWindow = globalThis.window;
  const calls = [];
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  try {
    focusWithScroll({
      focus: (options) => calls.push(['focus', options]),
      scrollIntoView: (options) => calls.push(['scroll', options]),
    });
    assert.deepEqual(calls, [
      ['focus', { preventScroll: true }],
      ['scroll', { behavior: 'smooth', block: 'nearest', inline: 'nearest' }],
    ]);
  } finally {
    globalThis.window = previousWindow;
  }
});

test('uses immediate scrolling when reduced motion is requested', () => {
  const previousWindow = globalThis.window;
  const calls = [];
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  try {
    assert.equal(getScrollBehavior(), 'auto');
    focusWithScroll({
      focus: (options) => calls.push(['focus', options]),
      scrollIntoView: (options) => calls.push(['scroll', options]),
    }, { block: 'center' });
    assert.deepEqual(calls, [
      ['focus', { preventScroll: true }],
      ['scroll', { behavior: 'auto', block: 'center', inline: 'nearest' }],
    ]);
    assert.doesNotThrow(() => focusWithScroll(null));
  } finally {
    globalThis.window = previousWindow;
  }
});
