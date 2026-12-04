/* global AudioWorkletProcessor, registerProcessor, sampleRate */

class TtsPcmAudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.inputRate = 24000;
    this.queue = [];
    this.queueIndex = 0;
    this.offset = 0;
    this.phase = 0;
    this.bufferedSamples = 0;
    this.finished = false;
    this.started = false;
    this.underrunActive = false;

    this.port.onmessage = ({ data }) => {
      if (data.type === 'append') {
        const samples = new Int16Array(data.pcm);
        if (samples.length) {
          this.queue.push(samples);
          this.bufferedSamples += samples.length;
          this.underrunActive = false;
        }
        this.port.postMessage({ type: 'buffered', samples: this.bufferedSamples });
      } else if (data.type === 'finish') {
        this.finished = true;
        this.port.postMessage({ type: 'buffered', samples: this.bufferedSamples });
      } else if (data.type === 'stop') {
        this.queue = [];
        this.queueIndex = 0;
        this.bufferedSamples = 0;
        this.finished = true;
      }
    };
  }

  currentSample() {
    while (this.queueIndex < this.queue.length && this.offset >= this.queue[this.queueIndex].length) {
      this.queue[this.queueIndex] = null;
      this.queueIndex += 1;
      this.offset = 0;
    }
    if (this.queueIndex >= this.queue.length) return null;
    return this.queue[this.queueIndex][this.offset] / 32768;
  }

  nextSample() {
    if (this.queueIndex >= this.queue.length) return null;
    if (this.offset + 1 < this.queue[this.queueIndex].length) {
      return this.queue[this.queueIndex][this.offset + 1] / 32768;
    }
    if (this.queueIndex + 1 < this.queue.length) {
      return this.queue[this.queueIndex + 1][0] / 32768;
    }
    return this.finished ? this.currentSample() : null;
  }

  consumeSample() {
    this.offset += 1;
    this.bufferedSamples -= 1;
    this.currentSample();
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || !output.length) return true;
    const frameCount = output[0].length;
    const step = this.inputRate / sampleRate;
    let underrun = false;

    for (let frame = 0; frame < frameCount; frame += 1) {
      const current = this.currentSample();
      const next = this.nextSample();
      if (current === null || next === null) {
        underrun = !this.finished;
        for (const channel of output) channel[frame] = 0;
        continue;
      }

      const value = current + ((next - current) * this.phase);
      for (const channel of output) channel[frame] = value;
      if (!this.started) {
        this.started = true;
        this.port.postMessage({ type: 'audio_rendered' });
      }

      this.phase += step;
      while (this.phase >= 1 && this.bufferedSamples > 0) {
        this.phase -= 1;
        this.consumeSample();
      }
    }

    if (underrun && !this.underrunActive) {
      this.underrunActive = true;
      this.port.postMessage({ type: 'underrun' });
    }

    if (this.finished && this.bufferedSamples === 0) {
      if (!this.completionSent) {
        this.completionSent = true;
        this.port.postMessage({ type: 'playback_complete' });
      }
    }
    return true;
  }
}

registerProcessor('tts-pcm-audio-processor', TtsPcmAudioProcessor);
