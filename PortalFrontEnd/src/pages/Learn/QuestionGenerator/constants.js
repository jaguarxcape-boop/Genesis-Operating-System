export const BLOOM_LABELS = {
  3: 'Apply',
  4: 'Analyze',
  5: 'Evaluate',
  6: 'Create',
}

export const BLOOM_HELP = {
  3: 'Apply: use knowledge or a method in a situation.',
  4: 'Analyze: compare information, find patterns, or identify an error.',
  5: 'Evaluate: judge a claim, answer, or method using evidence.',
  6: 'Create: choose and organize ideas to form a solution or plan.',
}

export const RESPONSE_TYPE_OPTIONS = [
  {
    value: 'multiple_choice',
    label: 'Multiple choice',
    shortHint: 'Four answer options (A–D) with explanation.',
    isAvailable: () => true,
  },
  {
    value: 'subjective',
    label: 'Written response',
    shortHint: 'Structured questions with model answers and marking guide.',
    isAvailable: ({ subjectiveAllowed }) => Boolean(subjectiveAllowed),
    lockedReason: 'Basic 1–6 Mathematics only',
  },
]

const VALID_BLOOM_LEVELS = new Set([3, 4, 5, 6])

export function normalizeBloomLevels(value, fallback = [4]) {
  const raw = Array.isArray(value) ? value : value == null ? [] : [value]
  const normalized = Array.from(new Set(
    raw.map((item) => Number(item)).filter((item) => VALID_BLOOM_LEVELS.has(item)),
  )).sort((a, b) => a - b)
  return normalized.length ? normalized : [...fallback]
}

export function formatBloomSummary(value) {
  return normalizeBloomLevels(value)
    .map((level) => BLOOM_LABELS[level])
    .filter(Boolean)
    .join(', ')
}

export function getOptionCompatibilityWarning({ questionFormat, bloomLevels }) {
  if (questionFormat !== 'multiple_choice') return ''
  const levels = normalizeBloomLevels(bloomLevels)
  if (levels.includes(6)) {
    return 'Create works best with written response. Review generated multiple-choice items carefully.'
  }
  if (levels.includes(5)) {
    return 'Evaluate items can be subtle in multiple choice. Check that distractors stay clearly wrong.'
  }
  return ''
}

export const DIFFICULTY_LABELS = {
  foundation: 'Foundation',
  core: 'Core',
  extended: 'Extended',
}

export const DIFFICULTY_HELP = {
  foundation: 'Familiar content, fewer reasoning steps.',
  core: 'Familiar content, some reasoning.',
  extended: 'Less familiar contexts, deeper reasoning.',
}

export const SCOPES = [
  { value: 'all', label: 'All topics' },
  { value: 'strand', label: 'Strand' },
  { value: 'sub_strand', label: 'Sub-strand' },
  { value: 'content_standard', label: 'Content standard' },
]

export const DEPARTMENTS = [
  { name: 'Lower Primary', levels: ['Basic 1', 'Basic 2', 'Basic 3'] },
  { name: 'Upper Primary', levels: ['Basic 4', 'Basic 5', 'Basic 6'] },
  { name: 'JHS', levels: ['JHS 1', 'JHS 2', 'JHS 3'] },
]

export const SINGLE_STAGES = ['subject', 'department', 'class', 'strand', 'sub-strand', 'content standard', 'indicator']

export const STEPS = ['Choose topic', 'Set options', 'Review']
export const STORAGE_KEY = 'genesis_public_question_batch'
export const ACTIVE_BATCH_KEY = 'genesis_public_question_active_batch'

export const CORE_SUBJECTS = new Set([
  'english',
  'english language',
  'mathematics',
  'maths',
  'math',
  'science',
  'integrated science',
  'social studies',
])

export const SAMPLE_TOPIC_TARGET = {
  subject: 'Social Studies',
  level: 'JHS 2',
  code: 'B8.1.1.1.1',
  fallbackDescription: 'Examine water pollution as an environmental challenge',
  defaults: {
    quantity: 5,
    bloom: 4,
    difficulty: 'core',
  },
}

export const QUICK_START_STORAGE_KEY = 'genesis_dismissed_quick_start'

export const choiceFlashStyle = (index = 0) => ({
  '--question-choice-flash-delay': `${Math.max(0, index) * 380}ms`,
});
