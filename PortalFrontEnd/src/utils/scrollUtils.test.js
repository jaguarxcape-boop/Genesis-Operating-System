import assert from 'node:assert/strict';
import test from 'node:test';
import { focusWithScroll, getScrollBehavior, scrollComponentIntoView } from './scrollUtils.js';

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

test('scrollComponentIntoView scrolls clipped sections into view and skips already-visible ones', () => {
  const previousWindow = globalThis.window;
  const scrollCalls = [];
  const focusCalls = [];
  globalThis.window = {
    innerHeight: 640,
    scrollY: 120,
    matchMedia: () => ({ matches: false }),
    scrollTo: (options) => scrollCalls.push(options),
  };
  try {
    scrollComponentIntoView({
      getBoundingClientRect: () => ({ top: 40, bottom: 480 }),
      focus: (options) => focusCalls.push(['container', options]),
    });
    assert.equal(scrollCalls.length, 0);
    assert.deepEqual(focusCalls, [['container', { preventScroll: true }]]);

    scrollComponentIntoView({
      getBoundingClientRect: () => ({ top: 260, bottom: 720 }),
      focus: () => {},
    }, {
      focusElement: { focus: (options) => focusCalls.push(['child', options]) },
    });
    assert.deepEqual(scrollCalls, [{ top: 364, behavior: 'smooth' }]);
    assert.deepEqual(focusCalls[1], ['child', { preventScroll: true }]);
  } finally {
    globalThis.window = previousWindow;
  }
});
