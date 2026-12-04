import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AudioLines,
  CircleStop,
  Clock3,
  Play,
  Radio,
  ShieldCheck,
  Waves,
} from 'lucide-react';
import { API_BASE_URL } from '../../../api/config';
import { useAuthStore } from '../../../store/authStore';
import './TtsStreamingDiagnostic.css';

const BUFFERED_ENDPOINT = '/ai-coach/question-generator/public/tutor/speech/';
const STREAM_ENDPOINT = '/ai-coach/question-generator/public/tutor/speech-stream-test/';
const REQUEST_ID_HEADER = 'X-Voice-Tutor-Request-ID';
const CLIENT_REQUEST_ID_HEADER = 'X-Voice-Tutor-Client-Request-ID';
const INPUT_RATE = 24000;
const STARTUP_BUFFER_MS = 60;
const STARTUP_BUFFER_SAMPLES = INPUT_RATE * (STARTUP_BUFFER_MS / 1000);
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const WORKLET_URL = new URL('./ttsPcmAudioWorklet.js', import.meta.url);

const TEST_CASES = {
  short: {
    label: 'Short',
    text: 'A triangle has three sides. Let us count them together.',
  },
  medium: {
    label: 'Medium',
    text: 'A fraction shows part of a whole. If a pizza is cut into four equal slices and you eat one slice, you have eaten one quarter. The bottom number tells us how many equal parts there are, and the top number tells us how many parts we are talking about. Can you name the numerator and denominator?',
  },
  long: {
    label: 'Long',
    text: 'Today we will explore how plants make their own food. A plant takes in sunlight through its leaves, water through its roots, and a gas called carbon dioxide from the air. Inside the leaves, these ingredients are used to make sugar, which gives the plant energy to grow. This process is called photosynthesis. The plant also releases oxygen into the air, which people and animals need to breathe. Think of a plant as a tiny kitchen: sunlight provides the energy, water and carbon dioxide are ingredients, and sugar is the food it prepares. Now consider this question: what might happen to a plant if it did not receive enough sunlight for several days?',
  },
};

function createRequestId() {
  return window.crypto?.randomUUID?.()
    || `tts-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function releaseAudio(active) {
  if (active.audio) {
    active.audio.pause();
    active.audio.removeAttribute('src');
    active.audio.load();
  }
  if (active.audioUrl) {
    URL.revokeObjectURL(active.audioUrl);
    active.audioUrl = null;
  }
  if (active.node) {
    active.node.port.postMessage({ type: 'stop' });
    active.node.disconnect();
  }
  if (active.context && active.context.state !== 'closed') {
    active.context.close().catch((error) => {
      console.warn('TTS diagnostic AudioContext cleanup failed.', error);
    });
  }
}

export default function TtsStreamingDiagnostic() {
  const [selectedCase, setSelectedCase] = useState('short');
  const [mode, setMode] = useState('stream');
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [events, setEvents] = useState([]);
  const [requestId, setRequestId] = useState('');
  const [underruns, setUnderruns] = useState(0);
  const activeRef = useRef(null);
  const runSequenceRef = useRef(0);

  const stopTest = useCallback(() => {
    const active = activeRef.current;
    if (!active) return;
    active.userStopped = true;
    active.record('interrupted', performance.now(), { reason: 'user_stop' });
    active.controller.abort();
    if (active.reader) {
      active.reader.cancel().catch((readError) => {
        if (readError?.name !== 'AbortError') console.warn('TTS diagnostic stream cancel failed.', readError);
      });
    }
    releaseAudio(active);
    activeRef.current = null;
    setStatus('interrupted');
  }, []);

  useEffect(() => () => {
    const active = activeRef.current;
    if (!active) return;
    active.controller.abort();
    if (active.reader) {
      active.reader.cancel().catch((readError) => {
        console.warn('TTS diagnostic stream cleanup failed.', readError);
      });
    }
    releaseAudio(active);
    activeRef.current = null;
  }, []);

  const startTest = useCallback(async () => {
    if (activeRef.current) return;
    const currentCase = TEST_CASES[selectedCase];
    const inputCharacters = Array.from(currentCase.text).length;
    const runId = ++runSequenceRef.current;
    const testStartedAt = performance.now();
    const requestStartedAtRef = { current: null };
    const controller = new AbortController();
    const clientRequestId = createRequestId();
    let currentRequestId = null;
    let audioOutputBytes = 0;
    let firstBrowserByteAt = null;
    let pendingByte = new Uint8Array(0);
    let node = null;
    let context = null;
    let reader = null;
    let audioSetupPromise = null;
    let audioPlaybackComplete;
    let resolvePlaybackComplete;
    let rejectPlaybackComplete;
    let bufferedAudio = [];

    const record = (stage, timestamp = performance.now(), details = {}) => {
      const requestStartedAt = requestStartedAtRef.current ?? testStartedAt;
      const event = {
        stage,
        elapsedMs: Number((timestamp - testStartedAt).toFixed(1)),
        requestElapsedMs: Number((timestamp - requestStartedAt).toFixed(1)),
        requestId: currentRequestId,
        clientRequestId,
        inputCharacters,
        audioOutputBytes,
        ...details,
      };
      setEvents((previous) => [...previous, event]);
      console.info('[TTS streaming diagnostic]', event);
    };

    const active = {
      controller,
      record,
      userStopped: false,
      audio: null,
      context: null,
      node: null,
      reader: null,
    };
    activeRef.current = active;
    setStatus('running');
    setError('');
    setEvents([]);
    setRequestId('');
    setUnderruns(0);

    try {
      if (mode === 'stream') {
        const AudioContextConstructor = window.AudioContext;
        if (!AudioContextConstructor || !('AudioWorkletNode' in window)) {
          throw new Error('This browser does not support AudioWorklet streaming playback.');
        }
        context = new AudioContextConstructor({ sampleRate: INPUT_RATE });
        if (!context.audioWorklet) {
          throw new Error('This browser does not support AudioWorklet streaming playback.');
        }
        active.context = context;
        const resumePromise = context.resume();
        audioSetupPromise = (async () => {
          await context.audioWorklet.addModule(WORKLET_URL);
          await resumePromise;
          node = new AudioWorkletNode(context, 'tts-pcm-audio-processor', {
            numberOfInputs: 0,
            numberOfOutputs: 1,
            outputChannelCount: [1],
          });
          active.node = node;
          audioPlaybackComplete = new Promise((resolve, reject) => {
            resolvePlaybackComplete = resolve;
            rejectPlaybackComplete = reject;
          });
          let playbackRequested = false;
          node.port.onmessage = ({ data }) => {
            if (activeRef.current !== active || active.userStopped) return;
            if (data.type === 'buffered') {
              if (!playbackRequested && (
                data.samples >= STARTUP_BUFFER_SAMPLES
                || (active.bodyComplete && data.samples > 0)
              )) {
                playbackRequested = true;
                node.connect(context.destination);
                record('audio_playback_requested', performance.now(), {
                  bufferedSamples: data.samples,
                  startupBufferMs: Number((data.samples / INPUT_RATE * 1000).toFixed(1)),
                });
                setStatus('playing');
              }
            } else if (data.type === 'audio_rendered') {
              record('first_audio_rendered_to_output');
            } else if (data.type === 'underrun') {
              setUnderruns((count) => count + 1);
              record('audio_underrun');
            } else if (data.type === 'playback_complete') {
              record('playback_completed');
              resolvePlaybackComplete();
            } else if (data.type === 'error') {
              rejectPlaybackComplete(new Error(data.message || 'AudioWorklet playback failed.'));
            }
          };
          return node;
        })();
        audioSetupPromise.catch((setupError) => {
          if (!controller.signal.aborted) controller.abort();
          console.warn('TTS diagnostic AudioWorklet setup failed.', setupError);
        });
      }

      const accessToken = useAuthStore.getState().accessToken;
      const endpoint = mode === 'stream' ? STREAM_ENDPOINT : BUFFERED_ENDPOINT;
      requestStartedAtRef.current = performance.now();
      record('tts_request_initiated', requestStartedAtRef.current);
      const responsePromise = fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          [CLIENT_REQUEST_ID_HEADER]: clientRequestId,
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ input: currentCase.text, voice: 'Kore' }),
        signal: controller.signal,
      });
      const response = await responsePromise;
      const responseHeadersAt = performance.now();
      currentRequestId = response.headers.get(REQUEST_ID_HEADER);
      setRequestId(currentRequestId || clientRequestId);
      record('response_headers_received', responseHeadersAt, { httpStatus: response.status });
      if (!response.ok) {
        let responseError = 'TTS diagnostic request failed.';
        try {
          const errorBody = await response.json();
          responseError = errorBody.error || errorBody.detail || responseError;
        } catch {
          responseError = `TTS diagnostic request failed (HTTP ${response.status}).`;
        }
        throw new Error(responseError);
      }

      if (mode === 'stream') await audioSetupPromise;
      if (mode === 'stream') {
        const responseType = response.headers.get('Content-Type') || '';
        if (!responseType.toLowerCase().startsWith('audio/pcm')) {
          throw new Error('The streaming endpoint did not return PCM audio.');
        }
      }
      if (!response.body) throw new Error('The browser did not expose a readable response stream.');
      reader = response.body.getReader();
      active.reader = reader;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value?.length) continue;
        const now = performance.now();
        if (firstBrowserByteAt === null) {
          firstBrowserByteAt = now;
          record('first_browser_audio_byte_received', now, { chunkBytes: value.length });
        }
        audioOutputBytes += value.length;
        if (audioOutputBytes > MAX_AUDIO_BYTES) {
          throw new Error('Audio response exceeded the diagnostic size limit.');
        }

        if (mode === 'buffered') {
          bufferedAudio.push(value);
          continue;
        }

        const combined = new Uint8Array(pendingByte.length + value.length);
        combined.set(pendingByte, 0);
        combined.set(value, pendingByte.length);
        const evenLength = combined.length & ~1;
        pendingByte = combined.slice(evenLength);
        if (evenLength) {
          const transferable = combined.slice(0, evenLength).buffer;
          node.port.postMessage({ type: 'append', pcm: transferable }, [transferable]);
        }
      }

      if (firstBrowserByteAt === null) throw new Error('The provider returned an empty audio response.');
      record('complete_audio_arrival');

      if (mode === 'buffered') {
        const blob = new Blob(bufferedAudio, {
          type: response.headers.get('Content-Type') || 'audio/wav',
        });
        bufferedAudio = [];
        const audioUrl = URL.createObjectURL(blob);
        const audio = new Audio(audioUrl);
        active.audio = audio;
        active.audioUrl = audioUrl;
        const playbackComplete = new Promise((resolve, reject) => {
          audio.onplaying = () => record('first_audio_rendered_to_output');
          audio.onended = resolve;
          audio.onerror = () => reject(new Error('The browser could not play the WAV response.'));
        });
        record('audio_playback_requested');
        setStatus('playing');
        await audio.play();
        await playbackComplete;
        record('playback_completed');
      } else {
        if (pendingByte.length) {
          throw new Error('The stream ended with an incomplete 16-bit PCM sample.');
        }
        active.bodyComplete = true;
        node.port.postMessage({ type: 'finish' });
        await audioPlaybackComplete;
      }

      if (activeRef.current === active && runId === runSequenceRef.current) {
        setStatus('complete');
      }
    } catch (testError) {
      if (active.userStopped || testError?.name === 'AbortError') {
        if (!active.userStopped) record('interrupted', performance.now(), { reason: 'request_aborted' });
        setStatus('interrupted');
      } else {
        controller.abort();
        record('diagnostic_error', performance.now(), {
          errorCategory: testError?.name || 'unknown_error',
          httpStatus: testError?.status || null,
        });
        setError(testError?.message || 'The streaming diagnostic failed.');
        setStatus('error');
      }
    } finally {
      if (reader) {
        try {
          reader.releaseLock();
        } catch (releaseError) {
          if (releaseError?.name !== 'TypeError') console.warn('TTS diagnostic reader cleanup failed.', releaseError);
        }
      }
      if (activeRef.current === active) {
        releaseAudio(active);
        activeRef.current = null;
      }
    }
  }, [mode, selectedCase]);

  const busy = status === 'running' || status === 'playing';
  const currentText = TEST_CASES[selectedCase].text;
  const playbackLatency = activeRef.current?.context
    ? Number(((activeRef.current.context.baseLatency || 0) + (activeRef.current.context.outputLatency || 0)).toFixed(3))
    : null;

  return (
    <main className="tts-diagnostic">
      <header className="tts-diagnostic__header">
        <div className="tts-diagnostic__eyebrow"><Activity size={15} aria-hidden="true" /> STAGING EXPERIMENT</div>
        <h1>Voice response streaming lab</h1>
        <p>Compare the existing complete-WAV response with progressive PCM delivery. Requests use synthetic lesson text and never log the spoken content.</p>
        <div className="tts-diagnostic__notice">
          <ShieldCheck size={18} aria-hidden="true" />
          <span>Admin-only test endpoint. The production tutor flow and learner safeguards are not changed.</span>
        </div>
      </header>

      <section className="tts-diagnostic__grid" aria-label="Streaming test controls">
        <div className="tts-diagnostic__panel tts-diagnostic__controls">
          <div className="tts-diagnostic__section-title">
            <span className="tts-diagnostic__icon"><Waves size={18} aria-hidden="true" /></span>
            <div><h2>Configure a test</h2><p>Keep the text length consistent between modes.</p></div>
          </div>

          <fieldset className="tts-diagnostic__fieldset">
            <legend>Speech length</legend>
            <div className="tts-diagnostic__choices">
              {Object.entries(TEST_CASES).map(([key, testCase]) => (
                <button
                  className={`tts-diagnostic__choice${selectedCase === key ? ' is-selected' : ''}`}
                  key={key}
                  type="button"
                  aria-pressed={selectedCase === key}
                  disabled={busy}
                  onClick={() => setSelectedCase(key)}
                >
                  {testCase.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="tts-diagnostic__fieldset">
            <legend>Response mode</legend>
            <div className="tts-diagnostic__mode-list">
              <label className={`tts-diagnostic__mode${mode === 'buffered' ? ' is-selected' : ''}`}>
                <input type="radio" name="tts-mode" value="buffered" checked={mode === 'buffered'} disabled={busy} onChange={() => setMode('buffered')} />
                <span><strong>Existing WAV</strong><small>Wait for the complete response, then play.</small></span>
              </label>
              <label className={`tts-diagnostic__mode${mode === 'stream' ? ' is-selected' : ''}`}>
                <input type="radio" name="tts-mode" value="stream" checked={mode === 'stream'} disabled={busy} onChange={() => setMode('stream')} />
                <span><strong>Streaming PCM prototype</strong><small>Forward aligned chunks into an AudioWorklet.</small></span>
              </label>
            </div>
          </fieldset>

          <div className="tts-diagnostic__sample">
            <span>Test input · {Array.from(currentText).length} characters</span>
            <p>{currentText}</p>
          </div>

          <div className="tts-diagnostic__actions">
            <button type="button" className="tts-diagnostic__run" onClick={startTest} disabled={busy}>
              <Play size={17} aria-hidden="true" /> Run {mode === 'stream' ? 'streaming' : 'WAV'} test
            </button>
            {busy && (
              <button type="button" className="tts-diagnostic__stop" onClick={stopTest}>
                <CircleStop size={17} aria-hidden="true" /> Stop test
              </button>
            )}
          </div>
          {error && <p className="tts-diagnostic__error" role="alert">{error}</p>}
        </div>

        <aside className="tts-diagnostic__panel tts-diagnostic__results" aria-live="polite">
          <div className="tts-diagnostic__section-title">
            <span className="tts-diagnostic__icon"><Radio size={18} aria-hidden="true" /></span>
            <div><h2>Live measurements</h2><p>Browser times are relative to the test click.</p></div>
          </div>
          <div className="tts-diagnostic__status">
            <span className={`tts-diagnostic__status-dot is-${status}`} aria-hidden="true" />
            <strong>{status === 'idle' ? 'Ready' : status.replace('_', ' ')}</strong>
            {requestId && <code title="Correlate with Django logs">{requestId}</code>}
          </div>
          <div className="tts-diagnostic__measurement-list">
            {events.length === 0 ? (
              <p className="tts-diagnostic__empty">Run a test to see response, playback and underrun timings.</p>
            ) : events.map((event, index) => (
              <div className="tts-diagnostic__measurement" key={`${event.stage}-${index}`}>
                <span>{event.stage.replaceAll('_', ' ')}</span>
                <strong>{event.elapsedMs} ms</strong>
              </div>
            ))}
          </div>
          <div className="tts-diagnostic__summary">
            <div><AudioLines size={17} aria-hidden="true" /><span>Audio received</span><strong>{audioOutputBytesLabel(events)}</strong></div>
            <div><Clock3 size={17} aria-hidden="true" /><span>Underruns</span><strong>{underruns}</strong></div>
            {playbackLatency !== null && <div><Radio size={17} aria-hidden="true" /><span>Output latency estimate</span><strong>{playbackLatency}s</strong></div>}
          </div>
          <p className="tts-diagnostic__footnote">“First audio rendered” is the AudioWorklet/browser playback proxy, not a sensor measurement of sound leaving the device. Match the request ID to server logs for upstream-header and first-forwarded-byte times.</p>
        </aside>
      </section>
    </main>
  );
}

function audioOutputBytesLabel(events) {
  const last = [...events].reverse().find((event) => event.audioOutputBytes > 0);
  if (!last) return '—';
  return `${(last.audioOutputBytes / 1024).toFixed(1)} KB`;
}
