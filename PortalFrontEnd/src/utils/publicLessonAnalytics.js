const VISITOR_STORAGE_KEY = 'genesis_public_lesson_visitor_id';
let temporaryVisitorId = null;

function createVisitorId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();

  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10).join('')}`;
}

export function getPublicLessonVisitorId() {
  if (temporaryVisitorId) return temporaryVisitorId;

  try {
    const existingId = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existingId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(existingId)) {
      return existingId;
    }

    temporaryVisitorId = createVisitorId();
    window.localStorage.setItem(VISITOR_STORAGE_KEY, temporaryVisitorId);
    return temporaryVisitorId;
  } catch (error) {
    console.warn('Public lesson analytics will use a temporary browser ID:', error);
    temporaryVisitorId = createVisitorId();
    return temporaryVisitorId;
  }
}
