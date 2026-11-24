import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ChevronUp, LoaderCircle, MessageCircle, Mic, Pause, Play, Send, Square, Volume2 } from 'lucide-react';
import {
  VOICE_STATUS, VoiceSessionController, buildTutorPayload, canUseVoiceTutor,
  initialVoiceState, interpretLearnerUtterance, postTutorMessage, voiceTutorReducer,
} from './voiceTutorCore';

const TUTOR_URL = '/api/ai-coach/question-generator/public/tutor/';
const RECOGNITION_LANGUAGE = 'en-GB';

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
  const [consentRequested, setConsentRequested] = useState(false);
  const [consentGranted, setConsentGranted] = useState(false);
  const [permissionPending, setPermissionPending] = useState(false);
  const [permissionError, setPermissionError] = useState('');
  const controllerRef = useRef(null);
  const sessionIdRef = useRef(null);
  const requestRef = useRef(null);
  const messagesRef = useRef([]);
  const transcriptHandlerRef = useRef(null);
  const questionKey = `${questionIndex}:${question?.question_text || ''}`;
  const indicator = useMemo(() => {
    const matched = batch?.selectedIndicators?.find((item) => item.code === question?.indicator_code);
    return matched || batch?.indicator || {};
  }, [batch?.indicator, batch?.selectedIndicators, question?.indicator_code]);
  const status = voiceState.status;
  const statusMessage = voiceState.message;

  const speak = useCallback((text, sessionId = sessionIdRef.current) => (
    controllerRef.current?.speak(text, sessionId)
  ), []);

  const speakQuestion = useCallback(() => {
    if (!question) return;
    const choices = Object.entries(question.options || {}).map(([key, value]) => `Option ${key}: ${value}.`).join(' ');
    speak(`Question ${questionIndex + 1}. ${question.question_text}. ${choices}`);
  }, [question, questionIndex, speak]);

  const stopTutor = useCallback(() => {
    const sessionId = sessionIdRef.current;
    requestRef.current?.abort();
    requestRef.current = null;
    if (sessionId !== null) controllerRef.current?.endSession(sessionId);
    sessionIdRef.current = null;
    onStop?.();
  }, [onStop]);

  const processLearnerText = useCallback(async (text, sessionId) => {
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

    const learnerMessage = result.type === 'hint' ? result.text : result.text;
    setLiveText({ speaker: 'You', text: learnerMessage });
    const previous = messagesRef.current.slice(-4);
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
    requestRef.current?.abort();
    const request = new AbortController();
    requestRef.current = request;
    controllerRef.current.setStatus(sessionId, VOICE_STATUS.RESPONDING, 'Tutor is thinking about this question.');
    try {
      const reply = await postTutorMessage(fetch, TUTOR_URL, payload, request.signal);
      if (!controllerRef.current?.isCurrent(sessionId) || requestRef.current !== request) return;
      const next = [...previous, { role: 'user', content: learnerMessage }, { role: 'assistant', content: reply }].slice(-6);
      messagesRef.current = next;
      setMessages(next);
      setLiveText({ speaker: 'Tutor', text: reply });
      speak(reply, sessionId);
    } catch (error) {
      if (error.name === 'AbortError' || !controllerRef.current?.isCurrent(sessionId)) return;
      controllerRef.current.setStatus(sessionId, VOICE_STATUS.ERROR,
        `${error.message || 'The tutor could not respond.'} Try again, or use the visible choices.`);
    }
  }, [batch?.level, batch?.subject, indicator, question, revealed, selectedOption, speak, speakQuestion, stopTutor]);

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
    requestRef.current?.abort();
    requestRef.current = null;
    messagesRef.current = [];
    setMessages([]);
    setLiveText(null);
    if (!active || !question || !canUseVoiceTutor(mode, isReviewMode)) {
      if (sessionIdRef.current !== null) controllerRef.current?.endSession(sessionIdRef.current);
      sessionIdRef.current = null;
      return undefined;
    }
    const sessionId = controllerRef.current?.beginSession();
    sessionIdRef.current = sessionId;
    speakQuestion();
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
      if (sessionIdRef.current === sessionId) sessionIdRef.current = null;
      controllerRef.current?.endSession(sessionId);
    };
  }, [active, questionKey, mode, isReviewMode, question, speakQuestion]);

  useEffect(() => {
    requestRef.current?.abort();
    requestRef.current = null;
  }, [revealed]);

  useEffect(() => {
    if (!active || !revealed || !question || !sessionIdRef.current) return;
    const correctText = question.options?.[question.correct_answer] || '';
    speak(`The correct answer is option ${question.correct_answer}${correctText ? `, ${correctText}` : ''}. ${question.explanation || ''}`);
  }, [active, revealed, question, speak]);

  const acceptVoiceConsent = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setPermissionError('Microphone access requires a supported browser on HTTPS or localhost. You can continue using the on-screen choices.');
      return;
    }
    setPermissionPending(true);
    setPermissionError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setConsentGranted(true);
      setConsentRequested(false);
      onStart?.();
    } catch (error) {
      setPermissionError(error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError'
        ? 'Microphone access was denied. Allow it in browser settings, then try again.'
        : error?.name === 'NotFoundError'
          ? 'No microphone was found. Connect one, or choose an answer on screen.'
          : 'The microphone could not be opened. Check its connection and try again.');
    } finally { setPermissionPending(false); }
  };

  const requestVoiceStart = () => {
    if (consentGranted) onStart?.();
    else setConsentRequested(true);
  };

  const handleMic = () => {
    const sessionId = sessionIdRef.current;
    if ([VOICE_STATUS.LISTENING, VOICE_STATUS.PROCESSING].includes(status)) {
      controllerRef.current?.stopListening(sessionId);
    } else if (status !== VOICE_STATUS.RESPONDING) {
      dispatch({ type: 'CLEAR_ANSWER', sessionId });
      controllerRef.current?.listen(sessionId);
    }
  };

  const toggleNarrationPause = () => {
    if (status === VOICE_STATUS.PAUSED) controllerRef.current?.resumeSpeech(sessionIdRef.current);
    else controllerRef.current?.pauseSpeech(sessionIdRef.current);
  };

  const confirmCandidate = () => {
    const option = voiceState.candidate?.option;
    if (!option || !Object.hasOwn(question?.options || {}, option)) return;
    onSelectOption(option);
    controllerRef.current?.setStatus(sessionIdRef.current, VOICE_STATUS.READY,
      `Option ${option} selected. Use Check and Reveal on screen when ready.`, { candidate: null });
  };

  const submitTypedMessage = (event) => {
    event.preventDefault();
    const text = input.trim();
    if (!text || [VOICE_STATUS.RESPONDING, VOICE_STATUS.SPEAKING].includes(status)) return;
    setInput('');
    processLearnerText(text, sessionIdRef.current);
  };

  if (!active) {
    if (consentRequested) return (
      <section className="projection-voice-consent" aria-labelledby="projection-voice-consent-title">
        <div className="projection-voice-consent-copy"><span className="projection-voice-consent-icon" aria-hidden="true"><Mic size={19} /></span><div>
          <strong id="projection-voice-consent-title">Allow voice tutoring?</strong>
          <p>Your browser may send microphone audio to its speech service. Genesis Learn sends recognized text to the tutor and does not save microphone audio. Continue to see the browser permission request.</p>
          {permissionError && <p className="projection-voice-consent-error" role="alert">{permissionError}</p>}
        </div></div>
        <div className="projection-voice-consent-actions">
          <button type="button" className="projection-voice-consent-cancel" onClick={() => setConsentRequested(false)} disabled={permissionPending}>Cancel</button>
          <button type="button" className="projection-voice-tutor-start" onClick={acceptVoiceConsent} disabled={permissionPending}><Mic size={17} aria-hidden="true" /><span>{permissionPending ? 'Waiting for permission' : 'Continue'}</span></button>
        </div>
      </section>
    );
    return <section className="projection-voice-tutor projection-voice-tutor--inactive" aria-label="Interactive voice tutor">
      <div className="projection-voice-tutor-copy"><span className="projection-voice-tutor-icon" aria-hidden="true"><Volume2 size={19} /></span><div><strong>Voice tutor</strong><p>Speech may be processed online by your browser.</p></div></div>
      <button className="projection-voice-tutor-start" type="button" onClick={requestVoiceStart} aria-label="Start voice tutor"><Mic size={17} aria-hidden="true" /><span>Start voice tutor</span></button>
    </section>;
  }

  const busy = [VOICE_STATUS.SPEAKING, VOICE_STATUS.PROCESSING, VOICE_STATUS.RESPONDING].includes(status);
  return <section className={`projection-voice-tutor projection-voice-tutor--active${conversationExpanded ? ' is-expanded' : ''}`} aria-label="Interactive voice tutor">
    <div className="projection-voice-tutor-header">
      <div className="projection-voice-tutor-copy"><span className={`projection-voice-tutor-icon is-${status}`} aria-hidden="true">{status === VOICE_STATUS.RESPONDING ? <LoaderCircle size={19} className="projection-voice-spinner" /> : status === VOICE_STATUS.LISTENING ? <Mic size={19} /> : <MessageCircle size={19} />}</span>
        <div className="projection-voice-tutor-status"><strong>{status === VOICE_STATUS.LISTENING ? "I'm listening" : status === VOICE_STATUS.SPEAKING ? 'Tutor speaking' : status === VOICE_STATUS.PAUSED ? 'Read-aloud paused' : status === VOICE_STATUS.PROCESSING ? 'Processing' : status === VOICE_STATUS.RESPONDING ? 'Tutor responding' : status === VOICE_STATUS.ERROR || status === VOICE_STATUS.READY ? 'Microphone off' : 'Voice tutor'}</strong><p aria-live="polite">{statusMessage}</p></div>
      </div>
      <div className="projection-voice-tutor-actions">
        <button type="button" className={`projection-voice-control projection-voice-mic-control${status === VOICE_STATUS.LISTENING ? ' is-listening' : ''}`} onClick={handleMic} aria-label={status === VOICE_STATUS.LISTENING ? 'Stop listening' : status === VOICE_STATUS.PROCESSING ? 'Cancel microphone preparation' : 'Speak'} aria-pressed={status === VOICE_STATUS.LISTENING} title={status === VOICE_STATUS.LISTENING ? 'Stop listening' : 'Speak'} disabled={status === VOICE_STATUS.RESPONDING}><Mic size={18} aria-hidden="true" /><span>{status === VOICE_STATUS.LISTENING ? 'Stop' : 'Speak'}</span></button>
        {[VOICE_STATUS.SPEAKING, VOICE_STATUS.PAUSED].includes(status) && <button type="button" className="projection-voice-control" onClick={toggleNarrationPause} aria-label={status === VOICE_STATUS.PAUSED ? 'Resume narration' : 'Pause narration'} title={status === VOICE_STATUS.PAUSED ? 'Resume narration' : 'Pause narration'}>{status === VOICE_STATUS.PAUSED ? <Play size={17} aria-hidden="true" /> : <Pause size={17} aria-hidden="true" />}</button>}
        <button type="button" className="projection-voice-control" onClick={speakQuestion} aria-label="Replay question" title="Replay question"><Volume2 size={17} aria-hidden="true" /></button>
        <button type="button" className="projection-voice-control projection-voice-chat-toggle" onClick={() => setConversationExpanded((value) => !value)} aria-expanded={conversationExpanded} aria-label={conversationExpanded ? 'Hide conversation' : 'Open conversation'} title={conversationExpanded ? 'Hide conversation' : 'Open conversation'}>{conversationExpanded ? <ChevronUp size={17} /> : <MessageCircle size={17} />}</button>
        <button type="button" className="projection-voice-stop" onClick={stopTutor} aria-label="Stop voice tutor" title="Stop voice tutor"><Square size={14} aria-hidden="true" /><span>Stop</span></button>
      </div>
    </div>
    {liveText && !conversationExpanded && <div className="projection-voice-live-text" aria-live="polite" aria-atomic="true">
      <span>{liveText.speaker}</span>
      <p>{liveText.text}</p>
    </div>}
    {voiceState.candidate && <div className="projection-voice-confirm" role="group" aria-label="Confirm spoken answer">
      <p>I heard <strong>Option {voiceState.candidate.option}: {question?.options?.[voiceState.candidate.option]}</strong>. Is that your answer?</p>
      <button type="button" onClick={confirmCandidate}>Confirm answer</button>
      <button type="button" onClick={() => { dispatch({ type: 'CLEAR_ANSWER', sessionId: sessionIdRef.current }); controllerRef.current?.listen(sessionIdRef.current); }}>Retry</button>
    </div>}
    {conversationExpanded && <div className="projection-voice-conversation">
      <p className="projection-voice-privacy">Your browser may process speech on this device or through its speech service. Genesis Learn receives transcript text; this app does not save microphone audio.</p>
      {messages.length > 0 && <ol className="projection-voice-transcript" aria-label="Recent voice conversation">{messages.slice(-4).map((message, index) => <li key={`${message.role}-${index}`} className={`is-${message.role}`}><span>{message.role === 'user' ? 'You' : 'Tutor'}</span><p>{message.content}</p></li>)}</ol>}
      <form className="projection-voice-text-form" onSubmit={submitTypedMessage}>
        <label className="projection-voice-sr-only" htmlFor="projection-voice-message">Ask the tutor about this question</label>
        <input id="projection-voice-message" type="text" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask for a hint or explanation" maxLength={600} disabled={busy} />
        <button type="submit" disabled={!input.trim() || busy} aria-label="Send question to tutor"><Send size={17} aria-hidden="true" /><span>Ask</span></button>
      </form>
    </div>}
  </section>;
}
