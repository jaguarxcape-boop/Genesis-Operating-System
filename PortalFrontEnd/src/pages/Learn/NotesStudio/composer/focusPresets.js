export const DEFAULT_STUDY_FOCUS = [
  {
    id: 'extra_examples',
    label: 'Extra worked examples',
    instruction: 'Include extra step-by-step worked examples.',
  },
  {
    id: 'ghanaian_context',
    label: 'Everyday Ghanaian examples',
    instruction: 'Use relatable everyday Ghanaian examples and contexts.',
  },
  {
    id: 'simple_tone',
    label: 'Simple step-by-step tone',
    instruction: 'Explain concepts in simple, clear step-by-step language.',
  },
  {
    id: 'exam_focus',
    label: 'Exam focus',
    instruction: 'Highlight key exam definitions, common mistakes, and exam-ready (BECE/WASSCE-style) review questions.',
  },
];

export function composeTeacherNotes(customText = '') {
  const lines = DEFAULT_STUDY_FOCUS.map((preset) => preset.instruction);
  const custom = String(customText || '').trim();
  if (custom) lines.push(custom);
  return lines.join(' ').trim();
}
