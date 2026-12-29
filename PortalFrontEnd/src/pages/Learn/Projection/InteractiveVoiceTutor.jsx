import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { BookOpenText, ChevronRight, ChevronUp, LoaderCircle, MessageCircle, Mic, Pause, Play, Send, SlidersHorizontal, Square, Trash2, Volume2, X } from 'lucide-react';
import {
  VOICE_STATUS, VoiceSessionController, buildTutorPayload, canUseVoiceTutor,
  canSendTutorRequest, initialVoiceState, interpretLearnerUtterance,
  MAX_TUTOR_REQUESTS_PER_QUESTION, postTutorMessage, voiceTutorReducer,
} from './voiceTutorCore';
import {
  buildQuestionNarrationParts,
  buildQuestionSpeechText,
  fetchAndCacheQuestionAudio,
  getCachedQuestionAudio,
  getInFlightQuestionAudio,
  getQuestionBatchId,
} from '../../../utils/questionAudioCache';

const TUTOR_URL = '/api/ai-coach/question-generator/public/tutor/';
const AI_VOICE_URL = '/api/ai-coach/question-generator/public/tutor/speech/';
const TRANSCRIPTION_URL = '/api/ai-coach/question-generator/public/tutor/transcribe/';
const TTS_REQUEST_ID_HEADER = 'X-Voice-Tutor-Request-ID';
const TTS_CLIENT_REQUEST_ID_HEADER = 'X-Voice-Tutor-Client-Request-ID';
const VOICE_SETTINGS_STORAGE_KEY = 'genesis-voice-tutor-audio-settings-v1';
const SPEECH_RATES = [0.9, 1, 1.1];
const MAX_RECORDING_DURATION_MS = 20_000;
const SELECTION_HELP_PROMPTS = [
  { intent: 'simplify_selection', label: 'Explain it more simply' },
//   { intent: 'context_selection', label: 'What does it mean here?' },
//   { intent: 'example_selection', label: 'Give me an example' },
];
const QUESTION_HELP_PROMPTS = [
  { message: 'Please explain the question more simply without solving it.', label: 'Explain it more simply' },
  // { message: 'Tell me exactly what this question is asking me to do, without giving the answer.', label: 'What am I being asked to do?' },
  // { message: 'Give me one small hint about how to think through the question, without giving the answer.', label: 'Give me a hint' },
];
const RECORDING_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/ogg;codecs=opus',
  'audio/mp4;codecs=mp4a.40.2',
  'audio/webm',
  'audio/mp4',
];

function chooseRecordingMimeType(Recorder) {
  if (typeof Recorder?.isTypeSupported !== 'function') return '';
  return RECORDING_MIME_TYPES.find((mimeType) => Recorder.isTypeSupported(mimeType)) || '';
}

function recordingExtension(mimeType) {
  const baseType = String(mimeType || '').split(';', 1)[0].trim().toLowerCase();
  return {
    'audio/aac': 'aac',
    'audio/flac': 'flac',
    'audio/mp3': 'mp3',
    'audio/mp4': 'm4a',
    'audio/mpeg': 'mp3',
    'audio/ogg': 'ogg',
    'audio/wav': 'wav',
    'audio/webm': 'webm',
    'audio/x-m4a': 'm4a',
    'audio/x-wav': 'wav',
  }[baseType] || '';
}

function formatRecordingTime(milliseconds = 0) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function logTtsTiming({
  requestId, clientRequestId, stage, durationMs, elapsedMs, inputCharacters,
  audioOutputBytes = 0, httpStatus = null, providerErrorCategory = 'none',
}) {
  console.info('Voice tutor TTS timing', {
    request_id: requestId,
    client_request_id: clientRequestId,
    stage,
    duration_ms: Number(durationMs.toFixed(3)),
    elapsed_ms: elapsedMs === undefined ? undefined : Number(elapsedMs.toFixed(3)),
    input_characters: inputCharacters,
    audio_output_bytes: audioOutputBytes,
    http_status: httpStatus,
    provider_error_category: providerErrorCategory,
  });
}

function readVoiceSettings() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(VOICE_SETTINGS_STORAGE_KEY) || '{}');
    return {
      aiVoice: ['Kore', 'Aoede', 'Puck', 'Zephyr', 'Charon'].includes(saved.aiVoice) ? saved.aiVoice : 'Kore',
      voiceURI: typeof saved.voiceURI === 'string' ? saved.voiceURI : '',
      rate: SPEECH_RATES.includes(Number(saved.rate)) ? Number(saved.rate) : 1,
    };
  } catch { return { aiVoice: 'Kore', voiceURI: '', rate: 1 }; }
}

function MicrophoneInputMeter({ stream }) {
  const canvasRef = useRef(null);
  const [decibelLevel, setDecibelLevel] = useState(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    let audioContext = null;
    let source = null;
    let analyser = null;
    let animationFrame = 0;
    let lastLevelUpdate = 0;

    const releaseResources = () => {
      source?.disconnect();
      analyser?.disconnect();
      if (audioContext && audioContext.state !== 'closed') {
        audioContext.close().catch(() => {});
      }
    };

    const startMeter = async () => {
      const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
      if (!stream || !AudioContextConstructor) {
        setUnavailable(true);
        return;
      }

      try {
        audioContext = new AudioContextConstructor();
        if (audioContext.state === 'suspended') await audioContext.resume();
        if (!active) {
          releaseResources();
          return;
        }

        source = audioContext.createMediaStreamSource(stream);
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const samples = new Uint8Array(analyser.fftSize);
        const canvas = canvasRef.current;
        const drawingContext = canvas?.getContext('2d');
        if (!canvas || !drawingContext) throw new Error('Microphone waveform canvas is unavailable.');
        const waveColor = window.getComputedStyle(canvas).color;

        const drawWaveform = (timestamp) => {
          if (!active) return;
          analyser.getByteTimeDomainData(samples);

          const bounds = canvas.getBoundingClientRect();
          const pixelRatio = window.devicePixelRatio || 1;
          const width = Math.max(1, Math.round(bounds.width * pixelRatio));
          const height = Math.max(1, Math.round(bounds.height * pixelRatio));
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }

          drawingContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
          drawingContext.clearRect(0, 0, bounds.width, bounds.height);
          drawingContext.beginPath();
          let energy = 0;
          for (let index = 0; index < samples.length; index += 1) {
            const amplitude = (samples[index] - 128) / 128;
            const x = (index / (samples.length - 1)) * bounds.width;
            const y = (bounds.height / 2) - amplitude * (bounds.height * 0.44);
            energy += amplitude * amplitude;
            if (index === 0) drawingContext.moveTo(x, y);
            else drawingContext.lineTo(x, y);
          }
          drawingContext.strokeStyle = waveColor;
          drawingContext.lineWidth = 1.75;
          drawingContext.lineCap = 'round';
          drawingContext.stroke();

          if (timestamp - lastLevelUpdate >= 150) {
            const rms = Math.sqrt(energy / samples.length);
            const level = Math.max(-60, Math.min(0, Math.round(20 * Math.log10(Math.max(rms, 0.001)))));
            setDecibelLevel(level);
            lastLevelUpdate = timestamp;
          }
          animationFrame = window.requestAnimationFrame(drawWaveform);
        };

        animationFrame = window.requestAnimationFrame(drawWaveform);
      } catch {
        if (active) setUnavailable(true);
        releaseResources();
      }
    };

    startMeter();
    return () => {
      active = false;
      window.cancelAnimationFrame(animationFrame);
      releaseResources();
    };
  }, [stream]);

  const accessibleLevel = unavailable
    ? 'Microphone input level unavailable'
    : decibelLevel === null
      ? 'Microphone input level starting'
      : `Microphone input level ${decibelLevel} dBFS`;

  return <div className="projection-voice-input-meter" role="img" aria-label={accessibleLevel}>
    <span aria-hidden="true">Mic level</span>
    <canvas ref={canvasRef} aria-hidden="true" />
    <span className="projection-voice-input-meter-value" aria-hidden="true">
      {unavailable ? 'Unavailable' : decibelLevel === null ? 'Starting…' : `${decibelLevel} dBFS`}
    </span>
  </div>;
}

export default function InteractiveVoiceTutor({
  active, mode = 'interactive', isReviewMode = false, onStart, onStop, batch, question,
  questionIndex, selectedOption, revealed, onSelectOption, questionHelpRequestId = 0,
  mobileAction = null, mobileSheetOpen = false, autoReadOnNext = true,
}) {
  const [voiceState, dispatch] = useReducer(voiceTutorReducer, initialVoiceState);
  const [input, setInput] = useState('');
  const [liveText, setLiveText] = useState(null);
  const [messages, setMessages] = useState([]);
  const [selectionAction, setSelectionAction] = useState(null);
  const [selectionDialogOpen, setSelectionDialogOpen] = useState(false);
  const [selectionTextExpanded, setSelectionTextExpanded] = useState(false);
  const [selectionHelpAcknowledged, setSelectionHelpAcknowledged] = useState(false);
  const [selectionHelp, setSelectionHelp] = useState({
    selectedText: '', targetType: 'selection', reply: '', loading: false, error: '',
  });
  const [conversationExpanded, setConversationExpanded] = useState(false);
  const [settingsExpanded, setSettingsExpanded] = useState(false);
  const [consentRequested, setConsentRequested] = useState(false);
  const [consentGranted, setConsentGranted] = useState(false);
  const [permissionPending, setPermissionPending] = useState(false);
  const [permissionError, setPermissionError] = useState('');
  const [recordingPhase, setRecordingPhase] = useState('idle');
  const [recordingElapsedMs, setRecordingElapsedMs] = useState(0);
  const [recordedDurationMs, setRecordedDurationMs] = useState(0);
  const [recordedAudio, setRecordedAudio] = useState(null);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState('');
  const [recordingStream, setRecordingStream] = useState(null);
  const [recordingError, setRecordingError] = useState('');
  const [recordingPlaybackPlaying, setRecordingPlaybackPlaying] = useState(false);
  const [playbackPosition, setPlaybackPosition] = useState(0);
  const [playbackDuration, setPlaybackDuration] = useState(0);
  const [autoReadQuestions, setAutoReadQuestions] = useState(false);
  const [voiceSettings, setVoiceSettings] = useState(readVoiceSettings);
  const [requestsRemaining, setRequestsRemaining] = useState(MAX_TUTOR_REQUESTS_PER_QUESTION);
  const controllerRef = useRef(null);
  const sessionIdRef = useRef(null);
  const requestRef = useRef(null);
  const speechRequestRef = useRef(null);
  const speechAudioRef = useRef(null);
  const speechAudioUrlRef = useRef(null);
  const speechRunRef = useRef(0);
  const recordingAudioRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const recordingChunksRef = useRef([]);
  const recordingStartTimeRef = useRef(0);
  const recordingTimeoutRef = useRef(null);
  const recordingIntervalRef = useRef(null);
  const recordingAutoStoppedRef = useRef(false);
  const transcriptionRequestRef = useRef(null);
  const voiceSettingsRef = useRef(voiceSettings);
  const messagesRef = useRef([]);
  const requestCountRef = useRef(0);
  const requestCountsByQuestionRef = useRef(new Map());
  const autoReadQuestionsRef = useRef(false);
  const answerConfirmationRef = useRef(null);
  const chatInputRef = useRef(null);
  const voiceSelectRef = useRef(null);
  const selectionDialogRef = useRef(null);
  const selectionDialogCloseRef = useRef(null);
  const handledQuestionHelpRequestRef = useRef(questionHelpRequestId);
  const handledMobileActionRef = useRef(null);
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
      controllerRef.current?.setStatus(sessionId, VOICE_STATUS.READY, 'AI speech stopped. Tap Record when you are ready.');
    }
  }, []);

  const releaseRecordingResources = useCallback(() => {
    window.clearTimeout(recordingTimeoutRef.current);
    window.clearInterval(recordingIntervalRef.current);
    recordingTimeoutRef.current = null;
    recordingIntervalRef.current = null;

    const recorder = mediaRecorderRef.current;
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onerror = null;
      recorder.onstop = null;
      if (recorder.state !== 'inactive') {
        try { recorder.stop(); } catch { /* The browser may have stopped capture already. */ }
      }
    }
    mediaRecorderRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
    transcriptionRequestRef.current?.abort();
    transcriptionRequestRef.current = null;
    recordingAudioRef.current?.pause();
    recordingChunksRef.current = [];
    recordingStartTimeRef.current = 0;
  }, []);

  const discardRecording = useCallback(() => {
    releaseRecordingResources();
    setRecordingPhase('idle');
    setRecordingElapsedMs(0);
    setRecordedDurationMs(0);
    setRecordedAudio(null);
    setRecordingStream(null);
    setRecordingError('');
    setRecordingPlaybackPlaying(false);
    setPlaybackPosition(0);
    setPlaybackDuration(0);
  }, [releaseRecordingResources]);

  useEffect(() => {
    if (!recordedAudio) {
      setRecordedAudioUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(recordedAudio);
    setRecordedAudioUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [recordedAudio]);

  useEffect(() => () => releaseRecordingResources(), [releaseRecordingResources]);

  const speak = useCallback(async (text, sessionId = sessionIdRef.current) => {
    const speechText = buildQuestionSpeechText(text);
    if (!speechText || !controllerRef.current?.isCurrent(sessionId)) return false;

    cancelAiSpeech();
    controllerRef.current.stopSpeech(sessionId);
    const run = speechRunRef.current;
    const batchId = getQuestionBatchId(batch);
    const requestStartedAt = performance.now();
    const clientRequestId = window.crypto?.randomUUID?.()
      || `tts-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const inputCharacters = Array.from(speechText).length;
    let requestId = null;
    let responseHeadersAt = null;
    let audioOutputBytes = 0;
    let playbackRequestedAt = null;
    let playbackStartedAt = null;
    let httpStatus = null;
    const abort = new AbortController();
    speechRequestRef.current = abort;
    try {
      let audioBlob = await getCachedQuestionAudio(batchId, speechText);
      if (run !== speechRunRef.current || !controllerRef.current?.isCurrent(sessionId)) return false;
      if (audioBlob) {
        audioOutputBytes = audioBlob.size;
        logTtsTiming({
          requestId,
          clientRequestId,
          stage: 'tts_cache_hit',
          durationMs: performance.now() - requestStartedAt,
          elapsedMs: performance.now() - requestStartedAt,
          inputCharacters,
          audioOutputBytes,
        });
      } else {
        controllerRef.current.setStatus(sessionId, VOICE_STATUS.RESPONDING, 'Preparing natural AI speech…');
        logTtsTiming({
          requestId,
          clientRequestId,
          stage: 'tts_request_initiated',
          durationMs: 0,
          elapsedMs: 0,
          inputCharacters,
        });
        const inFlight = getInFlightQuestionAudio(batchId, speechText);
        const result = await (inFlight || fetchAndCacheQuestionAudio({
          batchId,
          speechText,
          voice: voiceSettingsRef.current.aiVoice,
          signal: abort.signal,
          clientRequestId,
        }));
        audioBlob = result.blob;
        requestId = result.requestId || null;
        httpStatus = result.httpStatus || null;
        responseHeadersAt = result.responseHeadersAt || performance.now();
        const audioBlobReceivedAt = performance.now();
        audioOutputBytes = audioBlob.size;
        logTtsTiming({
          requestId,
          clientRequestId,
          stage: 'tts_audio_blob_received',
          durationMs: audioBlobReceivedAt - responseHeadersAt,
          elapsedMs: audioBlobReceivedAt - requestStartedAt,
          inputCharacters,
          audioOutputBytes,
          httpStatus,
        });
      }
      if (run !== speechRunRef.current || !controllerRef.current?.isCurrent(sessionId)) return false;
      speechRequestRef.current = null;
      const audioUrl = URL.createObjectURL(audioBlob);
      speechAudioUrlRef.current = audioUrl;
      const audio = new Audio(audioUrl);
      speechAudioRef.current = audio;
      audio.onplay = () => {
        playbackStartedAt = performance.now();
        logTtsTiming({
          requestId,
          clientRequestId,
          stage: 'tts_audio_playback_started',
          durationMs: playbackStartedAt - playbackRequestedAt,
          elapsedMs: playbackStartedAt - requestStartedAt,
          inputCharacters,
          audioOutputBytes,
          httpStatus,
        });
        controllerRef.current?.setStatus(sessionId, VOICE_STATUS.SPEAKING, 'Tutor speaking with AI voice. Listening is off until you tap Record.');
      };
      audio.onended = () => {
        if (run !== speechRunRef.current) return;
        const playbackCompletedAt = performance.now();
        logTtsTiming({
          requestId,
          clientRequestId,
          stage: 'tts_audio_playback_completed',
          durationMs: playbackStartedAt === null ? 0 : playbackCompletedAt - playbackStartedAt,
          elapsedMs: playbackCompletedAt - requestStartedAt,
          inputCharacters,
          audioOutputBytes,
          httpStatus,
        });
        speechAudioRef.current = null;
        speechAudioUrlRef.current = null;
        URL.revokeObjectURL(audioUrl);
        controllerRef.current?.setStatus(sessionId, VOICE_STATUS.READY, 'AI voice finished. Tap Record when you are ready.');
      };
      audio.onerror = () => {
        if (run !== speechRunRef.current) return;
        const playbackErrorAt = performance.now();
        logTtsTiming({
          requestId,
          clientRequestId,
          stage: 'tts_audio_playback_error',
          durationMs: playbackRequestedAt === null ? 0 : playbackErrorAt - playbackRequestedAt,
          elapsedMs: playbackErrorAt - requestStartedAt,
          inputCharacters,
          audioOutputBytes,
          httpStatus,
          providerErrorCategory: 'audio_playback_error',
        });
        cancelAiSpeech();
        controllerRef.current?.speak(text, sessionId, 'AI audio could not play; using your device voice for this turn.');
      };
      playbackRequestedAt = performance.now();
      logTtsTiming({
        requestId,
        clientRequestId,
        stage: 'tts_audio_playback_requested',
        durationMs: 0,
        elapsedMs: playbackRequestedAt - requestStartedAt,
        inputCharacters,
        audioOutputBytes,
        httpStatus,
      });
      await audio.play();
      return true;
    } catch (error) {
      const failedAt = performance.now();
      httpStatus = httpStatus ?? error.httpStatus ?? null;
      requestId = requestId ?? error.requestId ?? null;
      responseHeadersAt = responseHeadersAt ?? error.responseHeadersAt ?? null;
      logTtsTiming({
        requestId,
        clientRequestId,
        stage: error.name === 'AbortError' ? 'tts_request_aborted' : 'tts_request_failed',
        durationMs: failedAt - requestStartedAt,
        elapsedMs: failedAt - requestStartedAt,
        inputCharacters,
        audioOutputBytes,
        httpStatus,
        providerErrorCategory: error.name === 'AbortError'
          ? 'aborted'
          : responseHeadersAt === null
            ? 'network_or_fetch_error'
            : playbackRequestedAt === null
              ? 'response_or_blob_error'
              : 'audio_playback_error',
      });
      if (error.name === 'AbortError' || run !== speechRunRef.current || !controllerRef.current?.isCurrent(sessionId)) return false;
      cancelAiSpeech();
      return controllerRef.current?.speak(text, sessionId, 'AI voice is unavailable; using your device voice for this turn.');
    }
  }, [batch, cancelAiSpeech]);

  const questionNarrationKey = question
    ? JSON.stringify(buildQuestionNarrationParts(question, questionIndex))
    : '[]';
  const questionNarration = useMemo(() => JSON.parse(questionNarrationKey), [questionNarrationKey]);
  const speakQuestion = useCallback(() => {
    if (questionNarration.length) speak(questionNarration);
  }, [questionNarration, speak]);

  const handleReadQuestion = useCallback(() => {
    if (autoReadOnNext && !autoReadQuestionsRef.current) {
      autoReadQuestionsRef.current = true;
      setAutoReadQuestions(true);
    }
    speakQuestion();
  }, [autoReadOnNext, speakQuestion]);

  useEffect(() => {
    if (!autoReadOnNext && autoReadQuestionsRef.current) {
      autoReadQuestionsRef.current = false;
      setAutoReadQuestions(false);
    }
  }, [autoReadOnNext]);

  const stopRecording = useCallback((automatic = false) => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;

    window.clearTimeout(recordingTimeoutRef.current);
    window.clearInterval(recordingIntervalRef.current);
    recordingTimeoutRef.current = null;
    recordingIntervalRef.current = null;
    recordingAutoStoppedRef.current = automatic;
    setRecordingPhase('stopping');
    const sessionId = sessionIdRef.current;
    controllerRef.current?.setStatus(sessionId, VOICE_STATUS.PROCESSING,
      automatic ? '20 seconds reached. Finishing your recording…' : 'Finishing your recording…');
    try {
      recorder.stop();
    } catch {
      setRecordingError('The recording could not be stopped. Please try again.');
      setRecordingPhase('idle');
      releaseRecordingResources();
    }
  }, [releaseRecordingResources]);

  const beginRecording = useCallback(async (fromConsent = false) => {
    if (['starting', 'recording', 'stopping', 'submitting'].includes(recordingPhase)) return;
    const Recorder = typeof window !== 'undefined' ? window.MediaRecorder : null;
    if (!navigator.mediaDevices?.getUserMedia || !Recorder) {
      const message = 'Voice recording is not supported here. You can use typed tutor help instead.';
      if (fromConsent) setPermissionError(message);
      else setRecordingError(message);
      return;
    }

    setPermissionPending(true);
    setPermissionError('');
    setRecordingError('');
    setRecordingPhase('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const sessionId = sessionIdRef.current;
      if (!sessionId || !controllerRef.current?.isCurrent(sessionId)) {
        stream.getTracks().forEach((track) => track.stop());
        setRecordingPhase('idle');
        return;
      }

      cancelAiSpeech();
      controllerRef.current.stopSpeech(sessionId);
      dispatch({ type: 'CLEAR_ANSWER', sessionId });
      recordingChunksRef.current = [];
      recordingAutoStoppedRef.current = false;

      const mimeType = chooseRecordingMimeType(Recorder);
      const recorder = mimeType ? new Recorder(stream, { mimeType }) : new Recorder(stream);
      mediaRecorderRef.current = recorder;
      mediaStreamRef.current = stream;
      setRecordingStream(stream);
      recordingStartTimeRef.current = Date.now();

      recorder.ondataavailable = (event) => {
        if (event.data?.size) recordingChunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        if (mediaRecorderRef.current !== recorder) return;
        const message = 'The recording stopped unexpectedly. Please record it again.';
        setRecordingError(message);
        setRecordingPhase('idle');
        setRecordingStream(null);
        controllerRef.current?.setStatus(sessionId, VOICE_STATUS.ERROR, message);
        releaseRecordingResources();
      };
      recorder.onstop = () => {
        const chunks = recordingChunksRef.current;
        const type = recorder.mimeType || chunks.find((chunk) => chunk.type)?.type || '';
        const blob = new Blob(chunks, { type });
        const elapsed = Math.min(Date.now() - recordingStartTimeRef.current, MAX_RECORDING_DURATION_MS);
        const stoppedAtLimit = recordingAutoStoppedRef.current;
        recordingChunksRef.current = [];
        recordingStartTimeRef.current = 0;
        mediaRecorderRef.current = null;
        window.clearTimeout(recordingTimeoutRef.current);
        window.clearInterval(recordingIntervalRef.current);
        recordingTimeoutRef.current = null;
        recordingIntervalRef.current = null;
        mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        setRecordingStream(null);
        setRecordingElapsedMs(elapsed);
        setRecordedDurationMs(elapsed);

        if (!controllerRef.current?.isCurrent(sessionId)) return;
        if (!blob.size || !recordingExtension(blob.type)) {
          const message = blob.size
            ? 'This browser created an audio format that cannot be submitted. Try another browser.'
            : 'No audio was captured. Check the microphone and record again.';
          setRecordingError(message);
          setRecordingPhase('idle');
          controllerRef.current.setStatus(sessionId, VOICE_STATUS.ERROR, message);
          return;
        }

        setRecordedAudio(blob);
        setRecordingError('');
        setRecordingPhase('review');
        controllerRef.current.setStatus(sessionId, VOICE_STATUS.READY,
          stoppedAtLimit
            ? '20 seconds reached. Play back your recording, then submit it.'
            : 'Recording stopped. Play it back, then submit it.');
      };

      recorder.start();
      setConsentGranted(true);
      setConsentRequested(false);
      setRecordingElapsedMs(0);
      controllerRef.current.setStatus(sessionId, VOICE_STATUS.LISTENING,
        'Recording on this device. Stop when you are done; it stops automatically at 20 seconds.');
      setRecordingPhase('recording');

      recordingIntervalRef.current = window.setInterval(() => {
        const elapsed = Date.now() - recordingStartTimeRef.current;
        setRecordingElapsedMs(Math.min(elapsed, MAX_RECORDING_DURATION_MS));
        if (elapsed >= MAX_RECORDING_DURATION_MS) stopRecording(true);
      }, 100);
      recordingTimeoutRef.current = window.setTimeout(
        () => stopRecording(true),
        MAX_RECORDING_DURATION_MS,
      );
    } catch (error) {
      releaseRecordingResources();
      setRecordingStream(null);
      setRecordingPhase('idle');
      const message = error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError'
        ? 'Microphone access was denied. Allow it in browser settings, then try again.'
        : error?.name === 'NotFoundError'
          ? 'No microphone was found. Connect one, or use typed tutor help.'
          : error?.name === 'NotReadableError'
            ? 'The microphone is busy or unavailable. Close other apps using it and try again.'
            : 'The microphone could not be opened. Check its connection and try again.';
      if (fromConsent) setPermissionError(message);
      else {
        setRecordingError(message);
        const sessionId = sessionIdRef.current;
        controllerRef.current?.setStatus(sessionId, VOICE_STATUS.ERROR, message);
      }
    } finally {
      setPermissionPending(false);
    }
  }, [cancelAiSpeech, recordingPhase, releaseRecordingResources, stopRecording]);

  const requestRecording = () => {
    if (recordingPhase === 'recording') {
      stopRecording(false);
      return;
    }
    if (recordingPhase !== 'idle') return;
    if (!consentGranted) {
      setPermissionError('');
      setConsentRequested(true);
      return;
    }
    beginRecording();
  };

  const stopTutor = useCallback(() => {
    cancelAiSpeech();
    discardRecording();
    const sessionId = sessionIdRef.current;
    requestRef.current?.abort();
    requestRef.current = null;
    transcriptionRequestRef.current?.abort();
    transcriptionRequestRef.current = null;
    if (sessionId !== null) controllerRef.current?.endSession(sessionId);
    sessionIdRef.current = null;
    onStop?.();
  }, [cancelAiSpeech, discardRecording, onStop]);

  const processLearnerText = useCallback(async (text, sessionId, source = 'voice', requestOptions = {}) => {
    if (source !== 'selection' && !controllerRef.current?.isCurrent(sessionId)) return;
    const result = source === 'selection'
      ? { type: 'question', text }
      : interpretLearnerUtterance(text, question?.options || {});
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
    if (source !== 'selection' && lastLearnerMessage?.toLocaleLowerCase().replace(/\s+/g, ' ').trim() === normalizedMessage) {
      controllerRef.current.setStatus(sessionId, VOICE_STATUS.READY, 'I just answered that. Try rephrasing if you need a different explanation.');
      return;
    }
    if (!canSendTutorRequest(requestCountRef.current)) {
      const message = 'You have used the tutor help limit for this question. Continue with the on-screen choices, or move to another question for more help.';
      if (source === 'selection') {
        setSelectionHelp((current) => ({ ...current, loading: false, error: message }));
      } else {
        controllerRef.current.setStatus(sessionId, VOICE_STATUS.ERROR, message);
      }
      return;
    }
    if (source !== 'selection') setLiveText({ speaker: 'You', text: learnerMessage });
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
      helpIntent: requestOptions.helpIntent,
      selectedText: requestOptions.selectedText,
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
    if (source !== 'selection' || controllerRef.current?.isCurrent(sessionId)) {
      controllerRef.current?.setStatus(sessionId, VOICE_STATUS.RESPONDING, 'Tutor is thinking about this question.');
    }
    try {
      const reply = await postTutorMessage(fetch, TUTOR_URL, payload, request.signal);
      if ((source !== 'selection' && !controllerRef.current?.isCurrent(sessionId)) || requestRef.current !== request) return;
      const next = [...messagesRef.current, { role: 'assistant', content: reply }].slice(-6);
      messagesRef.current = next;
      setMessages(next);
      if (source === 'selection') {
        setSelectionHelp((current) => ({ ...current, reply, loading: false, error: '' }));
        if (controllerRef.current?.isCurrent(sessionId)) {
          controllerRef.current.setStatus(sessionId, VOICE_STATUS.READY, 'Your selected text explanation is ready.');
        }
      } else {
        setLiveText({ speaker: 'Tutor', text: reply });
        speak(reply, sessionId);
      }
      if (source === 'typed') setInput('');
    } catch (error) {
      if (error.name === 'AbortError' || (source !== 'selection' && !controllerRef.current?.isCurrent(sessionId))) return;
      if (source === 'selection') {
        setSelectionHelp((current) => ({ ...current, loading: false, error: error.message || 'The explanation could not be loaded. Please try again.' }));
      }
      if (controllerRef.current?.isCurrent(sessionId)) {
        controllerRef.current.setStatus(sessionId, VOICE_STATUS.ERROR,
          `${error.message || 'The tutor could not respond.'} Try again, or use the visible choices.`);
      }
    }
  }, [batch?.level, batch?.subject, indicator, questionKey, question?.correct_answer, question?.explanation, question?.indicator_code, question?.options, question?.question_text, revealed, selectedOption, speak, speakQuestion, stopTutor]);

  const submitRecordedAudio = useCallback(async () => {
    if (!recordedAudio || recordingPhase !== 'review' || transcriptionRequestRef.current) return;
    const extension = recordingExtension(recordedAudio.type);
    if (!extension) {
      setRecordingError('This recording format cannot be submitted. Record another clip or use typed tutor help.');
      return;
    }

    const sessionId = sessionIdRef.current;
    if (!controllerRef.current?.isCurrent(sessionId)) return;
    const request = new AbortController();
    const formData = new FormData();
    formData.append('audio', recordedAudio, `voice-response.${extension}`);
    transcriptionRequestRef.current = request;
    recordingAudioRef.current?.pause();
    setRecordingPlaybackPlaying(false);
    setRecordingError('');
    setRecordingPhase('submitting');
    controllerRef.current.setStatus(sessionId, VOICE_STATUS.PROCESSING, 'Sending your voice message to the tutor.');

    try {
      const response = await fetch(TRANSCRIPTION_URL, {
        method: 'POST',
        body: formData,
        signal: request.signal,
      });
      let payload = {};
      try { payload = await response.json(); } catch { payload = {}; }
      if (!response.ok) throw new Error(payload?.error || 'Voice transcription could not finish.');
      const transcript = typeof payload?.text === 'string' ? payload.text.trim() : '';
      if (!transcript) throw new Error('I could not hear clear words in that recording. Record it again or use typed tutor help.');
      if (!controllerRef.current?.isCurrent(sessionId) || transcriptionRequestRef.current !== request) return;

      transcriptionRequestRef.current = null;
      setRecordedAudio(null);
      setRecordedDurationMs(0);
      setRecordingPhase('idle');
      controllerRef.current.setStatus(sessionId, VOICE_STATUS.PROCESSING, 'I heard you. Sending your words to the tutor.', { transcript });
      await processLearnerText(transcript, sessionId);
    } catch (error) {
      if (error.name === 'AbortError' || !controllerRef.current?.isCurrent(sessionId)) return;
      const message = error.message || 'Voice transcription could not finish. You can retry or use typed tutor help.';
      setRecordingPhase('review');
      setRecordingError(message);
      controllerRef.current.setStatus(sessionId, VOICE_STATUS.ERROR, `${message} Your recording is still available to retry or delete.`);
    } finally {
      if (transcriptionRequestRef.current === request) transcriptionRequestRef.current = null;
    }
  }, [processLearnerText, recordedAudio, recordingPhase]);

  const toggleRecordingPlayback = () => {
    const audio = recordingAudioRef.current;
    if (!audio) return;
    if (audio.paused) {
      if (audio.ended) audio.currentTime = 0;
      audio.play().catch(() => setRecordingError('The recording could not be played on this device.'));
    } else {
      audio.pause();
    }
  };

  const deleteRecording = () => {
    discardRecording();
    controllerRef.current?.setStatus(sessionIdRef.current, VOICE_STATUS.READY, 'Recording deleted. Record again when you are ready.');
  };

  useEffect(() => {
    const controller = new VoiceSessionController({
      speechSynthesis: typeof window !== 'undefined' ? window.speechSynthesis : null,
      SpeechSynthesisUtterance: typeof window !== 'undefined' ? window.SpeechSynthesisUtterance : null,
      onState: dispatch,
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
    controllerRef.current?.setSpeechSettings(voiceSettings);
    try { window.localStorage.setItem(VOICE_SETTINGS_STORAGE_KEY, JSON.stringify(voiceSettings)); } catch { /* Settings remain available for this session. */ }
    cancelAiSpeech();
    controllerRef.current?.stopSpeech(sessionIdRef.current);
  }, [voiceSettings, cancelAiSpeech]);

  useEffect(() => {
    requestCountRef.current = requestCountsByQuestionRef.current.get(questionKey) || 0;
    setRequestsRemaining(Math.max(0, MAX_TUTOR_REQUESTS_PER_QUESTION - requestCountRef.current));
    setSelectionAction(null);
    setSelectionDialogOpen(false);
    setSelectionHelp({ selectedText: '', targetType: 'selection', reply: '', loading: false, error: '' });
  }, [questionKey]);

  useEffect(() => {
    const updateSelectedQuestionText = () => {
      const selection = window.getSelection();
      const selectedText = selection?.toString().trim() || '';
      const stem = document.querySelector('[data-question-text-selection="true"]');
      const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
      if (
        !stem
        || !range
        || !selectedText
        || selectedText.length > 200
        || !stem.contains(range.startContainer)
        || !stem.contains(range.endContainer)
      ) {
        setSelectionAction(null);
        return;
      }

      const bounds = range.getBoundingClientRect();
      const toolbarWidth = Math.min(300, window.innerWidth - 16);
      setSelectionAction({
        text: selectedText,
        left: Math.max(8, Math.min(window.innerWidth - toolbarWidth - 8, bounds.left + bounds.width / 2 - toolbarWidth / 2)),
        top: bounds.top > 56 ? bounds.top - 52 : bounds.bottom + 8,
      });
    };

    document.addEventListener('selectionchange', updateSelectedQuestionText);
    window.addEventListener('resize', updateSelectedQuestionText);
    return () => {
      document.removeEventListener('selectionchange', updateSelectedQuestionText);
      window.removeEventListener('resize', updateSelectedQuestionText);
    };
  }, [questionKey]);

  useEffect(() => {
    const dialog = selectionDialogRef.current;
    if (!dialog) return;
    if (selectionDialogOpen && !dialog.open) {
      dialog.showModal();
      selectionDialogCloseRef.current?.focus();
    } else if (!selectionDialogOpen && dialog.open) {
      dialog.close();
    }
  }, [selectionDialogOpen]);

  useEffect(() => {
    discardRecording();
  }, [active, questionKey, discardRecording]);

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
    if (!mobileSheetOpen || !mobileAction) {
      handledMobileActionRef.current = null;
      return;
    }

    if (mobileAction === 'read' && !active) {
      if (autoReadOnNext && !autoReadQuestionsRef.current) {
        autoReadQuestionsRef.current = true;
        setAutoReadQuestions(true);
      }
      onStart?.();
      return;
    }
    if (handledMobileActionRef.current === mobileAction) return;
    handledMobileActionRef.current = mobileAction;

    if (mobileAction === 'chat') {
      setConversationExpanded(true);
      setSettingsExpanded(false);
    } else if (mobileAction === 'settings') {
      setSettingsExpanded(true);
      setConversationExpanded(false);
    } else {
      setConversationExpanded(false);
      setSettingsExpanded(false);
      if (mobileAction === 'read') {
        if (autoReadOnNext && !autoReadQuestionsRef.current) handleReadQuestion();
        else if (!autoReadQuestionsRef.current) speakQuestion();
      }
    }

    if (!active) onStart?.();
  }, [active, autoReadOnNext, handleReadQuestion, mobileAction, mobileSheetOpen, onStart, speakQuestion]);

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

  const acceptVoiceConsent = () => beginRecording(true);

  const continueWithoutMicrophone = () => {
    setConsentRequested(false);
    setConversationExpanded(true);
    onStart?.();
  };

  const requestVoiceStart = () => {
    onStart?.();
  };

  const toggleNarrationPause = () => {
    const audio = speechAudioRef.current;
    if (audio) {
      if (status === VOICE_STATUS.PAUSED) {
        audio.play().then(() => controllerRef.current?.setStatus(sessionIdRef.current, VOICE_STATUS.SPEAKING, 'Tutor speaking with AI voice. Listening is off until you tap Record.')).catch(() => {
          cancelAiSpeech();
          controllerRef.current?.speak('Please tap Replay to hear that again.', sessionIdRef.current, 'AI audio could not resume; using your device voice.');
        });
      } else {
        audio.pause();
        controllerRef.current?.setStatus(sessionIdRef.current, VOICE_STATUS.PAUSED, 'AI voice paused. Resume, or tap Record to answer.');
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

  const updateVoiceSettings = (patch) => setVoiceSettings((current) => ({ ...current, ...patch }));
  const previewVoice = () => speak(['Hello. I am your learning coach.', 'Let us think through this question together.']);

  const submitTypedMessage = (event) => {
    event.preventDefault();
    const text = input.trim();
    if (!text || [VOICE_STATUS.RESPONDING, VOICE_STATUS.SPEAKING].includes(status)) return;
    processLearnerText(text, sessionIdRef.current, 'typed');
  };

  const requestSelectionHelp = (selectedText, intent = 'explain_selection') => {
    const prompts = {
      explain_selection: 'Explain the selected word or phrase in the context of this question.',
      simplify_selection: 'Explain the selected word or phrase using simpler words.',
      context_selection: 'What does the selected word or phrase mean in this question?',
      example_selection: 'Give one short example that helps explain the selected word or phrase.',
    };
    const learnerMessage = prompts[intent];
    if (!learnerMessage) return;
    setSelectionHelpAcknowledged(false);
    setSelectionHelp((current) => ({
      ...current,
      selectedText,
      reply: '',
      loading: true,
      error: '',
    }));
    processLearnerText(learnerMessage, sessionIdRef.current, 'selection', {
      helpIntent: intent,
      selectedText,
    });
  };

  const openSelectionHelp = (selectedText) => {
    setSelectionAction(null);
    setConversationExpanded(false);
    setSettingsExpanded(false);
    setSelectionTextExpanded(false);
    setSelectionHelpAcknowledged(false);
    setSelectionHelp({ selectedText, targetType: 'selection', reply: '', loading: true, error: '' });
    setSelectionDialogOpen(true);
    requestSelectionHelp(selectedText);
  };

  const openQuestionHelp = useCallback(() => {
    setSelectionAction(null);
    setConversationExpanded(false);
    setSettingsExpanded(false);
    setSelectionTextExpanded(false);
    setSelectionHelpAcknowledged(false);
    setSelectionHelp({
      selectedText: question?.question_text || '',
      targetType: 'question',
      reply: '',
      loading: true,
      error: '',
    });
    setSelectionDialogOpen(true);
    processLearnerText(
      'Explain what this question is asking me to do, using simple words. Do not give me a hint or the answer.',
      sessionIdRef.current,
      'selection',
      { helpIntent: 'explain_question' },
    );
  }, [processLearnerText, question?.question_text]);

  useEffect(() => {
    if (questionHelpRequestId === handledQuestionHelpRequestRef.current) return;
    handledQuestionHelpRequestRef.current = questionHelpRequestId;
    openQuestionHelp();
  }, [questionHelpRequestId, openQuestionHelp]);

  const requestQuestionFollowUp = (learnerMessage) => {
    setSelectionHelpAcknowledged(false);
    setSelectionHelp((current) => ({ ...current, reply: '', loading: true, error: '' }));
    processLearnerText(learnerMessage, sessionIdRef.current, 'selection', {
      helpIntent: 'conversation',
    });
  };

  const closeSelectionHelp = () => setSelectionDialogOpen(false);
  const handleSelectionHelpKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setSelectionHelpAcknowledged(true);
    }
  };

  const selectionHelpUi = <>
    {selectionAction && !selectionDialogOpen && <div
      className="projection-selection-explain-action"
      role="toolbar"
      aria-label="Explain selected question text"
      style={{ left: `${selectionAction.left}px`, top: `${selectionAction.top}px` }}
    >
      <button
        type="button"
        aria-label={`Explain ${selectionAction.text}`}
        title={`Explain “${selectionAction.text}”`}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => openSelectionHelp(selectionAction.text)}
      >
        <BookOpenText size={17} aria-hidden="true" />
        <span>Explain “{selectionAction.text}”</span>
      </button>
    </div>}
    <dialog
      ref={selectionDialogRef}
      className="projection-selection-help-dialog"
      aria-labelledby="projection-selection-help-title"
      onCancel={(event) => { event.preventDefault(); closeSelectionHelp(); }}
      onClick={(event) => { if (event.target === event.currentTarget) closeSelectionHelp(); }}
    >
      <div className="projection-selection-help-panel">
        <header className="projection-selection-help-header">
          <div>
            <span className="projection-selection-help-eyebrow">WORD & QUESTION HELP</span>
            <h2 id="projection-selection-help-title">
              {selectionHelp.targetType === 'question' ? 'Understand this question' : 'Understand this text'}
            </h2>
          </div>
          <button
            ref={selectionDialogCloseRef}
            className="projection-selection-help-close"
            type="button"
            onClick={closeSelectionHelp}
            aria-label="Close explanation"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="projection-selection-help-content">
          <section className="projection-selection-help-selection" aria-labelledby="projection-selection-help-selection-label">
            <span className="projection-selection-help-section-label" id="projection-selection-help-selection-label">
              {selectionHelp.targetType === 'question' ? 'QUESTION' : 'SELECTED TEXT'}
            </span>
            <p className={`projection-selection-help-selection-text${selectionTextExpanded ? ' is-expanded' : ''}`}>
              “{selectionHelp.selectedText}”
            </p>
            {selectionHelp.selectedText.length > 120 && <button
              className="projection-selection-help-expand"
              type="button"
              aria-expanded={selectionTextExpanded}
              onClick={() => setSelectionTextExpanded((expanded) => !expanded)}
            >{selectionTextExpanded ? 'Show less' : 'Show full selection'}</button>}
          </section>
          <section
            className="projection-selection-help-answer"
            aria-labelledby="projection-selection-help-answer-label projection-selection-help-answer-tag"
            aria-describedby={[
              selectionHelp.reply && 'projection-selection-help-answer-reply',
              selectionHelp.error && 'projection-selection-help-answer-error',
              selectionHelp.loading && 'projection-selection-help-answer-loading',
              'projection-selection-help-answer-acknowledge',
            ].filter(Boolean).join(' ')}
            role="button"
            tabIndex={0}
            onClick={() => setSelectionHelpAcknowledged(true)}
            onKeyDown={handleSelectionHelpKeyDown}
          >
            {selectionHelp.reply && !selectionHelpAcknowledged && <svg
              className="projection-selection-help-glow"
              aria-hidden="true"
              focusable="false"
            >
              <rect
                x="1"
                y="1"
                width="calc(100% - 2px)"
                height="calc(100% - 2px)"
                rx="13"
                ry="13"
                pathLength="1000"
              />
            </svg>}
            <div className="projection-selection-help-answer-meta">
              <div className="projection-selection-help-answer-heading">
                <BookOpenText size={17} aria-hidden="true" />
                <span id="projection-selection-help-answer-label">
                  {selectionHelp.targetType === 'question' ? 'WHAT THIS QUESTION IS ASKING' : 'IN PLAIN LANGUAGE'}
                </span>
              </div>
              <span className="projection-selection-help-answer-tag" id="projection-selection-help-answer-tag">
                BELOW IS THE QUESTION EXPLAINED
              </span>
            </div>
            {selectionHelp.loading && <p className="projection-selection-help-loading" id="projection-selection-help-answer-loading" role="status">
              <LoaderCircle size={18} className="projection-voice-spinner" aria-hidden="true" />
              Finding a clear explanation…
            </p>}
            {selectionHelp.error && <p className="projection-selection-help-error" id="projection-selection-help-answer-error" role="alert">{selectionHelp.error}</p>}
            {selectionHelp.reply && <p className="projection-selection-help-reply" id="projection-selection-help-answer-reply" aria-live="polite">{selectionHelp.reply}</p>}
            <span className="projection-voice-sr-only" id="projection-selection-help-answer-acknowledge">
              Tap or press Enter or Space to stop the moving border highlight.
            </span>
          </section>
          <section className="projection-selection-help-followups" aria-labelledby="projection-selection-help-followups-label">
            <h3 id="projection-selection-help-followups-label">Explore further</h3>
            <div className="projection-selection-help-prompts">
            {(selectionHelp.targetType === 'question' ? QUESTION_HELP_PROMPTS : SELECTION_HELP_PROMPTS).map((prompt) => <button
              key={prompt.intent || prompt.message}
              type="button"
              onClick={() => selectionHelp.targetType === 'question'
                ? requestQuestionFollowUp(prompt.message)
                : requestSelectionHelp(selectionHelp.selectedText, prompt.intent)}
              disabled={selectionHelp.loading || requestsRemaining === 0}
            ><span>{prompt.label}</span><ChevronRight size={17} aria-hidden="true" /></button>)}
            </div>
          </section>
          {selectionHelp.error && requestsRemaining > 0 && <button
            className="projection-selection-help-retry"
            type="button"
            onClick={() => requestSelectionHelp(selectionHelp.selectedText)}
            disabled={selectionHelp.loading}
          >Try again</button>}
        </div>
        <footer className="projection-selection-help-footer">
          {requestsRemaining} tutor {requestsRemaining === 1 ? 'request' : 'requests'} left for this question
        </footer>
      </div>
    </dialog>
  </>;

  if (consentRequested) return <>
      {selectionHelpUi}
      <section className="projection-voice-consent" aria-labelledby="projection-voice-consent-title">
        <div className="projection-voice-consent-copy"><span className="projection-voice-consent-icon" aria-hidden="true"><Mic size={19} /></span><div>
          <strong id="projection-voice-consent-title">Allow microphone access?</strong>
          <p>Your recording can be up to 20 seconds. You can stop early, play it back, or delete it. It stays in this browser until you submit it. After Submit, the audio is sent to OpenRouter for transcription; GenesisOs AI Coach does not store the audio. AI usage charges may apply.</p>
          {permissionError && <p className="projection-voice-consent-error" role="alert">{permissionError}</p>}
        </div></div>
        <div className="projection-voice-consent-actions">
          <button type="button" className="projection-voice-consent-cancel" onClick={() => setConsentRequested(false)} disabled={permissionPending}>Cancel</button>
          <button type="button" className="projection-voice-tutor-start" onClick={acceptVoiceConsent} disabled={permissionPending}><Mic size={17} aria-hidden="true" /><span>{permissionPending ? 'Waiting for permission' : 'Allow microphone'}</span></button>
          {permissionError && <button type="button" className="projection-voice-consent-typed" onClick={continueWithoutMicrophone}>Continue with typed help</button>}
        </div>
      </section>
    </>;

  if (!active) {
    return <>
      {selectionHelpUi}
      <section className="projection-voice-tutor projection-voice-tutor--inactive" aria-label="Interactive voice tutor">
      <div className="projection-voice-tutor-copy"><span className="projection-voice-tutor-icon" aria-hidden="true"><Volume2 size={19} /></span><div><strong>AI voice tutor</strong><p>Natural AI speech. Your device voice is a backup if AI audio fails. AI usage may be billed, including for automatic reading.</p></div></div>
      <p className="projection-voice-prestart-note">Microphone permission is requested only when you tap Record.</p>
      <button className="projection-voice-tutor-start" type="button" onClick={requestVoiceStart} aria-label="Start voice tutor"><Mic size={17} aria-hidden="true" /><span>Start voice tutor</span></button>
      </section>
    </>;
  }

  const busy = [VOICE_STATUS.SPEAKING, VOICE_STATUS.PROCESSING, VOICE_STATUS.RESPONDING].includes(status)
    || recordingPhase !== 'idle';
  return <>
  <section className={`projection-voice-tutor projection-voice-tutor--active${conversationExpanded || settingsExpanded ? ' is-expanded' : ''}`} aria-label="Interactive voice tutor">
    <div className="projection-voice-tutor-header">
      <div className="projection-voice-tutor-copy"><span className={`projection-voice-tutor-icon is-${status}`} aria-hidden="true">{status === VOICE_STATUS.RESPONDING ? <LoaderCircle size={19} className="projection-voice-spinner" /> : status === VOICE_STATUS.LISTENING ? <Mic size={19} /> : <MessageCircle size={19} />}</span>
        <div className="projection-voice-tutor-status"><strong>{recordingPhase === 'recording' ? 'Recording' : recordingPhase === 'starting' ? 'Starting recording' : recordingPhase === 'stopping' ? 'Finishing recording' : recordingPhase === 'review' ? 'Review your recording' : recordingPhase === 'submitting' ? 'Sending voice message' : status === VOICE_STATUS.SPEAKING ? 'Tutor speaking' : status === VOICE_STATUS.PAUSED ? 'Read-aloud paused' : status === VOICE_STATUS.PROCESSING ? 'Processing' : status === VOICE_STATUS.RESPONDING ? 'Tutor responding' : status === VOICE_STATUS.ERROR ? 'Audio paused' : status === VOICE_STATUS.READY ? 'Ready to record' : 'Voice tutor'}</strong><p aria-live="polite">{statusMessage}</p>
          {recordingPhase === 'recording' && recordingStream && <MicrophoneInputMeter stream={recordingStream} />}
        </div>
      </div>
      <div className="projection-voice-tutor-actions">
        {['idle', 'starting', 'recording'].includes(recordingPhase) && <button type="button" className={`projection-voice-control projection-voice-mic-control${recordingPhase === 'recording' ? ' is-listening' : ''}`} onClick={requestRecording} aria-label={recordingPhase === 'recording' ? 'Stop recording' : recordingPhase === 'starting' ? 'Starting recording' : 'Record voice message'} aria-pressed={recordingPhase === 'recording'} title={recordingPhase === 'recording' ? 'Stop recording' : 'Record voice message'} disabled={recordingPhase === 'starting' || status === VOICE_STATUS.RESPONDING}>{recordingPhase === 'starting' ? <LoaderCircle size={18} className="projection-voice-spinner" aria-hidden="true" /> : recordingPhase === 'recording' ? <Square size={16} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}<span>{recordingPhase === 'recording' ? 'Stop' : recordingPhase === 'starting' ? 'Starting' : 'Record'}</span></button>}
        {[VOICE_STATUS.SPEAKING, VOICE_STATUS.PAUSED].includes(status) && <button type="button" className="projection-voice-control" onClick={toggleNarrationPause} aria-label={status === VOICE_STATUS.PAUSED ? 'Resume narration' : 'Pause narration'} title={status === VOICE_STATUS.PAUSED ? 'Resume narration' : 'Pause narration'}>{status === VOICE_STATUS.PAUSED ? <Play size={17} aria-hidden="true" /> : <Pause size={17} aria-hidden="true" />}</button>}
        <button type="button" className="projection-voice-control projection-voice-read-question-control" onClick={handleReadQuestion} aria-label="Read question aloud" title="Read question aloud"><Volume2 size={17} aria-hidden="true" /><span>Read question</span></button>
        <button type="button" className={`projection-voice-control projection-voice-settings-toggle${settingsExpanded ? ' is-selected' : ''}`} onClick={() => { setSettingsExpanded((value) => !value); setConversationExpanded(false); }} aria-expanded={settingsExpanded} aria-controls="projection-voice-settings-panel" aria-label={settingsExpanded ? 'Hide voice settings' : 'Voice settings'} title={settingsExpanded ? 'Hide voice settings' : 'Voice settings'}><SlidersHorizontal size={17} aria-hidden="true" /><span>Voice</span></button>
        <button type="button" className="projection-voice-control projection-voice-chat-toggle" onClick={() => { setConversationExpanded((value) => !value); setSettingsExpanded(false); }} aria-expanded={conversationExpanded} aria-controls="projection-voice-conversation-panel" aria-label={conversationExpanded ? 'Hide conversation' : 'Open conversation'} title={conversationExpanded ? 'Hide conversation' : 'Open conversation'}>{conversationExpanded ? <ChevronUp size={17} aria-hidden="true" /> : <MessageCircle size={17} aria-hidden="true" />}<span>{conversationExpanded ? 'Hide' : 'Chat'}</span></button>
        {busy && <button type="button" className="projection-voice-stop" onClick={stopTutor} aria-label="Stop voice tutor" title="Stop voice tutor"><Square size={14} aria-hidden="true" /><span>Stop</span></button>}
      </div>
    </div>
    {recordingPhase === 'recording' && <div className="projection-voice-recording-active">
      <span className="projection-voice-recording-live"><span aria-hidden="true" />Recording</span>
      <time aria-live="off" aria-label={`${Math.floor(recordingElapsedMs / 1000)} seconds recorded`}>
        {formatRecordingTime(recordingElapsedMs)} / 00:20
      </time>
      <p>Stop when you are done. The recording stops at 20 seconds and is not sent until you submit it.</p>
    </div>}
    {['starting', 'stopping'].includes(recordingPhase) && <p className="projection-voice-recording-progress" role="status">
      <LoaderCircle size={16} className="projection-voice-spinner" aria-hidden="true" />
      {recordingPhase === 'starting' ? 'Opening the microphone…' : 'Finishing your recording…'}
    </p>}
    {recordingPhase === 'review' && recordedAudioUrl && <div className="projection-voice-recording-review" aria-label="Review recorded voice message">
      <audio
        ref={recordingAudioRef}
        className="projection-voice-sr-only"
        src={recordedAudioUrl}
        preload="metadata"
        aria-hidden="true"
        onLoadedMetadata={(event) => {
          const duration = event.currentTarget.duration;
          if (Number.isFinite(duration)) setPlaybackDuration(duration);
        }}
        onTimeUpdate={(event) => setPlaybackPosition(event.currentTarget.currentTime)}
        onPlay={() => setRecordingPlaybackPlaying(true)}
        onPause={() => setRecordingPlaybackPlaying(false)}
        onEnded={() => { setRecordingPlaybackPlaying(false); setPlaybackPosition(0); }}
      />
      <button type="button" className="projection-voice-recording-play" onClick={toggleRecordingPlayback} aria-label={recordingPlaybackPlaying ? 'Pause recording playback' : 'Play recording'}>
        {recordingPlaybackPlaying ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
      </button>
      <div className="projection-voice-recording-track">
        <div className="projection-voice-recording-progress-track" role="progressbar" aria-label="Recording playback progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={playbackDuration ? Math.round((playbackPosition / playbackDuration) * 100) : 0}>
          <span style={{ width: `${playbackDuration ? Math.min(100, (playbackPosition / playbackDuration) * 100) : 0}%` }} />
        </div>
        <span>{formatRecordingTime(playbackPosition * 1000)} / {formatRecordingTime((playbackDuration || recordedDurationMs / 1000) * 1000)}</span>
      </div>
      <button type="button" className="projection-voice-recording-delete" onClick={deleteRecording} aria-label="Delete recording" title="Delete recording"><Trash2 size={17} aria-hidden="true" /></button>
      <button type="button" className="projection-voice-recording-submit" onClick={submitRecordedAudio} aria-label="Submit recording for transcription"><Send size={17} aria-hidden="true" /><span>Submit</span></button>
      {recordingError && <p className="projection-voice-recording-error" role="alert">{recordingError}</p>}
      <p className="projection-voice-recording-note">Listen first. Audio is sent for transcription only after you tap Submit.</p>
    </div>}
    {recordingPhase === 'submitting' && <p className="projection-voice-recording-progress" role="status">
      <LoaderCircle size={16} className="projection-voice-spinner" aria-hidden="true" />
      Sending your voice message to the tutor…
    </p>}
    {recordingError && recordingPhase !== 'review' && <p className="projection-voice-recording-error" role="alert">{recordingError}</p>}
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
      <div className="projection-voice-settings">
        <label htmlFor="projection-ai-voice-choice"><span>AI voice</span><select ref={voiceSelectRef} id="projection-ai-voice-choice" value={voiceSettings.aiVoice} onChange={(event) => updateVoiceSettings({ aiVoice: event.target.value })}>
          <option value="Kore">Kore</option><option value="Aoede">Aoede</option><option value="Puck">Puck</option><option value="Zephyr">Zephyr</option><option value="Charon">Charon</option>
        </select></label>
        <p className="projection-voice-natural-note">If AI audio cannot play, your device voice will speak instead.</p>
        <button type="button" className="projection-voice-preview" onClick={previewVoice}>Preview voice</button>
      </div>
    </div>}
    {liveText && !conversationExpanded && <div className="projection-voice-live-text" aria-live="polite" aria-atomic="true">
      <span>{liveText.speaker}</span>
      <p>{liveText.text}</p>
    </div>}
    {voiceState.candidate && <div className="projection-voice-confirm" role="group" aria-labelledby="projection-voice-confirm-prompt">
      <p ref={answerConfirmationRef} tabIndex={-1} id="projection-voice-confirm-prompt">I heard <strong>Option {voiceState.candidate.option}: {question?.options?.[voiceState.candidate.option]}</strong>. Is that your answer?</p>
      <button type="button" onClick={confirmCandidate}>Confirm answer</button>
      <button type="button" onClick={() => { dispatch({ type: 'CLEAR_ANSWER', sessionId: sessionIdRef.current }); requestRecording(); }}>Retry</button>
    </div>}
    {conversationExpanded && <div id="projection-voice-conversation-panel" className="projection-voice-conversation" role="region" aria-label="Voice tutor conversation">
      <p className="projection-voice-privacy">Your recording stays in this browser until you submit it. Submitted audio is sent to OpenRouter for transcription; GenesisOs AI Coach does not store the audio. The transcript text is sent to the tutor. AI usage charges may apply.</p>
      {messages.length > 0 && <ol className="projection-voice-transcript" aria-label="Recent voice conversation">{messages.slice(-4).map((message, index) => <li key={`${message.role}-${index}`} className={`is-${message.role}`}><span>{message.role === 'user' ? 'You' : 'Tutor'}</span><p>{message.content}</p></li>)}</ol>}
      <form className="projection-voice-text-form" onSubmit={submitTypedMessage}>
        <label className="projection-voice-sr-only" htmlFor="projection-voice-message">Ask the tutor about this question</label>
        <input ref={chatInputRef} id="projection-voice-message" type="text" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask for a hint or explanation" maxLength={600} disabled={busy} />
        <button type="submit" disabled={!input.trim() || busy || requestsRemaining === 0} aria-label="Send question to tutor"><Send size={17} aria-hidden="true" /><span>Ask</span></button>
      </form>
      <p className="projection-voice-budget" aria-live="polite">{requestsRemaining} AI tutor {requestsRemaining === 1 ? 'request' : 'requests'} left for this question</p>
    </div>}
  </section>
  {selectionHelpUi}
  </>;
}
