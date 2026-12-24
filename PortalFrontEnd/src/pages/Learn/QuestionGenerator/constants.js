export const BLOOM_LABELS = {
  3: 'Apply',
  4: 'Analyze',
  5: 'Evaluate',
  6: 'Create',
}

export const BLOOM_HELP = {
  3: 'Use knowledge or a rule in a situation.',
  4: 'Compare, classify, or find causes.',
  5: 'Judge a claim or method with evidence.',
  6: 'Design a solution or plan.',
}

export const VISUAL_MODE_OPTIONS = [
  {
    value: 'auto',
    label: 'Auto',
    badge: 'Recommended',
    help: 'Include diagrams only when a question genuinely needs one (graphs, maps, geometry).',
  },
  {
    value: 'more',
    label: 'More diagrams',
    help: 'Aim for ~40–50% diagram-based questions where the topic supports visuals.',
  },
  {
    value: 'none',
    label: 'Text only',
    help: 'No diagrams. Best for quick oral drills or low-ink printing.',
  },
]

export const DEFAULT_BLOOM_LEVELS = [3, 4, 5]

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

export function normalizeBloomLevels(value, fallback = []) {
  const raw = Array.isArray(value) ? value : value == null ? [] : [value]
  const normalized = Array.from(new Set(
    raw.map((item) => Number(item)).filter((item) => VALID_BLOOM_LEVELS.has(item)),
  )).sort((a, b) => a - b)
  return normalized.length ? normalized : [...fallback]
}

export function areQuestionOptionsDefault({
  questionFormat,
  quantity,
  difficulty,
  bloom,
  visualMode = 'auto',
  defaultQuestionQuantity,
}) {
  const selectedBlooms = normalizeBloomLevels(bloom)
  return questionFormat === 'multiple_choice'
    && Number(quantity) === defaultQuestionQuantity
    && difficulty === 'core'
    && visualMode === 'auto'
    && selectedBlooms.length === DEFAULT_BLOOM_LEVELS.length
    && selectedBlooms.every((level, index) => level === DEFAULT_BLOOM_LEVELS[index])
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
  const hasEvaluate = levels.includes(5)
  const hasCreate = levels.includes(6)
  if (hasEvaluate && hasCreate) {
    return 'Evaluate and Create items work best with written responses — review distractors carefully, or use Apply & Analyze.'
  }
  if (hasCreate) {
    return 'Create works best with written responses — review generated options carefully, or use Apply & Analyze.'
  }
  if (hasEvaluate) {
    return 'Evaluate items can be subtle in multiple choice — keep them to 1–2 questions, or use Apply & Analyze.'
  }
  return ''
}

export const DIFFICULTY_LABELS = {
  foundation: 'Easy',
  core: 'Normal',
  extended: 'Challenging',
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
  { name: 'SHS', levels: ['SHS 1', 'SHS 2', 'SHS 3'] },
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

export const GHANAIAN_LANGUAGE_DIALECTS = [
  { value: 'asante_twi', label: 'Asante Twi', hint: 'Uses ɛ/Ɛ and ɔ/Ɔ' },
  { value: 'akuapem_twi', label: 'Akuapem Twi', hint: 'Uses ɛ/Ɛ and ɔ/Ɔ' },
  { value: 'fante', label: 'Fante (Mfantse)', hint: 'Uses ɛ/Ɛ and ɔ/Ɔ' },
  { value: 'ewe', label: 'Ewe (Eʋegbe)', hint: 'Uses ɖ, ɛ, ƒ, ɣ, ŋ, ɔ, ʋ' },
  { value: 'ga', label: 'Ga', hint: 'Uses ɛ/Ɛ, ŋ/Ŋ, and ɔ/Ɔ' },
];

const GHANAIAN_LANGUAGE_KEYWORD_RE = /\b(?:ghanaian language and culture|ghanaian languages|ghanaian language|asante twi|akuapem twi|mfantse|eʋegbe|dangme|dagbani|gonja|kasem|nzema|dagaare|kusaal|fante|akan|twi|ewe|ga)\b/i;

export function isGhanaianLanguageSubject(subjectName = '') {
  return GHANAIAN_LANGUAGE_KEYWORD_RE.test(String(subjectName || '').trim());
}

export function inferGhanaianLanguageDialect(subjectName = '') {
  const normalized = String(subjectName || '').trim().toLowerCase();
  if (!normalized) return '';
  if (normalized.includes('asante twi') || normalized.includes('ashanti twi')) return 'asante_twi';
  if (normalized.includes('akuapem twi') || normalized.includes('akwapem twi')) return 'akuapem_twi';
  if (/\b(?:fante|mfantse)\b/i.test(normalized)) return 'fante';
  if (/\b(?:ewe|eʋegbe)\b/i.test(normalized)) return 'ewe';
  if (/\bga\b/i.test(normalized)) return 'ga';
  return '';
}

export function getGhanaianDialectLabel(value = '') {
  return GHANAIAN_LANGUAGE_DIALECTS.find((item) => item.value === value)?.label || '';
}
