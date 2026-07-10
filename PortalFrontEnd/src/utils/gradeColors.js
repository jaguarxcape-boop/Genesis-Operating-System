// BECE-style 1-9 grading bands.
// We intentionally map by the numeric band extracted from values like 'B2', 'C4', etc.
export function getGradeColor(grade) {
  if (!grade) return 'var(--grade-weak)';

  const band = parseInt(String(grade).replace(/\D/g, ''), 10);

  if (Number.isNaN(band)) return 'var(--grade-weak)';
  if (band <= 2) return 'var(--grade-excellent)';
  if (band <= 4) return 'var(--grade-good)';
  if (band <= 6) return 'var(--grade-average)';
  return 'var(--grade-weak)';
}
