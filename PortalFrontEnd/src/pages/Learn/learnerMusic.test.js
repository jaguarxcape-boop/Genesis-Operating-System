import test from 'node:test';
import assert from 'node:assert/strict';
import { createLearnerMusicBuffer } from './learnerMusic.js';

test('creates a quiet, seamless ambient loop with varying notes', () => {
  const context = {
    sampleRate: 8000,
    createBuffer(channels, length, sampleRate) {
      assert.equal(channels, 1);
      assert.equal(sampleRate, this.sampleRate);
      const samples = new Float32Array(length);
      return { samples, getChannelData: () => samples };
    },
  };
  const { samples } = createLearnerMusicBuffer(context);
  assert.equal(samples.length, 24 * context.sampleRate);
  assert.equal(samples[0], 0);
  assert.ok(Math.abs(samples.at(-1)) < 0.001);
  assert.ok(samples.some((sample) => Math.abs(sample) > 0.01));
  assert.ok(samples.every((sample) => Math.abs(sample) <= 0.11));
  assert.notDeepEqual(samples.slice(8000, 8100), samples.slice(56000, 56100));
});
