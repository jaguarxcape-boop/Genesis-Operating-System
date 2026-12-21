import { clearQuestionAudioCache, deleteQuestionAudioForBatch } from './questionAudioCache';

const DATABASE_NAME = 'genesis-public-question-history';
const DATABASE_VERSION = 1;
const BATCH_STORE = 'batches';
const SUMMARY_STORE = 'summaries';

let databasePromise;

function openDatabase() {
  if (databasePromise) return databasePromise;
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.reject(new Error('This browser does not support question history storage.'));
  }

  databasePromise = new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(BATCH_STORE)) {
        database.createObjectStore(BATCH_STORE, { keyPath: 'history_id' });
      }
      if (!database.objectStoreNames.contains(SUMMARY_STORE)) {
        const summaries = database.createObjectStore(SUMMARY_STORE, { keyPath: 'history_id' });
        summaries.createIndex('created_at', 'created_at');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open question history.'));
    request.onblocked = () => reject(new Error('Close other Learn tabs to update question history.'));
  }).catch((error) => {
    databasePromise = null;
    throw error;
  });

  return databasePromise;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Question history request failed.'));
  });
}

function makeHistoryId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `question-batch-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function makeSummary(batch) {
  const selectedCodes = (batch.selectedIndicators || []).map((item) => item.code).filter(Boolean);
  const indicatorCodes = [...new Set([
    ...(batch.indicator_codes || []),
    ...(batch.scope !== 'mock' && batch.indicator?.code ? [batch.indicator.code] : []),
    ...selectedCodes,
    ...(batch.questions || []).flatMap((question) => question.indicator_codes || (question.indicator_code ? [question.indicator_code] : [])),
  ])];
  const createdAt = batch.history_created_at || batch.timestamp || new Date().toISOString();
  return {
    history_id: batch.history_id,
    generation_id: batch.generation_id || null,
    subject: batch.subject || batch.indicator?.subject || '',
    level: batch.level || batch.indicator?.level || '',
    title: batch.history_title || '',
    created_at: createdAt,
    updated_at: batch.history_updated_at || createdAt,
    question_count: batch.questions?.length || 0,
    requested_count: batch.requested_count ?? batch.quantity ?? 0,
    question_format: batch.question_format || 'multiple_choice',
    generation_status: batch.generation_status || 'complete',
    indicator_codes: indicatorCodes,
    has_edits: Boolean(batch.questions?.some((question) => question.edited)),
    generation_runs: (batch.generation_runs || []).length,
  };
}

export async function saveQuestionHistoryBatch(batch) {
  const database = await openDatabase();
  const timestamp = new Date().toISOString();
  const entry = {
    ...batch,
    history_id: batch.history_id || makeHistoryId(),
    history_created_at: batch.history_created_at || batch.timestamp || timestamp,
    history_updated_at: timestamp,
  };
  const summary = makeSummary(entry);
  const transaction = database.transaction([BATCH_STORE, SUMMARY_STORE], 'readwrite');
  transaction.objectStore(BATCH_STORE).put(entry);
  transaction.objectStore(SUMMARY_STORE).put(summary);
  await new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error('Could not save this question set.'));
    transaction.onabort = () => reject(transaction.error || new Error('Could not save this question set.'));
  });
  return entry;
}

export async function getQuestionHistorySummaries() {
  const database = await openDatabase();
  const summaries = await requestResult(database.transaction(SUMMARY_STORE, 'readonly').objectStore(SUMMARY_STORE).getAll());
  return summaries.sort((left, right) => new Date(right.created_at) - new Date(left.created_at));
}

export async function getQuestionHistoryBatch(historyId) {
  if (!historyId) return null;
  const database = await openDatabase();
  return requestResult(database.transaction(BATCH_STORE, 'readonly').objectStore(BATCH_STORE).get(historyId));
}

export async function findQuestionHistoryByGenerationId(generationId) {
  if (!generationId) return null;
  const database = await openDatabase();
  const batches = await requestResult(database.transaction(BATCH_STORE, 'readonly').objectStore(BATCH_STORE).getAll());
  return batches.find((batch) => batch.generation_id === generationId
    || batch.generation_runs?.some((run) => run.generation_id === generationId)) || null;
}

export async function deleteQuestionHistoryBatch(historyId) {
  const database = await openDatabase();
  const transaction = database.transaction([BATCH_STORE, SUMMARY_STORE], 'readwrite');
  transaction.objectStore(BATCH_STORE).delete(historyId);
  transaction.objectStore(SUMMARY_STORE).delete(historyId);
  await new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error('Could not delete this question set.'));
    transaction.onabort = () => reject(transaction.error || new Error('Could not delete this question set.'));
  });
  await deleteQuestionAudioForBatch(historyId).catch(() => {});
}

export async function clearQuestionHistory() {
  const database = await openDatabase();
  const transaction = database.transaction([BATCH_STORE, SUMMARY_STORE], 'readwrite');
  transaction.objectStore(BATCH_STORE).clear();
  transaction.objectStore(SUMMARY_STORE).clear();
  await new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error('Could not clear question history.'));
    transaction.onabort = () => reject(transaction.error || new Error('Could not clear question history.'));
  });
  await clearQuestionAudioCache().catch(() => {});
}
