/** Monday–Friday, matching Timetable.DayOfWeek (1–5) on the backend. */
export const WEEK_DAYS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
];

/** Stable lookup key for a (day, period) slot in the weekly matrix. */
export const slotKey = (dayOfWeek, periodId) => `${dayOfWeek}-${periodId}`;

/** Mirrors academics.Period.PeriodType — the school decides which rows are which. */
export const PERIOD_TYPE_LABELS = {
  LESSON: 'Lesson',
  BREAK: 'Break',
  ASSEMBLY: 'Assembly',
};

/** A period with no type predates PeriodType and is treated as a lesson block. */
export const isLessonPeriod = (period) => !period?.period_type || period.period_type === 'LESSON';

/** Human label for a period type, tolerant of unknown values. */
export const periodTypeLabel = (period) => (
  PERIOD_TYPE_LABELS[period?.period_type] || period?.period_type || 'Lesson'
);

/** '08:00:00' -> '08:00' (the API serialises TimeField with seconds). */
export const shortTime = (value) => String(value || '').slice(0, 5);

/** '08:00 – 08:40' for a configured period. */
export const periodWindow = (period) => (
  `${shortTime(period?.start_time)} – ${shortTime(period?.end_time)}`
);

/** Label for a numeric day value (1–5), falling back to the raw value. */
export const dayLabel = (value) => (
  WEEK_DAYS.find((day) => Number(day.value) === Number(value))?.label || `Day ${value}`
);