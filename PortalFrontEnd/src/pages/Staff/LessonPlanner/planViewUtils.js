/** Formats an ISO-ish date for the printed sheet. Invalid input prints blank. */
export const formatSheetDate = (value) => {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB');
};

export const formatDateInput = (value) => {
  const text = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
};

/**
 * Normalises plan fields that may be a list or a single string while retaining
 * structured entries for consumers that understand their shape.
 */
export const toList = (value) => {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
};

export const getConfiguredLessonDuration = (planData = {}, lessons = []) => {
  const suppliedLessons = Array.isArray(lessons) ? lessons : [];
  const sourceLessons = suppliedLessons.length
    ? suppliedLessons
    : [...toList(planData.teaching_days), ...toList(planData.exemplar_lessons)];
  const candidates = [
    planData.class_duration,
    planData.duration_minutes,
    ...sourceLessons.flatMap((lesson) => [
      lesson?.available_duration_minutes,
      lesson?.available_duration,
    ]),
    planData.scheme?.period_minutes,
    planData.scheme_summary?.period_minutes,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate > 0) {
      return candidate;
    }
    const match = String(candidate ?? '').trim().match(/^(\d+)(?:\s*(?:mins?|minutes?))?$/i);
    if (match) return Number(match[1]);
  }

  return 60;
};

/** Printable strings only: numbers/booleans coerce; objects do not print. */
export const toTextList = (value) => {
  const items = Array.isArray(value) ? value : [value];
  return items
    .filter((item) => item !== null && item !== undefined)
    .filter((item) => typeof item !== 'object' || item instanceof Date)
    .map((item) => String(item).trim())
    .filter((item) => item.length > 0);
};

/**
 * Normalises keyword payloads from both the current object schema and older
 * string-based AI responses.
 */
export const normaliseKeyWords = (value) => (
  toList(value)
    .map((item) => {
      if (item && typeof item === 'object') {
        const term = String(item.term || item.word || '').trim();
        const meaning = String(item.meaning || item.definition || '').trim();
        if (!term && !meaning) return null;
        return { term: term || meaning, meaning: term ? meaning : '' };
      }
      const term = String(item || '').trim();
      return term ? { term, meaning: '' } : null;
    })
    .filter(Boolean)
);
