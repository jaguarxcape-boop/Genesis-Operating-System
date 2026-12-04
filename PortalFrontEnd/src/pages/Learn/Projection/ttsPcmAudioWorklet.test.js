import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('./ttsPcmAudioWorklet.js', import.meta.url), 'utf8');

function createProcessor(outputSampleRate) {
  let Processor;
  const messages = [];
  class TestAudioWorkletProcessor {
    constructor() {
      this.port = {
        onmessage: null,
        postMessage: (message) => messages.push(message),
      };
    }
  }

  vm.runInNewContext(source, {
    AudioWorkletProcessor: TestAudioWorkletProcessor,
    Int16Array,
    registerProcessor: (_name, processor) => {
      Processor = processor;
    },
    sampleRate: outputSampleRate,
  });

  return { processor: new Processor(), messages };
}

test('processes aligned signed PCM samples and reports playback underruns', () => {
  const { processor, messages } = createProcessor(24000);
  const pcm = new Int16Array([0, 16384, -16384, 32767]);
  processor.port.onmessage({ data: { type: 'append', pcm: pcm.buffer } });
  const output = [new Float32Array(6)];

  processor.process([], [output]);

  assert.deepEqual(Array.from(output[0].slice(0, 3)), [0, 0.5, -0.5]);
  assert.equal(messages.filter(({ type }) => type === 'audio_rendered').length, 1);
  assert.equal(messages.filter(({ type }) => type === 'underrun').length, 1);

  const finalSample = new Int16Array([32767]);
  processor.port.onmessage({ data: { type: 'append', pcm: finalSample.buffer } });
  processor.port.onmessage({ data: { type: 'finish' } });
  const finalOutput = [new Float32Array(1)];
  processor.process([], [finalOutput]);
  assert.equal(finalOutput[0][0], 32767 / 32768);
});

test('resamples 24 kHz PCM for a 48 kHz audio context and completes after drain', () => {
  const { processor, messages } = createProcessor(48000);
  const pcm = new Int16Array([0, 32767]);
  processor.port.onmessage({ data: { type: 'append', pcm: pcm.buffer } });
  processor.port.onmessage({ data: { type: 'finish' } });
  const output = [new Float32Array(4)];

  processor.process([], [output]);

  assert.equal(output[0][0], 0);
  assert.equal(output[0][1], 32767 / 65536);
  assert.equal(output[0][2], 32767 / 32768);
  assert.equal(messages.filter(({ type }) => type === 'playback_complete').length, 1);
});
