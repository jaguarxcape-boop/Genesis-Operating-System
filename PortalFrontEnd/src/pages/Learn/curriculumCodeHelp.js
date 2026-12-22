const B_CODE_TO_LEVEL = {
  B1: 'Basic 1',
  B2: 'Basic 2',
  B3: 'Basic 3',
  B4: 'Basic 4',
  B5: 'Basic 5',
  B6: 'Basic 6',
  B7: 'JHS 1 (B7)',
  B8: 'JHS 2 (B8)',
  B9: 'JHS 3 (B9)',
};

const SEGMENT_LABELS = ['Level', 'Strand', 'Sub-Strand', 'Content Standard', 'Indicator'];

/**
 * Parses a canonical NaCCA B1-B9 curriculum code (e.g. "B4.1.3.2.1") into
 * human-readable parts for tooltips and screen readers.
 * Returns null if the code does not match the B1-B9 dotted format.
 */
export function explainCurriculumCode(rawCode) {
  const code = String(rawCode || '').trim();
  if (!/^B[1-9](\.\d+){1,4}$/.test(code)) {
    return null;
  }

  const parts = code.split('.');
  const breakdown = parts.map((value, index) => {
    const label = SEGMENT_LABELS[index] || `Part ${index + 1}`;
    if (index === 0) {
      return {
        token: value,
        label,
        meaning: B_CODE_TO_LEVEL[value] || value,
      };
    }
    return {
      token: value,
      label,
      meaning: `${label} ${value}`,
    };
  });

  const summary = breakdown
    .map((item) => `${item.token} = ${item.meaning}`)
    .join(' · ');

  return {
    code,
    breakdown,
    summary,
  };
}
