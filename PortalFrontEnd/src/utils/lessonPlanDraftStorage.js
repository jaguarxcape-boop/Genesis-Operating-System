const LOCAL_DRAFTS_KEY = 'genesis_lesson_plan_drafts_v1';
const ACTIVE_DRAFT_KEY = 'genesis_lesson_plan_active_draft_v1';
const LEGACY_DRAFT_KEY = 'genesis_learner_plan_draft';
const DATABASE_NAME = 'genesis-lesson-plan-drafts';
const DATABASE_VERSION = 1;
const IMAGE_STORE = 'source-images';
const DRAFT_IMAGE_INDEX = 'draft_id';

let databasePromise;

export function createLessonPlanDraftId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    bytes.forEach((_, index) => {
      bytes[index] = Math.floor(Math.random() * 256);
    });
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function parseDraftRecords(raw) {
  if (!raw) return {};
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Saved lesson-plan drafts have an invalid format.');
  }
  return parsed;
}

export function loadLocalLessonPlanDrafts() {
  const raw = localStorage.getItem(LOCAL_DRAFTS_KEY);
  const records = parseDraftRecords(raw);
  return Object.values(records)
    .filter((record) => (
      record &&
      typeof record.id === 'string' &&
      record.draft_data &&
      typeof record.draft_data === 'object'
    ))
    .sort((left, right) => new Date(right.updated_at) - new Date(left.updated_at));
}

export function loadLocalLessonPlanDraft(draftId) {
  if (!draftId) return null;
  return loadLocalLessonPlanDrafts().find((record) => record.id === draftId) || null;
}

export function summarizeLessonPlanDraft(record) {
  const data = record?.draft_data || {};
  const subject = typeof data.selectedSubject === 'string' ? data.selectedSubject.trim() : '';
  const level = typeof data.selectedLevel === 'string' ? data.selectedLevel.trim() : '';
  const docType = typeof data.docType === 'string' ? data.docType : '';
  const title = [subject, level].filter(Boolean).join(', ') || 'New lesson-plan draft';
  const activeStep = Number.isInteger(data.activeStep) && data.activeStep >= 1 && data.activeStep <= 9
    ? data.activeStep
    : 1;
  return {
    id: record.id,
    title,
    material: ({
      lesson_plan: 'Lesson plan',
      learner_notes: 'Learner notes',
      coverage_plan: 'Coverage plan',
    })[docType] || 'Lesson plan',
    active_step: activeStep,
    revision: Number.isInteger(record.revision) ? record.revision : null,
    created_at: record.created_at,
    updated_at: record.updated_at,
  };
}

export function initializeLocalLessonPlanDraftState(initialDocType = null) {
  try {
    let records = loadLocalLessonPlanDrafts();
    const migrated = migrateLegacyLessonPlanDraft();
    if (migrated) records = [migrated, ...records];

    const activeId = getActiveLessonPlanDraftId();
    let activeRecord = records.find((record) => record.id === activeId) || null;
    if (
      initialDocType &&
      activeRecord?.draft_data?.docType &&
      activeRecord.draft_data.docType !== initialDocType
    ) {
      activeRecord = null;
    }
    if (!activeRecord && records.length) {
      activeRecord = initialDocType
        ? records.find((record) => (
            !record.draft_data?.docType || record.draft_data.docType === initialDocType
          ))
        : records[0];
    }
    if (!activeRecord) {
      activeRecord = {
        id: createLessonPlanDraftId(),
        draft_data: null,
        revision: null,
        created_at: null,
        updated_at: null,
      };
    }
    setActiveLessonPlanDraftId(activeRecord.id);
    return {
      activeDraftId: activeRecord.id,
      activeDraftData: activeRecord.draft_data,
      activeDraftRevision: activeRecord.revision,
      drafts: records.map(summarizeLessonPlanDraft),
      error: '',
    };
  } catch (error) {
    return {
      activeDraftId: createLessonPlanDraftId(),
      activeDraftData: null,
      activeDraftRevision: null,
      drafts: [],
      error: error?.message || 'Could not load browser-saved lesson drafts.',
    };
  }
}

export function saveLocalLessonPlanDraft(draftId, draftData, serverRevision = null) {
  if (!draftId || !draftData || typeof draftData !== 'object' || Array.isArray(draftData)) {
    throw new Error('A draft ID and lesson-plan draft object are required.');
  }
  const records = parseDraftRecords(localStorage.getItem(LOCAL_DRAFTS_KEY));
  const previous = records[draftId];
  const timestamp = new Date().toISOString();
  const record = {
    id: draftId,
    draft_data: draftData,
    revision: Number.isInteger(serverRevision)
      ? serverRevision
      : (Number.isInteger(previous?.revision) ? previous.revision : null),
    created_at: previous?.created_at || timestamp,
    updated_at: timestamp,
  };
  records[draftId] = record;
  localStorage.setItem(LOCAL_DRAFTS_KEY, JSON.stringify(records));
  localStorage.setItem(ACTIVE_DRAFT_KEY, draftId);
  return record;
}

export function setActiveLessonPlanDraftId(draftId) {
  if (draftId) localStorage.setItem(ACTIVE_DRAFT_KEY, draftId);
  else localStorage.removeItem(ACTIVE_DRAFT_KEY);
}

export function getActiveLessonPlanDraftId() {
  return localStorage.getItem(ACTIVE_DRAFT_KEY);
}

export function deleteLocalLessonPlanDraft(draftId) {
  const records = parseDraftRecords(localStorage.getItem(LOCAL_DRAFTS_KEY));
  delete records[draftId];
  localStorage.setItem(LOCAL_DRAFTS_KEY, JSON.stringify(records));
  if (getActiveLessonPlanDraftId() === draftId) {
    setActiveLessonPlanDraftId(null);
  }
}

export function migrateLegacyLessonPlanDraft() {
  const legacyRaw = localStorage.getItem(LEGACY_DRAFT_KEY);
  if (!legacyRaw) return null;
  const legacyData = JSON.parse(legacyRaw);
  if (!legacyData || typeof legacyData !== 'object' || Array.isArray(legacyData)) {
    throw new Error('The previous lesson-plan draft has an invalid format.');
  }
  const id = createLessonPlanDraftId();
  const record = saveLocalLessonPlanDraft(id, legacyData);
  localStorage.removeItem(LEGACY_DRAFT_KEY);
  return record;
}

function openDatabase() {
  if (databasePromise) return databasePromise;
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.reject(new Error('This browser does not support saving uploaded lesson images.'));
  }

  databasePromise = new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(IMAGE_STORE)) {
        const images = database.createObjectStore(IMAGE_STORE, {
          keyPath: ['draft_id', 'source_id'],
        });
        images.createIndex(DRAFT_IMAGE_INDEX, 'draft_id');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open lesson image storage.'));
    request.onblocked = () => reject(new Error('Close other lesson-planner tabs to update image storage.'));
  }).catch((error) => {
    databasePromise = null;
    throw error;
  });

  return databasePromise;
}

function waitForTransaction(transaction, failureMessage) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error(failureMessage));
    transaction.onabort = () => reject(transaction.error || new Error(failureMessage));
  });
}

export async function saveLessonPlanDraftImage(draftId, sourceId, file) {
  if (!draftId || !sourceId || typeof Blob === 'undefined' || !(file instanceof Blob)) {
    throw new Error('A draft, source ID, and image file are required for image storage.');
  }
  const database = await openDatabase();
  const transaction = database.transaction(IMAGE_STORE, 'readwrite');
  transaction.objectStore(IMAGE_STORE).put({
    draft_id: draftId,
    source_id: sourceId,
    filename: file.name || 'source-image',
    file,
    updated_at: new Date().toISOString(),
  });
  await waitForTransaction(transaction, 'Could not save this lesson image in browser storage.');
}

export async function getLessonPlanDraftImages(draftId) {
  if (!draftId) return [];
  const database = await openDatabase();
  const transaction = database.transaction(IMAGE_STORE, 'readonly');
  const transactionPromise = waitForTransaction(transaction, 'Could not restore lesson images.');
  const request = transaction.objectStore(IMAGE_STORE).index(DRAFT_IMAGE_INDEX).getAll(draftId);
  const imageRequestPromise = new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not restore lesson images.'));
  });
  const [images] = await Promise.all([imageRequestPromise, transactionPromise]);
  return images;
}

export async function deleteLessonPlanDraftImages(draftId, sourceIds = null) {
  if (!draftId || typeof window === 'undefined' || !window.indexedDB) return;
  const database = await openDatabase();
  const transaction = database.transaction(IMAGE_STORE, 'readwrite');
  const store = transaction.objectStore(IMAGE_STORE);
  if (Array.isArray(sourceIds)) {
    const uniqueSourceIds = [...new Set(sourceIds.filter((sourceId) => (
      typeof sourceId === 'string' && sourceId
    )))];
    uniqueSourceIds.forEach((sourceId) => store.delete([draftId, sourceId]));
    await waitForTransaction(transaction, 'Could not remove lesson images from browser storage.');
    return;
  }
  const request = store.index(DRAFT_IMAGE_INDEX).getAllKeys(draftId);
  request.onsuccess = () => {
    request.result.forEach((key) => store.delete(key));
  };
  await waitForTransaction(transaction, 'Could not remove lesson images from browser storage.');
}
