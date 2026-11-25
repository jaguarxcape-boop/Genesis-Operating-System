import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ChevronUp, LoaderCircle, MessageCircle, Mic, Pause, Play, Send, SlidersHorizontal, Square, Volume2 } from 'lucide-react';
import {
  VOICE_STATUS, VoiceSessionController, buildTutorPayload, canUseVoiceTutor,
  canSendTutorRequest, initialVoiceState, interpretLearnerUtterance, listSpeechVoices,
  MAX_TUTOR_REQUESTS_PER_QUESTION, postTutorMessage, selectSpeechVoice, voiceTutorReducer,
} from './voiceTutorCore';

const TUTOR_URL = '/api/ai-coach/question-generator/public/tutor/';
const AI_VOICE_URL = '/api/ai-coach/question-generator/public/tutor/speech/';
const RECOGNITION_LANGUAGE = 'en-GB';
const VOICE_SETTINGS_STORAGE_KEY = 'genesis-voice-tutor-audio-settings-v1';
const SPEECH_RATES = [0.9, 1, 1.1];

function readVoiceSettings() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(VOICE_SETTINGS_STORAGE_KEY) || '{}');
    return {
      voiceMode: ['device', 'ai'].includes(saved.voiceMode) ? saved.voiceMode : 'device',
      aiVoice: ['Kore', 'Aoede', 'Puck', 'Zephyr', 'Charon'].includes(saved.aiVoice) ? saved.aiVoice : 'Kore',
      voiceURI: typeof saved.voiceURI === 'string' ? saved.voiceURI : '',
      rate: SPEECH_RATES.includes(Number(saved.rate)) ? Number(saved.rate) : 1,
    };
  } catch { return { voiceMode: 'device', aiVoice: 'Kore', voiceURI: '', rate: 1 }; }
}

function speechRecognitionConstructor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export default function InteractiveVoiceTutor({
  active, mode = 'interactive', isReviewMode = false, onStart, onStop, batch, question,
  questionIndex, selectedOption, revealed, onSelectOption,
}) {
  const [voiceState, dispatch] = useReducer(voiceTutorReducer, initialVoiceState);
  const [input, setInput] = useState('');
  const [liveText, setLiveText] = useState(null);
  const [messages, setMessages] = useState([]);
  const [conversationExpanded, setConversationExpanded] = useState(false);
  const [settingsExpanded, setSettingsExpanded] = useState(false);
  const [consentRequested, setConsentRequested] = useState(false);
  const [consentGranted, setConsentGranted] = useState(false);
  const [permissionPending, setPermissionPending] = useState(false);
  const [permissionError, setPermissionError] = useState('');
  const [autoReadQuestions, setAutoReadQuestions] = useState(true);
  const [availableSpeechVoices, setAvailableSpeechVoices] = useState([]);
  const [voiceSettings, setVoiceSettings] = useState(readVoiceSettings);
  const [requestsRemaining, setRequestsRemaining] = useState(MAX_TUTOR_REQUESTS_PER_QUESTION);
  const controllerRef = useRef(null);
  const sessionIdRef = useRef(null);
  const requestRef = useRef(null);
  const speechRequestRef = useRef(null);
  const speechAudioRef = useRef(null);
  const speechAudioUrlRef = useRef(null);
  const speechRunRef = useRef(0);
  const voiceSettingsRef = useRef(voiceSettings);
  const messagesRef = useRef([]);
  const requestCountRef = useRef(0);
  const requestCountsByQuestionRef = useRef(new Map());
  const autoReadQuestionsRef = useRef(true);
  const answerConfirmationRef = useRef(null);
  const chatInputRef = useRef(null);
  const voiceSelectRef = useRef(null);
  const transcriptHandlerRef = useRef(null);
  const questionKey = `${questionIndex}:${question?.indicator_code || ''}:${question?.question_text || ''}`;
  const indicator = useMemo(() => {
    const matched = batch?.selectedIndicators?.find((item) => item.code === question?.indicator_code);
    return matched || batch?.indicator || {};
  }, [batch?.indicator, batch?.selectedIndicators, question?.indicator_code]);
  const status = voiceState.status;
  const statusMessage = voiceState.message;
  autoReadQuestionsRef.current = autoReadQuestions;
  voiceSettingsRef.current = voiceSettings;

  const cancelAiSpeech = useCallback(() => {
    const hadActiveAiSpeech = Boolean(speechRequestRef.current || speechAudioRef.current);
    const sessionId = sessionIdRef.current;
    speechRunRef.current += 1;
    speechRequestRef.current?.abort();
    speechRequestRef.current = null;
    speechAudioRef.current?.pause();
    speechAudioRef.current = null;
    if (speechAudioUrlRef.current) {
      URL.revokeObjectURL(speechAudioUrlRef.current);
      speechAudioUrlRef.current = null;
    }
    if (hadActiveAiSpeech && sessionId !== null) {
      controllerRef.current?.setStatus(sessionId, VOICE_STATUS.READY, 'AI speech stopped. Tap Speak when you are ready.');
    }
  }, []);

  const speak = useCallback(async (text, sessionId = sessionIdRef.current) => {
    const speechText = (Array.isArray(text) ? text : [text]).map((part) => String(part || '').trim()).filter(Boolean).join(' ');
    if (!speechText || !controllerRef.current?.isCurrent(sessionId)) return false;
    if (voiceSettingsRef.current.voiceMode !== 'ai') return controllerRef.current.speak(text, sessionId);

    cancelAiSpeech();
    controllerRef.current.stopSpeech(sessionId);
    const run = speechRunRef.current;
    const abort = new AbortController();
    speechRequestRef.current = abort;
    controllerRef.current.setStatus(sessionId, VOICE_STATUS.RESPONDING, 'Preparing natural AI speech…');
    try {
      const response = await fetch(AI_VOICE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: speechText, voice: voiceSettingsRef.current.aiVoice }),
        signal: abort.signal,
      });
      if (!response.ok) {
        let message = 'AI voice could not be generated.';
        try { message = (await response.json()).error || message; } catch { /* Keep the safe fallback message. */ }
        throw new Error(message);
      }
      const audioBlob = await response.blob();
      if (run !== speechRunRef.current || !controllerRef.current?.isCurrent(sessionId)) return false;
      speechRequestRef.current = null;
      const audioUrl = URL.createObjectURL(audioBlob);
      speechAudioUrlRef.current = audioUrl;
      const audio = new Audio(audioUrl);
      speechAudioRef.current = audio;
      audio.onplay = () => controllerRef.current?.setStatus(sessionId, VOICE_STATUS.SPEAKING, 'Tutor speaking with AI voice. Listening is off until you tap Speak.');
      audio.onended = () => {
        if (run !== speechRunRef.current) return;
        speechAudioRef.current = null;
        speechAudioUrlRef.current = null;
        URL.revokeObjectURL(audioUrl);
        controllerRef.current?.setStatus(sessionId, VOICE_STATUS.READY, 'AI voice finished. Tap Speak when you are ready.');
      };
      audio.onerror = () => {
        if (run !== speechRunRef.current) return;
        cancelAiSpeech();
        controllerRef.current?.speak(text, sessionId, 'AI audio could not play; using your device voice for this turn.');
      };
      await audio.play();
      return true;
    } catch (error) {
      if (error.name === 'AbortError' || run !== speechRunRef.current || !controllerRef.current?.isCurrent(sessionId)) return false;
      cancelAiSpeech();
      return controllerRef.current?.speak(text, sessionId, 'AI voice is unavailable; using your device voice for this turn.');
    }
  }, [cancelAiSpeech]);

  const questionNarrationKey = question
    ? JSON.stringify([`Question ${questionIndex + 1}. ${question.question_text}`, ...Object.entries(question.options || {}).map(([key, value]) => `Option ${key}. ${value}.`)])
    : '[]';
  const questionNarration = useMemo(() => JSON.parse(questionNarrationKey), [questionNarrationKey]);
  const speakQuestion = useCallback(() => {
    if (questionNarration.length) speak(questionNarration);
  }, [questionNarration, speak]);

  const stopTutor = useCallback(() => {
    cancelAiSpeech();
    const sessionId = sessionIdRef.current;
    requestRef.current?.abort();
    requestRef.current = null;
    if (sessionId !== null) controllerRef.current?.endSession(sessionId);
    sessionIdRef.current = null;
    onStop?.();
  }, [cancelAiSpeech, onStop]);

  const processLearnerText = useCallback(async (text, sessionId, source = 'voice') => {
    if (!controllerRef.current?.isCurrent(sessionId)) return;
    const result = interpretLearnerUtterance(text, question?.options || {});
    if (result.type === 'answer_candidate') {
      if (revealed) {
        speak('This answer has already been revealed. Ask me about the explanation or use the visible controls.');
        return;
      }
      dispatch({ type: 'CONFIRM_ANSWER', sessionId, candidate: result, transcript: text });
      return;
    }
    if (result.type === 'invalid') {
      controllerRef.current.setStatus(sessionId, VOICE_STATUS.ERROR, result.message, { transcript: text, candidate: null });
      return;
    }
    if (result.type === 'stop') { stopTutor(); return; }
    if (result.type === 'repeat') { speakQuestion(); return; }
    if (result.type === 'reveal_request') {
      speak('Use the Check and Reveal button on screen when you are ready. I will not reveal it by voice.');
      return;
    }
    if (result.type === 'next_request') {
      speak('Use the Next button when your teacher is ready to continue.');
      return;
    }

    const learnerMessage = result.text;
    const normalizedMessage = learnerMessage.toLocaleLowerCase().replace(/\s+/g, ' ').trim();
    const previous = messagesRef.current.slice(-4);
    const lastPair = messagesRef.current.slice(-2);
    const lastLearnerMessage = lastPair[0]?.role === 'user' && lastPair[1]?.role === 'assistant' ? lastPair[0].content : null;
    if (lastLearnerMessage?.toLocaleLowerCase().replace(/\s+/g, ' ').trim() === normalizedMessage) {
      controllerRef.current.setStatus(sessionId, VOICE_STATUS.READY, 'I just answered that. Try rephrasing if you need a different explanation.');
      return;
    }
    if (!canSendTutorRequest(requestCountRef.current)) {
      controllerRef.current.setStatus(sessionId, VOICE_STATUS.ERROR, 'You have used the tutor help limit for this question. Continue with the on-screen choices, or move to another question for more help.');
      return;
    }
    setLiveText({ speaker: 'You', text: learnerMessage });
    const payload = buildTutorPayload({
      stage: revealed ? 'after_reveal' : 'before_reveal',
      subject: batch?.subject || indicator.subject,
      classLevel: batch?.level || indicator.level,
      indicatorCode: indicator.code || question?.indicator_code,
      indicatorDescription: indicator.description,
      questionText: question?.question_text,
      options: question?.options,
      selectedOption,
      correctAnswer: question?.correct_answer,
      explanation: question?.explanation,
      learnerMessage,
      history: previous,
    });
    const pendingMessages = [...previous, { role: 'user', content: learnerMessage }].slice(-6);
    messagesRef.current = pendingMessages;
    setMessages(pendingMessages);
    requestRef.current?.abort();
    const request = new AbortController();
    requestRef.current = request;
    requestCountRef.current += 1;
    requestCountsByQuestionRef.current.set(questionKey, requestCountRef.current);
    setRequestsRemaining(Math.max(0, MAX_TUTOR_REQUESTS_PER_QUESTION - requestCountRef.current));
    controllerRef.current.setStatus(sessionId, VOICE_STATUS.RESPONDING, 'Tutor is thinking about this question.');
    try {
      const reply = await postTutorMessage(fetch, TUTOR_URL, payload, request.signal);
      if (!controllerRef.current?.isCurrent(sessionId) || requestRef.current !== request) return;
      const next = [...messagesRef.current, { role: 'assistant', content: reply }].slice(-6);
      messagesRef.current = next;
      setMessages(next);
      setLiveText({ speaker: 'Tutor', text: reply });
      if (source === 'typed') setInput('');
      speak(reply, sessionId);
    } catch (error) {
      if (error.name === 'AbortError' || !controllerRef.current?.isCurrent(sessionId)) return;
      controllerRef.current.setStatus(sessionId, VOICE_STATUS.ERROR,
        `${error.message || 'The tutor could not respond.'} Try again, or use the visible choices.`);
    }
  }, [batch?.level, batch?.subject, indicator, questionKey, question?.correct_answer, question?.explanation, question?.indicator_code, question?.options, question?.question_text, revealed, selectedOption, speak, speakQuestion, stopTutor]);

  const onTranscript = useCallback((text, sessionId) => processLearnerText(text, sessionId), [processLearnerText]);
  transcriptHandlerRef.current = onTranscript;

  useEffect(() => {
    const controller = new VoiceSessionController({
      getRecognitionConstructor: speechRecognitionConstructor,
      speechSynthesis: typeof window !== 'undefined' ? window.speechSynthesis : null,
      SpeechSynthesisUtterance: typeof window !== 'undefined' ? window.SpeechSynthesisUtterance : null,
      onState: dispatch,
      onTranscript: (...args) => transcriptHandlerRef.current?.(...args),
      language: RECOGNITION_LANGUAGE,
    });
    controllerRef.current = controller;
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return undefined;
    const updateVoices = () => setAvailableSpeechVoices(listSpeechVoices(window.speechSynthesis));
    updateVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', updateVoices);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', updateVoices);
  }, []);

  useEffect(() => {
    controllerRef.current?.setSpeechSettings(voiceSettings);
    try { window.localStorage.setItem(VOICE_SETTINGS_STORAGE_KEY, JSON.stringify(voiceSettings)); } catch { /* Settings remain available for this session. */ }
    cancelAiSpeech();
    controllerRef.current?.stopSpeech(sessionIdRef.current);
  }, [voiceSettings, cancelAiSpeech]);

  useEffect(() => {
    requestCountRef.current = requestCountsByQuestionRef.current.get(questionKey) || 0;
    setRequestsRemaining(Math.max(0, MAX_TUTOR_REQUESTS_PER_QUESTION - requestCountRef.current));
  }, [questionKey]);

  useEffect(() => {
    cancelAiSpeech();
    requestRef.current?.abort();
    requestRef.current = null;
    messagesRef.current = [];
    setMessages([]);
    setLiveText(null);
    if (!active || !questionNarration.length || !canUseVoiceTutor(mode, isReviewMode)) {
      if (sessionIdRef.current !== null) controllerRef.current?.endSession(sessionIdRef.current);
      sessionIdRef.current = null;
      return undefined;
    }
    const sessionId = controllerRef.current?.beginSession();
    sessionIdRef.current = sessionId;
    if (questionNarration.length && autoReadQuestionsRef.current) speak(questionNarration, sessionId);
    return () => {
      cancelAiSpeech();
      requestRef.current?.abort();
      requestRef.current = null;
      if (sessionIdRef.current === sessionId) sessionIdRef.current = null;
      controllerRef.current?.endSession(sessionId);
    };
  }, [active, questionKey, mode, isReviewMode, questionNarration, speak, cancelAiSpeech]);

  useEffect(() => {
    requestRef.current?.abort();
    requestRef.current = null;
  }, [revealed]);

  const revealedNarrationKey = revealed && question
    ? JSON.stringify([`The correct answer is option ${question.correct_answer}${question.options?.[question.correct_answer] ? `, ${question.options[question.correct_answer]}` : ''}.`, ...(question.explanation ? [`Here is why. ${question.explanation}`] : [])])
    : '[]';
  const revealedNarration = useMemo(() => JSON.parse(revealedNarrationKey), [revealedNarrationKey]);
  useEffect(() => {
    if (!active || !revealed || !sessionIdRef.current || !revealedNarration.length || !autoReadQuestionsRef.current) return;
    speak(revealedNarration);
  }, [active, revealed, questionKey, revealedNarration, speak]);

  useEffect(() => {
    if (voiceState.candidate) answerConfirmationRef.current?.focus();
  }, [voiceState.candidate]);

  useEffect(() => {
    if (active && conversationExpanded) chatInputRef.current?.focus();
  }, [active, conversationExpanded]);

  useEffect(() => {
    if (active && settingsExpanded) voiceSelectRef.current?.focus();
  }, [active, settingsExpanded]);

  const acceptVoiceConsent = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setPermissionError('Microphone permission is unavailable here. You can continue with typed tutor help and the on-screen choices.');
      return;
    }
    setPermissionPending(true);
    setPermissionError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setConsentGranted(true);
      setConsentRequested(false);
      if (sessionIdRef.current) controllerRef.current?.listen(sessionIdRef.current);
    } catch (error) {
      setPermissionError(error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError'
        ? 'Microphone access was denied. Allow it in browser settings, then try again.'
        : error?.name === 'NotFoundError'
          ? 'No microphone was found. Connect one, or choose an answer on screen.'
          : 'The microphone could not be opened. Check its connection and try again.');
    } finally { setPermissionPending(false); }
  };

  const continueWithoutMicrophone = () => {
    setConsentRequested(false);
    setConversationExpanded(true);
    onStart?.();
  };

  const requestVoiceStart = () => {
    onStart?.();
  };

  const handleMic = () => {
    const sessionId = sessionIdRef.current;
    if (!consentGranted) {
      setPermissionError('');
      setConsentRequested(true);
      return;
    }
    if ([VOICE_STATUS.LISTENING, VOICE_STATUS.PROCESSING].includes(status)) {
      controllerRef.current?.stopListening(sessionId);
    } else if (status !== VOICE_STATUS.RESPONDING) {
      dispatch({ type: 'CLEAR_ANSWER', sessionId });
      cancelAiSpeech();
      controllerRef.current?.listen(sessionId);
    }
  };

  const toggleNarrationPause = () => {
    const audio = speechAudioRef.current;
    if (audio) {
      if (status === VOICE_STATUS.PAUSED) {
        audio.play().then(() => controllerRef.current?.setStatus(sessionIdRef.current, VOICE_STATUS.SPEAKING, 'Tutor speaking with AI voice. Listening is off until you tap Speak.')).catch(() => {
          cancelAiSpeech();
          controllerRef.current?.speak('Please tap Replay to hear that again.', sessionIdRef.current, 'AI audio could not resume; using your device voice.');
        });
      } else {
        audio.pause();
        controllerRef.current?.setStatus(sessionIdRef.current, VOICE_STATUS.PAUSED, 'AI voice paused. Resume, or tap Speak to answer.');
      }
      return;
    }
    if (status === VOICE_STATUS.PAUSED) controllerRef.current?.resumeSpeech(sessionIdRef.current);
    else controllerRef.current?.pauseSpeech(sessionIdRef.current);
  };

  const stopNarration = () => {
    cancelAiSpeech();
    controllerRef.current?.stopSpeech(sessionIdRef.current);
  };

  const confirmCandidate = () => {
    const option = voiceState.candidate?.option;
    if (!option || !Object.hasOwn(question?.options || {}, option)) return;
    onSelectOption(option);
    controllerRef.current?.setStatus(sessionIdRef.current, VOICE_STATUS.READY,
      `Option ${option} selected. Use Check and Reveal on screen when ready.`, { candidate: null });
  };

  const selectedVoiceURI = availableSpeechVoices.some((voice) => voice.voiceURI === voiceSettings.voiceURI)
    ? voiceSettings.voiceURI
    : '';
  const defaultVoice = selectSpeechVoice(availableSpeechVoices, RECOGNITION_LANGUAGE);
  const updateVoiceSettings = (patch) => setVoiceSettings((current) => ({ ...current, ...patch }));
  const previewVoice = () => speak(['Hello. I am your learning coach.', 'Let us think through this question together.']);

  const submitTypedMessage = (event) => {
    event.preventDefault();
    const text = input.trim();
    if (!text || [VOICE_STATUS.RESPONDING, VOICE_STATUS.SPEAKING].includes(status)) return;
    processLearnerText(text, sessionIdRef.current, 'typed');
  };

  if (consentRequested) return (
      <section className="projection-voice-consent" aria-labelledby="projection-voice-consent-title">
        <div className="projection-voice-consent-copy"><span className="projection-voice-consent-icon" aria-hidden="true"><Mic size={19} /></span><div>
          <strong id="projection-voice-consent-title">Allow microphone access?</strong>
          <p>This is only needed for spoken answers. Your browser may process microphone audio on this device or through its speech service. Genesis Learn sends recognized text to the tutor and does not save microphone audio. {voiceSettings.voiceMode === 'ai' ? 'With AI voice selected, read-aloud text is sent to OpenRouter and usage charges may apply.' : 'With Browser voice selected, narration uses a speech voice available in this browser.'}</p>
          {permissionError && <p className="projection-voice-consent-error" role="alert">{permissionError}</p>}
        </div></div>
        <div className="projection-voice-consent-actions">
          <button type="button" className="projection-voice-consent-cancel" onClick={() => setConsentRequested(false)} disabled={permissionPending}>Cancel</button>
          <button type="button" className="projection-voice-tutor-start" onClick={acceptVoiceConsent} disabled={permissionPending}><Mic size={17} aria-hidden="true" /><span>{permissionPending ? 'Waiting for permission' : 'Allow microphone'}</span></button>
          {permissionError && <button type="button" className="projection-voice-consent-typed" onClick={continueWithoutMicrophone}>Continue with typed help</button>}
        </div>
      </section>
    );

  if (!active) {
    return <section className="projection-voice-tutor projection-voice-tutor--inactive" aria-label="Interactive voice tutor">
      <div className="projection-voice-tutor-copy"><span className="projection-voice-tutor-icon" aria-hidden="true"><Volume2 size={19} /></span><div><strong>Choose a tutor voice</strong><p>The speaking voice is separate from microphone access.</p></div></div>
      <fieldset className="projection-voice-mode projection-voice-mode--prestart">
        <legend>How should the tutor speak?</legend>
        <label className={voiceSettings.voiceMode === 'device' ? 'is-selected' : ''}>
          <input type="radio" name="projection-voice-mode" value="device" checked={voiceSettings.voiceMode === 'device'} onChange={() => updateVoiceSettings({ voiceMode: 'device' })} />
          <span><strong>Browser voice (fallback)</strong><small>Uses this browser’s built-in speech voice. No AI voice generation.</small></span>
        </label>
        <label className={voiceSettings.voiceMode === 'ai' ? 'is-selected' : ''}>
          <input type="radio" name="projection-voice-mode" value="ai" checked={voiceSettings.voiceMode === 'ai'} onChange={() => updateVoiceSettings({ voiceMode: 'ai' })} />
          <span><strong>AI voice</strong><small>Natural generated speech with browser voice as fallback. Read-aloud text goes to OpenRouter; usage charges may apply.</small></span>
        </label>
      </fieldset>
      <p className="projection-voice-prestart-note">Microphone permission is requested only when you tap Speak.</p>
      <button className="projection-voice-tutor-start" type="button" onClick={requestVoiceStart} aria-label="Start voice tutor"><Mic size={17} aria-hidden="true" /><span>Start voice tutor</span></button>
    </section>;
  }

  const busy = [VOICE_STATUS.SPEAKING, VOICE_STATUS.PROCESSING, VOICE_STATUS.RESPONDING].includes(status);
  return <section className={`projection-voice-tutor projection-voice-tutor--active${conversationExpanded || settingsExpanded ? ' is-expanded' : ''}`} aria-label="Interactive voice tutor">
    <div className="projection-voice-tutor-header">
      <div className="projection-voice-tutor-copy"><span className={`projection-voice-tutor-icon is-${status}`} aria-hidden="true">{status === VOICE_STATUS.RESPONDING ? <LoaderCircle size={19} className="projection-voice-spinner" /> : status === VOICE_STATUS.LISTENING ? <Mic size={19} /> : <MessageCircle size={19} />}</span>
        <div className="projection-voice-tutor-status"><strong>{status === VOICE_STATUS.LISTENING ? "I'm listening" : status === VOICE_STATUS.SPEAKING ? 'Tutor speaking' : status === VOICE_STATUS.PAUSED ? 'Read-aloud paused' : status === VOICE_STATUS.PROCESSING ? 'Processing' : status === VOICE_STATUS.RESPONDING ? 'Tutor responding' : status === VOICE_STATUS.ERROR || status === VOICE_STATUS.READY ? 'Microphone off' : 'Voice tutor'}</strong><p aria-live="polite">{statusMessage}</p></div>
      </div>
      <div className="projection-voice-tutor-actions">
        <button type="button" className={`projection-voice-control projection-voice-mic-control${status === VOICE_STATUS.LISTENING ? ' is-listening' : ''}`} onClick={handleMic} aria-label={status === VOICE_STATUS.LISTENING ? 'Stop listening' : status === VOICE_STATUS.PROCESSING ? 'Cancel microphone preparation' : 'Speak'} aria-pressed={status === VOICE_STATUS.LISTENING} title={status === VOICE_STATUS.LISTENING ? 'Stop listening' : 'Speak'} disabled={status === VOICE_STATUS.RESPONDING}><Mic size={18} aria-hidden="true" /><span>{status === VOICE_STATUS.LISTENING ? 'Stop' : 'Speak'}</span></button>
        {[VOICE_STATUS.SPEAKING, VOICE_STATUS.PAUSED].includes(status) && <button type="button" className="projection-voice-control" onClick={toggleNarrationPause} aria-label={status === VOICE_STATUS.PAUSED ? 'Resume narration' : 'Pause narration'} title={status === VOICE_STATUS.PAUSED ? 'Resume narration' : 'Pause narration'}>{status === VOICE_STATUS.PAUSED ? <Play size={17} aria-hidden="true" /> : <Pause size={17} aria-hidden="true" />}</button>}
        <button type="button" className="projection-voice-control" onClick={speakQuestion} aria-label="Replay question" title="Replay question"><Volume2 size={17} aria-hidden="true" /></button>
        <button type="button" className={`projection-voice-control projection-voice-settings-toggle${settingsExpanded ? ' is-selected' : ''}`} onClick={() => { setSettingsExpanded((value) => !value); setConversationExpanded(false); }} aria-expanded={settingsExpanded} aria-controls="projection-voice-settings-panel" aria-label={settingsExpanded ? 'Hide voice settings' : 'Voice settings'} title={settingsExpanded ? 'Hide voice settings' : 'Voice settings'}><SlidersHorizontal size={17} aria-hidden="true" /></button>
        <button type="button" className="projection-voice-control projection-voice-chat-toggle" onClick={() => { setConversationExpanded((value) => !value); setSettingsExpanded(false); }} aria-expanded={conversationExpanded} aria-controls="projection-voice-conversation-panel" aria-label={conversationExpanded ? 'Hide conversation' : 'Open conversation'} title={conversationExpanded ? 'Hide conversation' : 'Open conversation'}>{conversationExpanded ? <ChevronUp size={17} /> : <MessageCircle size={17} />}</button>
        <button type="button" className="projection-voice-stop" onClick={stopTutor} aria-label="Stop voice tutor" title="Stop voice tutor"><Square size={14} aria-hidden="true" /><span>Stop</span></button>
      </div>
    </div>
    {settingsExpanded && <div id="projection-voice-settings-panel" className="projection-voice-settings-panel" role="region" aria-labelledby="projection-voice-settings-title">
      <div className="projection-voice-settings-heading"><strong id="projection-voice-settings-title">Voice settings</strong><span>Choose how the tutor sounds.</span></div>
      <div className="projection-voice-auto-read">
        <div><strong>Auto-read questions</strong><span className="projection-voice-auto-read-description">Read each question and revealed explanation automatically.</span></div>
        <button type="button" role="switch" aria-checked={autoReadQuestions} aria-label="Automatically read questions" className={`projection-voice-switch${autoReadQuestions ? ' is-on' : ''}`} onClick={() => {
          const nextValue = !autoReadQuestionsRef.current;
          autoReadQuestionsRef.current = nextValue;
          setAutoReadQuestions(nextValue);
          if (!nextValue) stopNarration();
          else speakQuestion();
        }}><span /></button>
      </div>
      <fieldset className="projection-voice-mode">
        <legend>Speech voice</legend>
        <label className={voiceSettings.voiceMode === 'device' ? 'is-selected' : ''}>
          <input type="radio" name="projection-voice-mode" value="device" checked={voiceSettings.voiceMode === 'device'} onChange={() => updateVoiceSettings({ voiceMode: 'device' })} />
          <span><strong>Browser voice</strong><small>Uses speech voices available in this browser.</small></span>
        </label>
        <label className={voiceSettings.voiceMode === 'ai' ? 'is-selected' : ''}>
          <input type="radio" name="projection-voice-mode" value="ai" checked={voiceSettings.voiceMode === 'ai'} onChange={() => updateVoiceSettings({ voiceMode: 'ai' })} />
          <span><strong>AI voice</strong><small>Natural generated speech with browser voice as fallback. OpenRouter usage may be billed, including for auto-read.</small></span>
        </label>
      </fieldset>
      <div className="projection-voice-settings">
        {voiceSettings.voiceMode === 'ai' ? <label htmlFor="projection-ai-voice-choice"><span>AI voice</span><select ref={voiceSelectRef} id="projection-ai-voice-choice" value={voiceSettings.aiVoice} onChange={(event) => updateVoiceSettings({ aiVoice: event.target.value })}>
          <option value="Kore">Kore</option><option value="Aoede">Aoede</option><option value="Puck">Puck</option><option value="Zephyr">Zephyr</option><option value="Charon">Charon</option>
        </select></label> : <label htmlFor="projection-voice-choice"><span>Browser voice</span><select ref={voiceSelectRef} id="projection-voice-choice" value={selectedVoiceURI} onChange={(event) => updateVoiceSettings({ voiceURI: event.target.value })}>
          <option value="">{defaultVoice ? `Best available (${defaultVoice.name})` : 'Browser default voice'}</option>
          {availableSpeechVoices.map((voice) => <option key={voice.voiceURI || `${voice.name}-${voice.lang}`} value={voice.voiceURI}>{voice.name} ? {voice.lang}</option>)}
        </select></label>}
        {voiceSettings.voiceMode === 'device' ? <label htmlFor="projection-voice-speed"><span>Speaking speed</span><select id="projection-voice-speed" value={voiceSettings.rate} onChange={(event) => updateVoiceSettings({ rate: Number(event.target.value) })}>
          <option value={0.9}>Slower</option><option value={1}>Natural</option><option value={1.1}>Faster</option>
        </select></label> : <p className="projection-voice-natural-note">AI speech uses a natural, steady teaching pace.</p>}
        <button type="button" className="projection-voice-preview" onClick={previewVoice}>Preview voice</button>
      </div>
      {voiceSettings.voiceMode === 'device' && !availableSpeechVoices.length && <p className="projection-voice-no-voices">This device does not list English voices. Genesis Learn will use its browser default.</p>}
    </div>}
    {liveText && !conversationExpanded && <div className="projection-voice-live-text" aria-live="polite" aria-atomic="true">
      <span>{liveText.speaker}</span>
      <p>{liveText.text}</p>
    </div>}
    {voiceState.candidate && <div className="projection-voice-confirm" role="group" aria-labelledby="projection-voice-confirm-prompt">
      <p ref={answerConfirmationRef} tabIndex={-1} id="projection-voice-confirm-prompt">I heard <strong>Option {voiceState.candidate.option}: {question?.options?.[voiceState.candidate.option]}</strong>. Is that your answer?</p>
      <button type="button" onClick={confirmCandidate}>Confirm answer</button>
      <button type="button" onClick={() => { dispatch({ type: 'CLEAR_ANSWER', sessionId: sessionIdRef.current }); controllerRef.current?.listen(sessionIdRef.current); }}>Retry</button>
    </div>}
    {conversationExpanded && <div id="projection-voice-conversation-panel" className="projection-voice-conversation" role="region" aria-label="Voice tutor conversation">
      <p className="projection-voice-privacy">Your browser may process microphone speech on this device or through its speech service. Genesis Learn receives transcript text and does not save microphone audio. When AI voice is selected, the text being read is sent to OpenRouter to create audio.</p>
      {messages.length > 0 && <ol className="projection-voice-transcript" aria-label="Recent voice conversation">{messages.slice(-4).map((message, index) => <li key={`${message.role}-${index}`} className={`is-${message.role}`}><span>{message.role === 'user' ? 'You' : 'Tutor'}</span><p>{message.content}</p></li>)}</ol>}
      <form className="projection-voice-text-form" onSubmit={submitTypedMessage}>
        <label className="projection-voice-sr-only" htmlFor="projection-voice-message">Ask the tutor about this question</label>
        <input ref={chatInputRef} id="projection-voice-message" type="text" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask for a hint or explanation" maxLength={600} disabled={busy} />
        <button type="submit" disabled={!input.trim() || busy || requestsRemaining === 0} aria-label="Send question to tutor"><Send size={17} aria-hidden="true" /><span>Ask</span></button>
      </form>
      <p className="projection-voice-budget" aria-live="polite">{requestsRemaining} AI tutor {requestsRemaining === 1 ? 'request' : 'requests'} left for this question</p>
    </div>}
  </section>;
}
