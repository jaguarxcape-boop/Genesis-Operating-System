import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeFrontierScrollTop,
  evaluateScrollTransition,
  findScrollContainer,
  getPreferredScrollBehavior,
  getScrollMetrics,
  resolveScrollTarget,
  scrollContainerTo,
} from './useSmartAutoScroll.js';

function makeFakeElement({
  classNames = [],
  overflowY = 'visible',
  scrollHeight = 500,
  clientHeight = 500,
  scrollTop = 0,
  rectTop = 0,
  rectBottom = 0,
  parentElement = null,
} = {}) {
  const classSet = new Set(classNames);
  const el = {
    classList: {
      contains: (name) => classSet.has(name),
    },
    style: { overflowY },
    scrollHeight,
    clientHeight,
    scrollTop,
    parentElement,
    offsetParent: {},
    getBoundingClientRect: () => ({
      top: rectTop,
      bottom: rectBottom,
      width: 600,
      height: Math.max(0, rectBottom - rectTop),
    }),
  };
  return el;
}

test('findScrollContainer finds Staff Portal .layout-content even before overflow', () => {
  const prevWindow = globalThis.window;
  const fakeWindow = {
    scrollY: 0,
    innerHeight: 900,
    getComputedStyle: (el) => el.style,
  };
  globalThis.window = fakeWindow;

  try {
    const layoutContent = makeFakeElement({
      classNames: ['layout-content'],
      overflowY: 'auto',
      scrollHeight: 700,
      clientHeight: 700, // Not overflowing yet!
    });
    const nonScrollingWrapper = makeFakeElement({
      overflowY: 'auto',
      scrollHeight: 400,
      clientHeight: 400,
      parentElement: layoutContent,
    });
    const anchor = makeFakeElement({
      overflowY: 'visible',
      parentElement: nonScrollingWrapper,
    });

    assert.equal(findScrollContainer(anchor), layoutContent);
  } finally {
    globalThis.window = prevWindow;
  }
});

test('findScrollContainer finds scrollable overflow-y ancestor before falling back to window', () => {
  const prevWindow = globalThis.window;
  const fakeWindow = {
    scrollY: 0,
    innerHeight: 900,
    getComputedStyle: (el) => el.style,
  };
  globalThis.window = fakeWindow;

  try {
    const chatScrollBox = makeFakeElement({
      overflowY: 'auto',
      scrollHeight: 1200,
      clientHeight: 420,
    });
    const messageRow = makeFakeElement({
      overflowY: 'visible',
      parentElement: chatScrollBox,
    });
    const sentinel = makeFakeElement({
      overflowY: 'visible',
      parentElement: messageRow,
    });

    assert.equal(findScrollContainer(sentinel), chatScrollBox);

    // Without any scrollable ancestor or .layout-content, falls back to window (Learn / Public Planner).
    const learnPage = makeFakeElement({ overflowY: 'visible' });
    const learnCard = makeFakeElement({ overflowY: 'hidden', parentElement: learnPage });
    const learnAnchor = makeFakeElement({ overflowY: 'visible', parentElement: learnCard });
    assert.equal(findScrollContainer(learnAnchor), fakeWindow);
  } finally {
    globalThis.window = prevWindow;
  }
});

test('findScrollContainer falls back to document.scrollingElement when window is unavailable', () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const fakeScrollingElement = { scrollTop: 0, scrollHeight: 1800, clientHeight: 800 };
  globalThis.window = undefined;
  globalThis.document = { scrollingElement: fakeScrollingElement };

  try {
    const leaf = makeFakeElement({ overflowY: 'visible' });
    assert.equal(findScrollContainer(leaf), fakeScrollingElement);
    assert.equal(findScrollContainer(null), fakeScrollingElement);
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
  }
});

test('resolveScrollTarget honors an explicit overflow-y:auto containerRef even before overflow', () => {
  const prevWindow = globalThis.window;
  globalThis.window = {
    scrollY: 0,
    innerHeight: 900,
    getComputedStyle: (el) => el.style,
  };

  try {
    const chatContainer = makeFakeElement({
      overflowY: 'auto',
      scrollHeight: 200,
      clientHeight: 400,
    });
    assert.equal(resolveScrollTarget(chatContainer, null), chatContainer);
  } finally {
    globalThis.window = prevWindow;
  }
});

test('computeFrontierScrollTop leaves bottomMargin breathing room in both .layout-content and window', () => {
  // 1) Staff Portal .layout-content offset below a 64px navbar
  const layoutContent = makeFakeElement({
    classNames: ['layout-content'],
    overflowY: 'auto',
    scrollTop: 200,
    clientHeight: 700,
    scrollHeight: 1800,
    rectTop: 64,
    rectBottom: 764,
  });
  const portalAnchor = makeFakeElement({
    rectTop: 780,
    rectBottom: 780,
  });
  const portalMetrics = getScrollMetrics(layoutContent);
  // anchorBottomInContent = 200 + (780 - 64) = 916
  // desired = 916 - (700 - 120) = 336
  assert.equal(computeFrontierScrollTop(portalMetrics, portalAnchor, 120), 336);

  // 2) Window scrolling in Learn Workspace / Public Planner
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const fakeWindow = { scrollY: 300, innerHeight: 800 };
  globalThis.window = fakeWindow;
  globalThis.document = { scrollingElement: { scrollHeight: 2000, clientHeight: 800, scrollTop: 300 } };

  try {
    const windowMetrics = getScrollMetrics(fakeWindow);
    const learnAnchor = makeFakeElement({ rectTop: 850, rectBottom: 850 });
    // anchorBottomInContent = 300 + 850 = 1150; desired = 1150 - (800 - 120) = 470
    assert.equal(computeFrontierScrollTop(windowMetrics, learnAnchor, 120), 470);

    // Without anchorRef, falls back to container maxScrollTop (2000 - 800 = 1200)
    assert.equal(computeFrontierScrollTop(windowMetrics, null, 120), 1200);
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
  }
});

test('evaluateScrollTransition NEVER pauses on DOM height growth when scrollTop stays flat', () => {
  // User is following at frontier 400; new tokens grow frontier to 820 while scrollTop stays 400.
  const state = evaluateScrollTransition({
    currentTop: 400,
    lastTop: 400,
    frontierTop: 820,
    userScrolledUp: false,
    upThreshold: 6,
    relockThreshold: 56,
  });

  assert.equal(state.userScrolledUp, false);
  assert.equal(state.lastTop, 400);
  assert.equal(state.distanceFromFrontier, 420);
});

test('evaluateScrollTransition pauses on active upward scroll (both jump and gradual trackpad) and auto-relocks near frontier', () => {
  // 1) Active upward scroll away from frontier pauses auto-follow
  const paused = evaluateScrollTransition({
    currentTop: 320,
    lastTop: 400,
    frontierTop: 500,
    userScrolledUp: false,
    upThreshold: 6,
    relockThreshold: 56,
  });
  assert.equal(paused.userScrolledUp, true);
  assert.equal(paused.lastTop, 320);

  // 2) Scrolling back down partway (still > 56px from frontier) keeps paused state
  const midway = evaluateScrollTransition({
    currentTop: 410,
    lastTop: paused.lastTop,
    frontierTop: 500,
    userScrolledUp: paused.userScrolledUp,
    upThreshold: 6,
    relockThreshold: 56,
  });
  assert.equal(midway.userScrolledUp, true);
  assert.equal(midway.lastTop, 410);

  // 3) Scrolling within relockThreshold (500 - 452 = 48 <= 56) auto-relocks!
  const relocked = evaluateScrollTransition({
    currentTop: 452,
    lastTop: midway.lastTop,
    frontierTop: 500,
    userScrolledUp: midway.userScrolledUp,
    upThreshold: 6,
    relockThreshold: 56,
  });
  assert.equal(relocked.userScrolledUp, false);
  assert.equal(relocked.lastTop, 452);

  // 4) Gradual 2px trackpad upward scroll while away from frontier accumulates past upThreshold
  let trackpad = { userScrolledUp: false, lastTop: 400 };
  for (const pos of [398, 396, 394, 392]) {
    trackpad = evaluateScrollTransition({
      currentTop: pos,
      lastTop: trackpad.lastTop,
      frontierTop: 520,
      userScrolledUp: trackpad.userScrolledUp,
      upThreshold: 6,
      relockThreshold: 56,
    });
  }
  assert.equal(trackpad.userScrolledUp, true);
  assert.equal(trackpad.lastTop, 392);

  // 5) Small upward nudge near frontier followed by DOM growth does NOT falsely pause
  const nearFrontierNudge = evaluateScrollTransition({
    currentTop: 480,
    lastTop: 500,
    frontierTop: 500,
    userScrolledUp: false,
    upThreshold: 6,
    relockThreshold: 56,
  });
  assert.equal(nearFrontierNudge.userScrolledUp, false);
  assert.equal(nearFrontierNudge.lastTop, 480);

  const afterGrowth = evaluateScrollTransition({
    currentTop: 480,
    lastTop: nearFrontierNudge.lastTop,
    frontierTop: 760,
    userScrolledUp: nearFrontierNudge.userScrolledUp,
    upThreshold: 6,
    relockThreshold: 56,
  });
  assert.equal(afterGrowth.userScrolledUp, false);

  // 6) Smooth downward jumpToLatest from 100 -> 1000 seeded at starting scrollTop (100)
  //    never falsely re-pauses during intermediate smooth-scroll frames.
  let jumpState = { userScrolledUp: false, lastTop: 100 };
  for (const frameTop of [180, 340, 620, 960, 1000]) {
    jumpState = evaluateScrollTransition({
      currentTop: frameTop,
      lastTop: jumpState.lastTop,
      frontierTop: 1000,
      userScrolledUp: jumpState.userScrolledUp,
      upThreshold: 6,
      relockThreshold: 56,
    });
    assert.equal(jumpState.userScrolledUp, false);
  }
  assert.equal(jumpState.lastTop, 1000);
});

test('prefers-reduced-motion switches scroll behavior to auto and scrollContainerTo delegates cleanly', () => {
  const prevWindow = globalThis.window;
  const windowCalls = [];
  const fakeWindow = {
    scrollY: 0,
    innerHeight: 800,
    matchMedia: () => ({ matches: true }),
    scrollTo: (opts) => windowCalls.push(opts),
  };
  globalThis.window = fakeWindow;

  try {
    assert.equal(getPreferredScrollBehavior(), 'auto');
    scrollContainerTo(fakeWindow, 640);
    assert.deepEqual(windowCalls, [{ top: 640, behavior: 'auto' }]);

    const elementCalls = [];
    const layoutEl = makeFakeElement({ classNames: ['layout-content'] });
    layoutEl.scrollTo = (opts) => elementCalls.push(opts);
    scrollContainerTo(layoutEl, 420, { behavior: 'smooth' });
    assert.deepEqual(elementCalls, [{ top: 420, behavior: 'smooth' }]);
  } finally {
    globalThis.window = prevWindow;
  }
});
