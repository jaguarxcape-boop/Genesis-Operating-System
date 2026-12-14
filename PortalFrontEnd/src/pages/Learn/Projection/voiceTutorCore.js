export const VOICE_STATUS = Object.freeze({
  OFF: 'off',
  READY: 'ready',
  SPEAKING: 'speaking',
  PAUSED: 'paused',
  LISTENING: 'listening',
  PROCESSING: 'processing',
  RESPONDING: 'responding',
  CONFIRMING: 'confirming',
  ERROR: 'error',
});

export const MAX_TUTOR_REQUESTS_PER_QUESTION = 4;

export function canSendTutorRequest(requestCount, limit = MAX_TUTOR_REQUESTS_PER_QUESTION) {
  return Number.isFinite(requestCount) && Number.isFinite(limit) && requestCount < limit;
}

export const initialVoiceState = Object.freeze({
  sessionId: null,
  status: VOICE_STATUS.OFF,
  message: '',
  transcript: '',
  candidate: null,
});

export function voiceTutorReducer(state, event) {
  if (event.type === 'SESSION_START') {
    if (state.sessionId !== null && event.sessionId < state.sessionId) return state;
    return {
      sessionId: event.sessionId,
      status: VOICE_STATUS.READY,
      message: 'Question ready. Tap Record when you want to speak.',
      transcript: '',
      candidate: null,
    };
  }

  if (event.type === 'SESSION_END') {
    if (event.sessionId !== state.sessionId) return state;
    return { ...initialVoiceState };
  }

  if (event.sessionId !== state.sessionId) return state;

  if (event.type === 'STATUS') {
    return {
      ...state,
      status: event.status,
      message: event.message,
      transcript: event.transcript ?? state.transcript,
      candidate: event.candidate === undefined ? state.candidate : event.candidate,
    };
  }

  if (event.type === 'CONFIRM_ANSWER') {
    return {
      ...state,
      status: VOICE_STATUS.CONFIRMING,
      message: `I heard option ${event.candidate.option}. Confirm before selecting it.`,
      transcript: event.transcript,
      candidate: event.candidate,
    };
  }

  if (event.type === 'CLEAR_ANSWER') {
    return {
      ...state,
      status: VOICE_STATUS.READY,
      message: 'Tap Record to speak your answer or ask for help.',
      transcript: '',
      candidate: null,
    };
  }

  return state;
}

const CHOICE_ALIASES = Object.freeze({
  a: 'A', ay: 'A',
  b: 'B', bee: 'B',
  c: 'C', see: 'C', sea: 'C',
  d: 'D', dee: 'D',
});

function normalizedTranscript(value) {
  return String(value || '').toLowerCase().replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
}

function choiceFromToken(token) {
  return CHOICE_ALIASES[token] || null;
}

export function interpretLearnerUtterance(transcript, options = {}) {
  const text = normalizedTranscript(transcript);
  if (!text) return { type: 'invalid', message: 'I did not catch that. Tap Record and try again.' };

  if (/\b(repeat|say it again|read it again)\b/.test(text)) return { type: 'repeat' };
  if (/\b(stop voice|end voice|stop tutoring|stop)\b/.test(text)) return { type: 'stop' };
  if (/\b(hint|help me|give me a clue)\b/.test(text)) return { type: 'hint', text: String(transcript).trim() };
  if (/\b(check my answer|check answer|reveal answer|show the answer)\b/.test(text)) {
    return { type: 'reveal_request' };
  }
  if (/\b(next question|go next|continue)\b/.test(text)) return { type: 'next_request' };

  const prefixed = text.match(/^(?:(?:i\s+(?:choose|pick|select))|my answer is|the answer is|(?:option|choice|letter))\s+(?:option\s+)?(a|ay|b|bee|c|see|sea|d|dee)\b/);
  const exactToken = text.match(/^(a|ay|b|bee|c|see|sea|d|dee)$/);
  const candidateToken = prefixed?.[1] || exactToken?.[1];
  if (candidateToken) {
    const followingChoice = text.slice(prefixed?.[0].length || candidateToken.length)
      .match(/\b(?:option\s+)?(a|ay|b|bee|c|see|sea|d|dee)\b/);
    const candidateOption = choiceFromToken(candidateToken);
    if (followingChoice && choiceFromToken(followingChoice[1]) !== candidateOption) {
      return { type: 'invalid', message: 'I heard more than one possible option. Say one option letter at a time.' };
    }
    if (!Object.hasOwn(options, candidateOption)) {
      return { type: 'invalid', message: `This question has no option ${candidateOption}. Choose from the options shown.` };
    }
    return { type: 'answer_candidate', option: candidateOption };
  }

  if (/^(?:i\s+(?:choose|pick|select)|my answer is|the answer is|option|choice|letter)\b/.test(text)) {
    return { type: 'invalid', message: 'Please say one clear option letter, such as Option B.' };
  }

  return { type: 'question', text: String(transcript).trim() };
}

export function canUseVoiceTutor(mode, isReviewMode = false) {
  return mode === 'interactive' && !isReviewMode;
}

export function buildTutorPayload({
  stage,
  subject,
  classLevel,
  indicatorCode,
  indicatorDescription,
  questionText,
  options,
  selectedOption,
  correctAnswer,
  explanation,
  learnerMessage,
  helpIntent = 'conversation',
  selectedText = '',
  history = [],
}) {
  const payload = {
    projection_mode: 'interactive',
    stage,
    help_intent: helpIntent,
    subject: subject || 'General',
    class_level: classLevel || 'Basic School',
    indicator_code: indicatorCode || '',
    indicator_description: indicatorDescription || '',
    question_text: questionText || '',
    learner_message: String(learnerMessage || '').slice(0, 600),
    // An earlier post-reveal reply could itself contain the answer key. Never
    // carry it back into a pre-reveal request if a teacher hides the answer.
    history: stage === 'before_reveal' ? [] : history.slice(-6),
  };

  if (selectedText) payload.selected_text = String(selectedText).slice(0, 200);

  if (stage === 'after_reveal') {
    payload.options = options;
    payload.selected_option = selectedOption || null;
    payload.correct_answer = correctAnswer;
    payload.explanation = explanation || '';
  }

  return payload;
}

export async function postTutorMessage(fetchImpl, url, payload, signal) {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.reply !== 'string' || !data.reply.trim()) {
    throw new Error(data.error || 'The voice tutor could not respond just now. You can keep answering or try again.');
  }
  return data.reply.trim();
}

export function listSpeechVoices(speechSynthesis) {
  if (!speechSynthesis?.getVoices) return [];
  return speechSynthesis.getVoices()
    .filter((voice) => voice.lang?.toLowerCase().startsWith('en'))
    .sort((a, b) => Number(b.lang?.toLowerCase() === 'en-gb') - Number(a.lang?.toLowerCase() === 'en-gb')
      || a.name.localeCompare(b.name));
}

export function selectSpeechVoice(voices, language = 'en-GB', preferredVoiceURI = '') {
  return voices.find((voice) => preferredVoiceURI && voice.voiceURI === preferredVoiceURI)
    || voices.find((voice) => voice.lang?.toLowerCase() === language.toLowerCase())
    || voices.find((voice) => voice.lang?.toLowerCase().startsWith(language.slice(0, 2).toLowerCase()))
    || voices.find((voice) => voice.lang?.toLowerCase().startsWith('en'))
    || null;
}

export function splitSpeechText(text) {
  return String(text || '').trim()
    .split(/(?<=[.!?])\s+(?=[A-Z0-9?'"(])/u)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function waitForSpeechVoice(speechSynthesis, language = 'en-GB', timeoutMs = 700, preferredVoiceURI = '') {
  if (!speechSynthesis?.getVoices) return Promise.resolve(null);
  const current = speechSynthesis.getVoices();
  if (current.length) return Promise.resolve(selectSpeechVoice(current, language, preferredVoiceURI));
  if (typeof speechSynthesis.addEventListener !== 'function') return Promise.resolve(null);

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      speechSynthesis.removeEventListener?.('voiceschanged', finish);
      resolve(selectSpeechVoice(speechSynthesis.getVoices(), language, preferredVoiceURI));
    };
    const timer = setTimeout(finish, timeoutMs);
    speechSynthesis.addEventListener('voiceschanged', finish, { once: true });
  });
}

function recognitionErrorMessage(error) {
  if (error === 'not-allowed' || error === 'service-not-allowed') {
    return 'Microphone or speech-service access was denied. Allow it in browser settings, then tap Record to retry.';
  }
  if (error === 'no-speech') return 'No speech was detected. Check your microphone, then tap Record to retry.';
  if (error === 'network') return 'The browser speech service lost its network connection. Check your connection, then retry.';
  if (error === 'audio-capture') return 'The microphone is unavailable. Check that it is connected and not being used by another app.';
  return 'Speech recognition stopped unexpectedly. Tap Record to retry or use the on-screen choices.';
}

export class VoiceSessionController {
  constructor({
    getRecognitionConstructor,
    speechSynthesis,
    SpeechSynthesisUtterance,
    onState = () => {},
    onTranscript = () => {},
    language = 'en-GB',
    voiceURI = '',
    rate = 1,
    voiceTimeoutMs = 700,
    recognitionTimeoutMs = 15000,
    recognitionStopTimeoutMs = 2000,
  }) {
    this.getRecognitionConstructor = getRecognitionConstructor;
    this.speechSynthesis = speechSynthesis;
    this.SpeechSynthesisUtterance = SpeechSynthesisUtterance;
    this.onState = onState;
    this.onTranscript = onTranscript;
    this.language = language;
    this.voiceURI = voiceURI;
    this.rate = rate;
    this.voiceTimeoutMs = voiceTimeoutMs;
    this.recognitionTimeoutMs = recognitionTimeoutMs;
    this.recognitionStopTimeoutMs = recognitionStopTimeoutMs;
    this.sessionSequence = 0;
    this.currentSessionId = null;
    this.operation = 0;
    this.recognition = null;
    this.recognitionStarting = false;
    this.speechUtterance = null;
    this.activeKind = null;
    this.speechPaused = false;
    this.speechSequenceTimer = null;
    this.speechParts = [];
    this.speechPartIndex = 0;
    this.recognitionTimer = null;
    this.recognitionStopTimer = null;
    this.stopRecognition = null;
    this.availabilityTimer = null;
    this.availabilityResolve = null;
    this.disposed = false;
  }

  beginSession() {
    if (this.disposed) return null;
    this._cancelResources();
    const sessionId = ++this.sessionSequence;
    this.currentSessionId = sessionId;
    this.onState({ type: 'SESSION_START', sessionId });
    return sessionId;
  }

  isCurrent(sessionId) {
    return !this.disposed && sessionId !== null && sessionId === this.currentSessionId;
  }

  setStatus(sessionId, status, message, extra = {}) {
    if (!this.isCurrent(sessionId)) return false;
    this.onState({ type: 'STATUS', sessionId, status, message, ...extra });
    return true;
  }

  endSession(sessionId) {
    if (!this.isCurrent(sessionId)) return false;
    this.currentSessionId = null;
    this._cancelResources();
    this.onState({ type: 'SESSION_END', sessionId });
    return true;
  }

  dispose() {
    if (this.disposed) return;
    const sessionId = this.currentSessionId;
    this.disposed = true;
    this.currentSessionId = null;
    this._cancelResources();
    if (sessionId !== null) this.onState({ type: 'SESSION_END', sessionId });
  }

  _cancelResources() {
    this.operation += 1;
    this.recognitionStarting = false;
    clearTimeout(this.recognitionTimer);
    this.recognitionTimer = null;
    clearTimeout(this.recognitionStopTimer);
    this.recognitionStopTimer = null;
    clearTimeout(this.speechSequenceTimer);
    this.speechSequenceTimer = null;
    this.speechParts = [];
    this.speechPartIndex = 0;
    this.stopRecognition = null;
    clearTimeout(this.availabilityTimer);
    this.availabilityTimer = null;
    this.availabilityResolve?.('cancelled');
    this.availabilityResolve = null;
    const recognition = this.recognition;
    this.recognition = null;
    if (recognition) {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try { recognition.abort(); } catch { /* It may have already ended. */ }
    }
    const utterance = this.speechUtterance;
    this.speechUtterance = null;
    if (utterance) {
      utterance.onstart = null;
      utterance.onend = null;
      utterance.onerror = null;
    }
    if (this.speechSynthesis && this.activeKind === 'speech') {
      try { this.speechSynthesis.cancel(); } catch { /* Browser synthesis may already be idle. */ }
    }
    this.activeKind = null;
    this.speechPaused = false;
  }

  async speak(text, sessionId, statusMessage = 'Tutor speaking. Listening is off until you tap Record.') {
    if (!this.isCurrent(sessionId)) return false;
    const operation = ++this.operation;
    this.recognitionStarting = false;
    this._cancelCurrentRecognition();
    this._cancelCurrentSpeech();

    if (!this.speechSynthesis || typeof this.SpeechSynthesisUtterance !== 'function') {
      this.activeKind = null;
      this.setStatus(sessionId, 'error', 'Read-aloud is unavailable in this browser. Use the visible question and choices, or type a question.');
      return false;
    }

    this.speechParts = Array.isArray(text)
      ? text.map((part) => String(part || '').trim()).filter(Boolean)
      : splitSpeechText(text);
    if (!this.speechParts.length) {
      this.activeKind = null;
      this.setStatus(sessionId, VOICE_STATUS.READY, 'Nothing to read aloud.');
      return false;
    }
    this.speechPartIndex = 0;
    this.activeKind = 'speech';
    this.speechPaused = false;
    this._emitForOperation(sessionId, operation, 'speaking', statusMessage);

    const voice = await waitForSpeechVoice(this.speechSynthesis, this.language, this.voiceTimeoutMs, this.voiceURI);
    if (!this._isOperationCurrent(sessionId, operation)) return false;
    const speakNextPart = () => {
      if (!this._isOperationCurrent(sessionId, operation)) return;
      if (this.speechPartIndex >= this.speechParts.length) {
        this.speechUtterance = null;
        this.activeKind = null;
        this.speechPaused = false;
        this.speechParts = [];
        this.speechPartIndex = 0;
        this._emitForOperation(sessionId, operation, 'ready', 'Mic off. Tap Record when you are ready.');
        return;
      }

      const utterance = new this.SpeechSynthesisUtterance(this.speechParts[this.speechPartIndex]);
      this.speechPartIndex += 1;
      utterance.lang = this.language;
      utterance.rate = this.rate;
      if (voice) utterance.voice = voice;
      this.speechUtterance = utterance;
      utterance.onstart = () => this._emitForOperation(sessionId, operation, 'speaking', statusMessage);
      utterance.onend = () => {
        if (!this._isOperationCurrent(sessionId, operation)) return;
        this.speechUtterance = null;
        this.speechSequenceTimer = setTimeout(speakNextPart, 180);
      };
      utterance.onerror = (event) => {
        if (!this._isOperationCurrent(sessionId, operation)) return;
        this.speechUtterance = null;
        this.activeKind = null;
        this.speechPaused = false;
        this.speechParts = [];
        this.speechPartIndex = 0;
        this._emitForOperation(sessionId, operation, 'error', event?.error === 'canceled'
          ? 'Speech was interrupted. Tap Replay or continue with the question.'
          : 'The tutor could not read that aloud. Use the visible text or tap Replay.');
      };

      try {
        this.speechSynthesis.speak(utterance);
      } catch {
        this.speechUtterance = null;
        this.activeKind = null;
        this.speechParts = [];
        this.speechPartIndex = 0;
        this._emitForOperation(sessionId, operation, 'error', 'The tutor could not start read-aloud. Use the visible text or tap Replay.');
      }
    };

    speakNextPart();
    return true;
  }

  async listen(sessionId) {
    if (!this.isCurrent(sessionId) || this.recognitionStarting || this.recognition) return false;
    const operation = ++this.operation;
    // A learner can tap Record to interrupt or replace current narration. The
    // utterance is cancelled before recognition starts, so the APIs never overlap.
    this._cancelCurrentSpeech();
    this.activeKind = null;
    this.recognitionStarting = true;
    this._emitForOperation(sessionId, operation, 'processing', 'Preparing the microphone…');

    const Recognition = this.getRecognitionConstructor?.();
    if (!Recognition) {
      this.recognitionStarting = false;
      this._emitForOperation(sessionId, operation, 'error', 'Speech recognition is unavailable in this browser. Use the on-screen choices or type a question.');
      return false;
    }

    let processLocally = false;
    if (typeof Recognition.available === 'function') {
      try {
        const availability = await new Promise((resolve) => {
          let settled = false;
          const finish = (value) => {
            if (settled) return;
            settled = true;
            clearTimeout(this.availabilityTimer);
            this.availabilityTimer = null;
            this.availabilityResolve = null;
            resolve(value);
          };
          this.availabilityResolve = finish;
          this.availabilityTimer = setTimeout(() => finish('unknown'), 900);
          Promise.resolve(Recognition.available({ langs: [this.language], processLocally: true }))
            .then(finish, () => finish('unknown'));
        });
        processLocally = availability === 'available';
      } catch {
        // Older implementations can still use their default speech service.
      }
    }

    if (!this._isOperationCurrent(sessionId, operation)) return false;

    let recognition;
    try {
      recognition = new Recognition();
      recognition.lang = this.language;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      if ('processLocally' in recognition) {
        try { recognition.processLocally = processLocally; } catch { /* Use the browser default if unsupported. */ }
      }
    } catch {
      this.recognitionStarting = false;
      this._emitForOperation(sessionId, operation, 'error', 'Speech recognition could not start. Tap Record to retry or use the on-screen choices.');
      return false;
    }

    this.recognitionStarting = false;
    this.recognition = recognition;
    this.activeKind = 'recognition';
    let finalTranscript = '';
    let interimTranscript = '';
    let pendingError = '';
    let pendingErrorCode = '';
    let finalized = false;

    const finalize = () => {
      if (finalized || !this._isOperationCurrent(sessionId, operation) || this.recognition !== recognition) return;
      finalized = true;
      clearTimeout(this.recognitionTimer);
      this.recognitionTimer = null;
      clearTimeout(this.recognitionStopTimer);
      this.recognitionStopTimer = null;
      this.stopRecognition = null;
      this.recognition = null;
      this.activeKind = null;
      this.operation += 1;
      const cleaned = finalTranscript.trim();
      if (cleaned) {
        this.setStatus(sessionId, 'processing', 'Processing what you said.', { transcript: cleaned });
        this.onTranscript(cleaned, sessionId);
      } else {
        const partial = interimTranscript.trim();
        const message = partial && (!pendingErrorCode || pendingErrorCode === 'no-speech')
          ? 'I heard part of that, but not enough to use. Tap Record to try again.'
          : pendingError || 'No speech was detected. Check your microphone, then tap Record to retry.';
        this.setStatus(sessionId, 'error', message, { transcript: partial });
      }
    };

    const stopRecognition = () => {
      try {
        recognition.stop();
      } catch {
        finalize();
        return;
      }
      clearTimeout(this.recognitionStopTimer);
      this.recognitionStopTimer = setTimeout(() => {
        if (this.recognition !== recognition || !this._isOperationCurrent(sessionId, operation)) return;
        pendingError ||= 'The speech service did not finish. Tap Record to retry or choose an answer on screen.';
        pendingErrorCode ||= 'service-timeout';
        finalize();
      }, this.recognitionStopTimeoutMs);
    };
    this.stopRecognition = stopRecognition;

    recognition.onresult = (event) => {
      if (!this._isOperationCurrent(sessionId, operation) || this.recognition !== recognition) return;
      const results = Array.from(event.results || []);
      finalTranscript = results
        .filter((result) => result?.isFinal)
        .map((result) => result?.[0]?.transcript || '')
        .join(' ')
        .trim();
      interimTranscript = results
        .filter((result) => !result?.isFinal)
        .map((result) => result?.[0]?.transcript || '')
        .join(' ')
        .trim();
      const preview = [finalTranscript, interimTranscript].filter(Boolean).join(' ').trim();
      if (preview) {
        this.setStatus(sessionId, 'listening', processLocally
          ? 'Listening on this device. Say one option letter or ask a question.'
          : 'Listening. Say one option letter or ask a question.', { transcript: preview });
      }
      if (finalTranscript) {
        this.setStatus(sessionId, 'processing', 'Finishing speech recognition…', { transcript: finalTranscript });
        stopRecognition();
      }
    };
    recognition.onerror = (event) => {
      if (!this._isOperationCurrent(sessionId, operation) || this.recognition !== recognition) return;
      pendingErrorCode = event?.error || '';
      pendingError = recognitionErrorMessage(event?.error);
      stopRecognition();
    };
    recognition.onend = finalize;

    this._emitForOperation(sessionId, operation, 'listening', processLocally
      ? 'Listening on this device. Say one option letter or ask a question.'
      : 'Listening. Say one option letter or ask a question.');
    this.recognitionTimer = setTimeout(() => {
      if (!this._isOperationCurrent(sessionId, operation) || this.recognition !== recognition) return;
      pendingError = 'Listening timed out. Tap Record to try again.';
      pendingErrorCode = 'timeout';
      stopRecognition();
    }, this.recognitionTimeoutMs);

    try {
      recognition.start();
      return true;
    } catch (error) {
      pendingErrorCode = error?.name || 'start-failed';
      pendingError = error?.name === 'NotAllowedError' || error?.name === 'SecurityError'
        ? 'Microphone access is blocked. Allow it in browser settings, then tap Record to retry.'
        : 'Speech recognition could not start. Tap Record to retry or use the on-screen choices.';
      try { recognition.abort(); } catch { /* It may not have started. */ }
      finalize();
      return false;
    }
  }

  setSpeechSettings({ voiceURI = this.voiceURI, rate = this.rate } = {}) {
    this.voiceURI = voiceURI;
    this.rate = Number.isFinite(rate) ? Math.min(1.15, Math.max(0.85, rate)) : this.rate;
  }

  stopSpeech(sessionId) {
    if (!this.isCurrent(sessionId) || this.activeKind !== 'speech') return false;
    this.operation += 1;
    this._cancelCurrentSpeech();
    this.activeKind = null;
    this.setStatus(sessionId, VOICE_STATUS.READY, 'Read-aloud stopped. Tap Record when you want to answer.');
    return true;
  }

  pauseSpeech(sessionId) {
    if (!this.isCurrent(sessionId) || this.activeKind !== 'speech' || this.speechPaused) return false;
    try {
      this.speechSynthesis.pause();
      this.speechPaused = true;
      this.setStatus(sessionId, VOICE_STATUS.PAUSED, 'Read-aloud paused. Resume, or tap Record to answer.');
      return true;
    } catch {
      this.setStatus(sessionId, VOICE_STATUS.ERROR, 'Read-aloud could not pause. Tap Record to answer or Replay to start again.');
      return false;
    }
  }

  resumeSpeech(sessionId) {
    if (!this.isCurrent(sessionId) || this.activeKind !== 'speech' || !this.speechPaused) return false;
    try {
      this.speechSynthesis.resume();
      this.speechPaused = false;
      this.setStatus(sessionId, VOICE_STATUS.SPEAKING, 'Tutor speaking. Listening is off until you tap Record.');
      return true;
    } catch {
      this.setStatus(sessionId, VOICE_STATUS.ERROR, 'Read-aloud could not resume. Tap Record to answer or Replay to start again.');
      return false;
    }
  }

  stopListening(sessionId) {
    if (!this.isCurrent(sessionId)) return false;
    if (this.recognitionStarting) {
      this.operation += 1;
      this.recognitionStarting = false;
      clearTimeout(this.availabilityTimer);
      this.availabilityTimer = null;
      this.availabilityResolve?.('cancelled');
      this.availabilityResolve = null;
      this.setStatus(sessionId, VOICE_STATUS.READY, 'Microphone off. Tap Record when you are ready.');
      return true;
    }
    if (!this.recognition) return false;
    this.setStatus(sessionId, 'processing', 'Finishing speech recognition…');
    try {
      this.stopRecognition?.();
      return true;
    } catch {
      this.setStatus(sessionId, 'error', 'Listening stopped unexpectedly. Tap Record to retry.');
      return false;
    }
  }

  _emitForOperation(sessionId, operation, status, message) {
    if (!this._isOperationCurrent(sessionId, operation)) return false;
    return this.setStatus(sessionId, status, message);
  }

  _isOperationCurrent(sessionId, operation) {
    return this.isCurrent(sessionId) && operation === this.operation;
  }

  _cancelCurrentRecognition() {
    clearTimeout(this.recognitionTimer);
    this.recognitionTimer = null;
    clearTimeout(this.recognitionStopTimer);
    this.recognitionStopTimer = null;
    this.stopRecognition = null;
    const recognition = this.recognition;
    this.recognition = null;
    if (recognition) {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try { recognition.abort(); } catch { /* It may have already ended. */ }
    }
  }

  _cancelCurrentSpeech() {
    clearTimeout(this.speechSequenceTimer);
    this.speechSequenceTimer = null;
    this.speechParts = [];
    this.speechPartIndex = 0;
    const utterance = this.speechUtterance;
    this.speechUtterance = null;
    if (utterance) {
      utterance.onstart = null;
      utterance.onend = null;
      utterance.onerror = null;
    }
    if (this.speechSynthesis) {
      try { this.speechSynthesis.cancel(); } catch { /* Browser synthesis may already be idle. */ }
    }
    this.speechPaused = false;
  }
}

