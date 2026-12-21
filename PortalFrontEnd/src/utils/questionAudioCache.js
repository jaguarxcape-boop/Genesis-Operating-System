const AUDIO_DATABASE_NAME = 'genesis-question-audio-cache';
const AUDIO_DATABASE_VERSION = 1;
const AUDIO_CLIP_STORE = 'audio_clips';
const AI_VOICE_URL = '/api/ai-coach/question-generator/public/tutor/speech/';
const VOICE_SETTINGS_STORAGE_KEY = 'genesis-voice-tutor-audio-settings-v1';
const TTS_CLIENT_REQUEST_ID_HEADER = 'X-Voice-Tutor-Client-Request-ID';
const MAX_PREFETCH_CONCURRENCY = 2;

let audioDatabasePromise = null;
const inFlightRequests = new Map();

function openAudioDatabase() {
  if (audioDatabasePromise) return audioDatabasePromise;
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.reject(new Error('IndexedDB is unavailable in this browser.'));
  }

  audioDatabasePromise = new Promise((resolve, reject) => {
    const request = window.indexedDB.open(AUDIO_DATABASE_NAME, AUDIO_DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(AUDIO_CLIP_STORE)) {
        const store = database.createObjectStore(AUDIO_CLIP_STORE, { keyPath: 'clip_key' });
        store.createIndex('batch_id', 'batch_id', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open question audio cache.'));
    request.onblocked = () => reject(new Error('Close other Learn tabs to update question audio cache.'));
  }).catch((error) => {
    audioDatabasePromise = null;
    throw error;
  });

  return audioDatabasePromise;
}

function runRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Question audio cache request failed.'));
  });
}

export function getQuestionBatchId(batch) {
  return String(batch?.history_id || batch?.generation_id || batch?.id || 'ephemeral');
}

export function buildQuestionNarrationParts(question, questionIndex) {
  if (!question?.question_text) return [];
  return [
    `Question ${questionIndex + 1}. ${question.question_text}`,
    ...Object.entries(question.options || {}).map(([key, value]) => `Option ${key}. ${value}.`),
  ];
}

export function buildQuestionSpeechText(text) {
  return (Array.isArray(text) ? text : [text])
    .map((part) => String(part || '').trim())
    .filter(Boolean)
    .join(' ');
}

export function buildAudioClipKey(batchId, speechText) {
  return `${batchId || 'ephemeral'}::${speechText}`;
}

export function getSavedVoiceTutorAiVoice() {
  try {
    const raw = window.localStorage.getItem(VOICE_SETTINGS_STORAGE_KEY);
    if (!raw) return 'Kore';
    const parsed = JSON.parse(raw);
    return typeof parsed?.aiVoice === 'string' && parsed.aiVoice.trim() ? parsed.aiVoice : 'Kore';
  } catch {
    return 'Kore';
  }
}

export async function getCachedQuestionAudio(batchId, speechText) {
  if (!speechText) return null;
  try {
    const database = await openAudioDatabase();
    const clipKey = buildAudioClipKey(batchId, speechText);
    const record = await runRequest(
      database.transaction(AUDIO_CLIP_STORE, 'readonly').objectStore(AUDIO_CLIP_STORE).get(clipKey),
    );
    return record?.blob instanceof Blob && record.blob.size > 0 ? record.blob : null;
  } catch {
    return null;
  }
}

export async function saveCachedQuestionAudio(batchId, speechText, blob, voice = 'Kore') {
  if (!speechText || !(blob instanceof Blob) || blob.size === 0) return;
  try {
    const database = await openAudioDatabase();
    const clipKey = buildAudioClipKey(batchId, speechText);
    const transaction = database.transaction(AUDIO_CLIP_STORE, 'readwrite');
    transaction.objectStore(AUDIO_CLIP_STORE).put({
      clip_key: clipKey,
      batch_id: String(batchId || 'ephemeral'),
      voice,
      blob,
      created_at: new Date().toISOString(),
    });
    await new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch {
    // Cache persistence failures should not block audio playback.
  }
}

export function getInFlightQuestionAudio(batchId, speechText) {
  if (!speechText) return null;
  return inFlightRequests.get(buildAudioClipKey(batchId, speechText)) || null;
}

export function fetchAndCacheQuestionAudio({
  batchId,
  speechText,
  voice,
  signal,
  clientRequestId,
}) {
  const clipKey = buildAudioClipKey(batchId, speechText);
  const existing = inFlightRequests.get(clipKey);
  if (existing) return existing;

  const resolvedVoice = voice || getSavedVoiceTutorAiVoice();
  const requestIdValue = clientRequestId
    || window.crypto?.randomUUID?.()
    || `tts-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const promise = (async () => {
    const response = await fetch(AI_VOICE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [TTS_CLIENT_REQUEST_ID_HEADER]: requestIdValue,
      },
      body: JSON.stringify({ input: speechText, voice: resolvedVoice }),
      signal,
    });
    const responseHeadersAt = performance.now();
    const requestId = response.headers.get('X-Voice-Tutor-Request-ID');
    const httpStatus = response.status;
    if (!response.ok) {
      let message = 'AI voice could not be generated.';
      try {
        message = (await response.json()).error || message;
      } catch {
        // Keep safe fallback message.
      }
      const error = new Error(message);
      error.httpStatus = httpStatus;
      error.requestId = requestId;
      error.responseHeadersAt = responseHeadersAt;
      throw error;
    }

    const audioBlob = await response.blob();
    if (!(audioBlob instanceof Blob) || audioBlob.size === 0) {
      const error = new Error('AI voice returned empty audio.');
      error.httpStatus = httpStatus;
      error.requestId = requestId;
      error.responseHeadersAt = responseHeadersAt;
      throw error;
    }

    await saveCachedQuestionAudio(batchId, speechText, audioBlob, resolvedVoice);
    return {
      blob: audioBlob,
      requestId,
      httpStatus,
      responseHeadersAt,
    };
  })().finally(() => {
    if (inFlightRequests.get(clipKey) === promise) {
      inFlightRequests.delete(clipKey);
    }
  });

  inFlightRequests.set(clipKey, promise);
  return promise;
}

export async function prefetchQuestionAudioWindow({
  batch,
  questions,
  startIndex = 0,
  lookahead = 2,
  voice,
  signal,
}) {
  if (!Array.isArray(questions) || !questions.length || signal?.aborted) return;
  const batchId = getQuestionBatchId(batch);
  const resolvedVoice = voice || getSavedVoiceTutorAiVoice();
  const safeStart = Math.max(0, startIndex);
  const endIndex = Math.min(questions.length - 1, safeStart + Math.max(0, lookahead));

  const tasks = [];
  for (let i = safeStart; i <= endIndex; i += 1) {
    const speechText = buildQuestionSpeechText(buildQuestionNarrationParts(questions[i], i));
    if (!speechText) continue;
    const clipKey = buildAudioClipKey(batchId, speechText);
    if (inFlightRequests.has(clipKey)) continue;
    tasks.push({ speechText });
  }

  if (!tasks.length) return;

  let cursor = 0;
  const workerCount = Math.min(MAX_PREFETCH_CONCURRENCY, tasks.length);
  const runWorker = async () => {
    while (cursor < tasks.length && !signal?.aborted) {
      const task = tasks[cursor];
      cursor += 1;
      const cached = await getCachedQuestionAudio(batchId, task.speechText);
      if (cached || signal?.aborted) continue;
      try {
        await fetchAndCacheQuestionAudio({
          batchId,
          speechText: task.speechText,
          voice: resolvedVoice,
          signal,
        });
      } catch {
        // Prefetch errors are silent; live playback will retry or fall back to device voice.
      }
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
}

export async function deleteQuestionAudioForBatch(batchId) {
  if (!batchId) return;
  const database = await openAudioDatabase();
  const transaction = database.transaction(AUDIO_CLIP_STORE, 'readwrite');
  const store = transaction.objectStore(AUDIO_CLIP_STORE);
  const keys = await runRequest(store.index('batch_id').getAllKeys(String(batchId)));
  keys.forEach((key) => store.delete(key));
  await new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function clearQuestionAudioCache() {
  const database = await openAudioDatabase();
  const transaction = database.transaction(AUDIO_CLIP_STORE, 'readwrite');
  transaction.objectStore(AUDIO_CLIP_STORE).clear();
  await new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}
