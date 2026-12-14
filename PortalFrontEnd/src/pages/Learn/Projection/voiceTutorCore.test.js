import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TUTOR_REQUESTS_PER_QUESTION, VOICE_STATUS, VoiceSessionController,
  buildTutorPayload, canSendTutorRequest, canUseVoiceTutor,
  initialVoiceState, interpretLearnerUtterance, listSpeechVoices, postTutorMessage,
  selectSpeechVoice, splitSpeechText, voiceTutorReducer, waitForSpeechVoice,
} from './voiceTutorCore.js';

const options = { A: 'one', B: 'two', C: 'three' };

class MockRecognition {
  static instances = [];
  static gate = null;
  static available() { return MockRecognition.gate || Promise.resolve('unavailable'); }
  constructor() { MockRecognition.instances.push(this); }
  start() { this.started = true; }
  stop() { this.stopped = true; queueMicrotask(() => this.onend?.()); }
  abort() { this.aborted = true; }
}

class MockUtterance { constructor(text) { this.text = text; } }

function fixture(overrides = {}) {
  const states = [];
  const transcripts = [];
  const utterances = [];
  const synthesisActions = [];
  const synthesis = {
    getVoices: () => [{ lang: 'en-GB', name: 'English UK', voiceURI: 'english-uk' }],
    speak: (utterance) => { utterances.push(utterance); },
    cancel: () => {},
    pause: () => synthesisActions.push('pause'),
    resume: () => synthesisActions.push('resume'),
  };
  const controller = new VoiceSessionController({
    getRecognitionConstructor: () => MockRecognition,
    speechSynthesis: synthesis,
    SpeechSynthesisUtterance: MockUtterance,
    onState: (state) => states.push(state),
    onTranscript: (text, id) => transcripts.push([text, id]),
    recognitionTimeoutMs: 3000,
    ...overrides,
  });
  return { controller, states, transcripts, utterances, synthesis, synthesisActions };
}

test('reducer rejects stale state transitions and clears an ended session', () => {
  const active = voiceTutorReducer(initialVoiceState, { type: 'SESSION_START', sessionId: 2 });
  assert.equal(voiceTutorReducer(active, { type: 'STATUS', sessionId: 1, status: VOICE_STATUS.ERROR }), active);
  const ended = voiceTutorReducer(active, { type: 'SESSION_END', sessionId: 2 });
  assert.equal(ended.status, VOICE_STATUS.OFF);
});

test('session end aborts recognition and ignores late browser callbacks', async () => {
  const f = fixture();
  const id = f.controller.beginSession();
  await f.controller.listen(id);
  const recognition = MockRecognition.instances.at(-1);
  f.controller.endSession(id);
  recognition.onresult?.({ results: [[{ transcript: 'Option B' }]] });
  assert.equal(recognition.aborted, true);
  assert.deepEqual(f.transcripts, []);
});

test('question session replacement invalidates pending recognition availability', async () => {
  let resolveAvailable;
  MockRecognition.gate = new Promise((resolve) => { resolveAvailable = resolve; });
  MockRecognition.instances = [];
  const f = fixture();
  const first = f.controller.beginSession();
  const pending = f.controller.listen(first);
  const second = f.controller.beginSession();
  resolveAvailable('available');
  await pending;
  assert.notEqual(first, second);
  assert.equal(MockRecognition.instances.length, 0);
  MockRecognition.gate = null;
});

test('question change cancels old narration and ignores its completion callback', async () => {
  const f = fixture();
  const first = f.controller.beginSession();
  await f.controller.speak('Old question', first);
  const oldUtterance = f.utterances[0];
  const second = f.controller.beginSession();
  await f.controller.speak('New question', second);
  oldUtterance.onend?.();
  assert.equal(f.controller.currentSessionId, second);
  assert.equal(f.controller.activeKind, 'speech');
  assert.equal(f.states.at(-1).sessionId, second);
  f.controller.endSession(second);
});

test('duplicate recognition attempts create only one recognition session', async () => {
  MockRecognition.instances = [];
  const f = fixture();
  const id = f.controller.beginSession();
  await Promise.all([f.controller.listen(id), f.controller.listen(id)]);
  assert.equal(MockRecognition.instances.length, 1);
  f.controller.endSession(id);
});

test('Speak interrupts narration before starting recognition, and speech cancels listening', async () => {
  MockRecognition.instances = [];
  const f = fixture();
  const id = f.controller.beginSession();
  await f.controller.speak('Read question', id);
  const narration = f.controller.speechUtterance;
  assert.equal(await f.controller.listen(id), true);
  assert.equal(narration.onend, null);
  assert.equal(MockRecognition.instances.length, 1);
  assert.equal(f.controller.activeKind, 'recognition');
  await f.controller.speak('Tutor reply', id);
  assert.equal(MockRecognition.instances[0].aborted, true);
  assert.equal(f.controller.activeKind, 'speech');
  f.controller.endSession(id);
});

test('automatic narration can be stopped without ending the tutor session', async () => {
  const f = fixture();
  const id = f.controller.beginSession();
  await f.controller.speak('Read the question', id);
  assert.equal(f.controller.stopSpeech(id), true);
  assert.equal(f.controller.activeKind, null);
  assert.equal(f.controller.currentSessionId, id);
  assert.equal(f.states.at(-1).status, VOICE_STATUS.READY);
  f.controller.endSession(id);
});

test('narration can be paused and resumed explicitly', async () => {
  const f = fixture();
  const id = f.controller.beginSession();
  await f.controller.speak('Read the question', id);
  assert.equal(f.controller.pauseSpeech(id), true);
  assert.equal(f.controller.speechPaused, true);
  assert.equal(f.states.at(-1).status, VOICE_STATUS.PAUSED);
  assert.equal(f.controller.resumeSpeech(id), true);
  assert.equal(f.controller.speechPaused, false);
  assert.deepEqual(f.synthesisActions, ['pause', 'resume']);
  f.controller.endSession(id);
});

test('Speak can cancel microphone preparation before recognition starts', async () => {
  let resolveAvailable;
  MockRecognition.gate = new Promise((resolve) => { resolveAvailable = resolve; });
  MockRecognition.instances = [];
  const f = fixture();
  const id = f.controller.beginSession();
  const pending = f.controller.listen(id);
  assert.equal(f.controller.stopListening(id), true);
  resolveAvailable('available');
  await pending;
  assert.equal(MockRecognition.instances.length, 0);
  assert.equal(f.states.at(-1).status, VOICE_STATUS.READY);
  MockRecognition.gate = null;
});

test('replay cancels the previous utterance instead of allowing overlapping speech', async () => {
  const f = fixture();
  const id = f.controller.beginSession();
  await f.controller.speak('First narration', id);
  const first = f.utterances[0];
  await f.controller.speak('Replay narration', id);
  assert.equal(f.utterances.length, 2);
  assert.equal(first.onend, null);
  assert.equal(f.controller.speechUtterance, f.utterances[1]);
  f.controller.endSession(id);
});

test('English voices are listed first and a saved voice selection takes priority', () => {
  const voices = [
    { lang: 'fr-FR', name: 'French Voice', voiceURI: 'fr' },
    { lang: 'en-US', name: 'English US', voiceURI: 'us' },
    { lang: 'en-GB', name: 'English UK', voiceURI: 'uk' },
  ];
  const synthesis = { getVoices: () => voices };
  assert.deepEqual(listSpeechVoices(synthesis).map((voice) => voice.voiceURI), ['uk', 'us']);
  assert.equal(selectSpeechVoice(voices, 'en-GB').voiceURI, 'uk');
  assert.equal(selectSpeechVoice(voices, 'en-GB', 'us').voiceURI, 'us');
  assert.equal(selectSpeechVoice([{ lang: 'fr-FR' }], 'en-GB'), null);
});

test('speech text separates natural sentence boundaries', () => {
  assert.deepEqual(splitSpeechText('Hello there. Let us try this together!'), ['Hello there.', 'Let us try this together!']);
  assert.deepEqual(splitSpeechText(''), []);
});

test('speech is split into paced utterances and uses selected voice and speed', async () => {
  const f = fixture();
  f.controller.setSpeechSettings({ voiceURI: 'english-uk', rate: 1.1 });
  const id = f.controller.beginSession();
  await f.controller.speak(['Question text.', 'Option A. First choice.'], id);
  assert.equal(f.utterances.length, 1);
  assert.equal(f.utterances[0].rate, 1.1);
  assert.equal(f.utterances[0].voice.voiceURI, 'english-uk');
  f.utterances[0].onend();
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(f.utterances.length, 2);
  assert.equal(f.utterances[1].text, 'Option A. First choice.');
  f.utterances[1].onend();
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(f.states.at(-1).status, VOICE_STATUS.READY);
  f.controller.endSession(id);
});

test('speech voice selection waits for asynchronously loaded browser voices', async () => {
  let changed;
  let voices = [];
  const synthesis = {
    getVoices: () => voices,
    addEventListener: (_name, callback) => { changed = callback; },
    removeEventListener: () => {},
  };
  const selected = waitForSpeechVoice(synthesis, 'en-GB', 1000);
  voices = [{ lang: 'en-GB', name: 'British English' }];
  changed();
  assert.equal((await selected).name, 'British English');
});

test('recognition no-speech, network and permission failures surface recovery instructions', async () => {
  for (const [failure, expected] of [['no-speech', 'No speech was detected'], ['network', 'network connection'], ['not-allowed', 'was denied'], ['service-not-allowed', 'was denied']]) {
    const f = fixture({ recognitionTimeoutMs: 3000 });
    const id = f.controller.beginSession();
    await f.controller.listen(id);
    const recognition = MockRecognition.instances.at(-1);
    recognition.onerror({ error: failure });
    recognition.onend();
    assert.match(f.states.at(-1).message, new RegExp(expected, 'i'));
    f.controller.endSession(id);
  }
});

test('empty recognition results tell the learner how to recover', async () => {
  const f = fixture();
  const id = f.controller.beginSession();
  await f.controller.listen(id);
  const recognition = MockRecognition.instances.at(-1);
  recognition.onend();
  assert.match(f.states.at(-1).message, /No speech was detected/);
  f.controller.endSession(id);
});

test('interim speech is visible and a final transcript is submitted', async () => {
  MockRecognition.instances = [];
  const f = fixture();
  const id = f.controller.beginSession();
  await f.controller.listen(id);
  const recognition = MockRecognition.instances.at(-1);
  const result = (transcript, isFinal) => Object.assign([{ transcript }], { isFinal });

  recognition.onresult({ results: [result('Option B', false)] });
  assert.equal(f.states.at(-1).status, VOICE_STATUS.LISTENING);
  assert.equal(f.states.at(-1).transcript, 'Option B');

  recognition.onresult({ results: [result('Option B', true)] });
  await new Promise((resolve) => queueMicrotask(resolve));
  assert.deepEqual(f.transcripts, [['Option B', id]]);
  f.controller.endSession(id);
});

test('partial speech is shown when recognition ends without a final transcript', async () => {
  MockRecognition.instances = [];
  const f = fixture();
  const id = f.controller.beginSession();
  await f.controller.listen(id);
  const recognition = MockRecognition.instances.at(-1);
  const partial = Object.assign([{ transcript: 'Option' }], { isFinal: false });

  recognition.onresult({ results: [partial] });
  recognition.onend();
  assert.equal(f.states.at(-1).status, VOICE_STATUS.ERROR);
  assert.equal(f.states.at(-1).transcript, 'Option');
  assert.match(f.states.at(-1).message, /not enough to use/i);
  assert.deepEqual(f.transcripts, []);
  f.controller.endSession(id);
});

test('voice choices require confirmation and ambiguous or invalid choices are rejected', () => {
  assert.deepEqual(interpretLearnerUtterance('Option B', options), { type: 'answer_candidate', option: 'B' });
  assert.equal(interpretLearnerUtterance('Option D', options).type, 'invalid');
  assert.equal(interpretLearnerUtterance('Option B or C', options).type, 'invalid');
  assert.equal(interpretLearnerUtterance('check my answer', options).type, 'reveal_request');
});

test('pre-reveal tutor payload excludes options, selection, answer key, explanation and history', () => {
  const payload = buildTutorPayload({
    stage: 'before_reveal', questionText: 'Q', options, selectedOption: 'B', correctAnswer: 'A',
    explanation: 'secret', learnerMessage: 'Why?', history: [{ role: 'assistant', content: 'answer is A' }],
  });
  for (const key of ['options', 'selected_option', 'correct_answer', 'explanation']) assert.equal(key in payload, false);
  assert.deepEqual(payload.history, []);
});

test('post-reveal payload includes context required for explanation', () => {
  const payload = buildTutorPayload({ stage: 'after_reveal', options, selectedOption: 'B', correctAnswer: 'A', explanation: 'Reason' });
  assert.equal(payload.options.B, 'two');
  assert.equal(payload.correct_answer, 'A');
  assert.equal(payload.explanation, 'Reason');
});

test('selected-text tutor payload includes the requested help intent and bounded selection', () => {
  const payload = buildTutorPayload({
    stage: 'before_reveal',
    questionText: 'Explain photosynthesis in plants.',
    learnerMessage: 'Explain the selected word or phrase.',
    helpIntent: 'explain_selection',
    selectedText: 'photosynthesis',
  });
  assert.equal(payload.help_intent, 'explain_selection');
  assert.equal(payload.selected_text, 'photosynthesis');
  for (const key of ['options', 'selected_option', 'correct_answer', 'explanation']) assert.equal(key in payload, false);

  const oversized = buildTutorPayload({ selectedText: 'x'.repeat(250) });
  assert.equal(oversized.selected_text.length, 200);
});

test('whole-question explanation payload does not need a text selection', () => {
  const payload = buildTutorPayload({
    stage: 'before_reveal',
    questionText: 'Which number is even?',
    learnerMessage: 'Explain what this question is asking me to do.',
    helpIntent: 'explain_question',
  });
  assert.equal(payload.help_intent, 'explain_question');
  assert.equal('selected_text' in payload, false);
  assert.equal('options' in payload, false);
});

test('AI endpoint failures become recoverable errors', async () => {
  await assert.rejects(postTutorMessage(async () => ({ ok: false, json: async () => ({ error: 'Unavailable' }) }), '/', {}), /Unavailable/);
  await assert.rejects(postTutorMessage(async () => { throw new Error('offline'); }, '/', {}), /offline/);
});

test('voice tutor is enabled only in live Interactive Stage', () => {
  assert.equal(canUseVoiceTutor('interactive', false), true);
  assert.equal(canUseVoiceTutor('test', false), false);
  assert.equal(canUseVoiceTutor('timed', false), false);
  assert.equal(canUseVoiceTutor('interactive', true), false);
});


test('tutor request budget allows four attempts per question and then blocks more', () => {
  assert.equal(MAX_TUTOR_REQUESTS_PER_QUESTION, 4);
  assert.equal(canSendTutorRequest(0), true);
  assert.equal(canSendTutorRequest(3), true);
  assert.equal(canSendTutorRequest(4), false);
  assert.equal(canSendTutorRequest(Number.NaN), false);
});
