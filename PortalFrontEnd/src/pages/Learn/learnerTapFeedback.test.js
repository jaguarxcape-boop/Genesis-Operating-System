import assert from 'node:assert/strict';
import test from 'node:test';
import { listenForLearnerTaps } from './learnerTapFeedback.js';

function setup() {
  const target = new EventTarget();
  let taps = 0;
  const stop = listenForLearnerTaps(target, () => { taps += 1; });
  const send = (type, options = {}) => {
    const event = new Event(type);
    Object.assign(event, { isPrimary: true, button: 0, pointerId: 1, clientX: 0, clientY: 0 }, options);
    target.dispatchEvent(event);
  };
  return { target, send, stop, count: () => taps };
}

test('plays once for each completed tap, including small finger movement', () => {
  const { send, count } = setup();
  send('pointerdown');
  send('pointerup', { clientX: 6, clientY: 8 });
  assert.equal(count(), 1);
  send('pointerup');
  assert.equal(count(), 1);
});

test('ignores dragging, cancelled pointers, disabled controls and non-primary buttons', () => {
  const { target, send, count } = setup();
  send('pointerdown');
  send('pointermove', { clientX: 11 });
  send('pointerup');
  send('pointerdown');
  send('pointercancel');
  send('pointerup');
  target.closest = () => true;
  send('pointerdown');
  send('pointerup');
  target.closest = () => false;
  send('pointerdown', { button: 2 });
  send('pointerup');
  assert.equal(count(), 0);
});

test('removes listeners when leaving the learner experience', () => {
  const { send, stop, count } = setup();
  stop();
  send('pointerdown');
  send('pointerup');
  assert.equal(count(), 0);
});
