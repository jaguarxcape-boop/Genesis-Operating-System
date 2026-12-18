const CHORDS = [
  [130.81, 164.81, 196.00],
  [146.83, 174.61, 220.00],
  [110.00, 164.81, 220.00],
  [123.47, 155.56, 196.00],
];
const MELODY = [392.00, 329.63, 261.63, 349.23, 293.66, 440.00, 329.63, 261.63, 440.00, 392.00, 311.13, 246.94];
const DURATION = 24;

export function createLearnerMusicBuffer(context) {
  const sampleRate = context.sampleRate;
  const buffer = context.createBuffer(1, sampleRate * DURATION, sampleRate);
  const samples = buffer.getChannelData(0);

  for (let index = 0; index < samples.length; index += 1) {
    const time = index / sampleRate;
    const chordTime = time % 6;
    const chord = CHORDS[Math.floor(time / 6)];
    const padEnvelope = Math.sin(Math.PI * chordTime / 6) ** 2;
    const pad = Math.sin(2 * Math.PI * chord[0] * time)
      + Math.sin(2 * Math.PI * chord[1] * time)
      + Math.sin(2 * Math.PI * chord[2] * time);
    const noteTime = time % 2;
    const noteEnvelope = noteTime < 1.8 ? Math.sin(Math.PI * noteTime / 1.8) ** 2 : 0;
    const note = Math.sin(2 * Math.PI * MELODY[Math.floor(time / 2)] * time);
    samples[index] = pad * padEnvelope * 0.025 + note * noteEnvelope * 0.035;
  }

  return buffer;
}
