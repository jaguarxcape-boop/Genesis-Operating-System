import { DRAFT_STORAGE_KEY, WEEK_PREFERENCES_STORAGE_KEY } from './constants';

export const formatDateInput = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const formatDateLabel = (dateValue) => {
  if (!dateValue) return '';
  const date = new Date(`${dateValue}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? dateValue
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

export const getCalendarWeekNumber = (dateValue) => {
  if (!dateValue) return 1;
  const date = new Date(`${dateValue}T00:00:00`);
  if (Number.isNaN(date.getTime())) return 1;
  const utcDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  return Math.ceil((((utcDate - yearStart) / 86400000) + 1) / 7);
};

export const getCurrentWeekDates = () => {
  const today = new Date();
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
  const friday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 4);
  return { start: formatDateInput(monday), end: formatDateInput(friday) };
};

export const loadWeekPreferences = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(WEEK_PREFERENCES_STORAGE_KEY) || '{}');
    return {
      term: typeof saved.term === 'string' ? saved.term : '',
      classStream: typeof saved.classStream === 'string' ? saved.classStream : '',
    };
  } catch {
    return { term: '', classStream: '' };
  }
};

export const loadSavedDraft = () => {
  try {
    const localRaw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (localRaw) return JSON.parse(localRaw);

    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw);
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    return draft;
  } catch (err) {
    console.warn('Failed to parse learner plan draft:', err);
    return null;
  }
};
