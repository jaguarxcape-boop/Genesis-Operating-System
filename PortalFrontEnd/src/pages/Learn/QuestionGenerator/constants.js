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
    help: 'At least 30% diagrams/tables when your selected indicators call for visuals.',
  },
  {
    value: 'more',
    label: 'More diagrams',
    help: '40–50% diagrams/tables when your selected indicators call for visuals.',
  },
  {
    value: 'none',
    label: 'Text only',
    help: 'No diagrams. Best for quick oral drills or low-ink printing.',
  },
]

const CHART_VISUAL_TYPES = new Set([
  'bar_chart',
  'pie_chart',
  'line_graph',
  'coordinate_graph',
  'function_graph',
])

const SHAPE_VISUAL_TYPES = new Set([
  'mensuration_shape',
  'triangle_diagram',
  'angle_diagram',
  'venn_diagram',
  'shaded_grid',
  'number_line',
  'sequence',
])

export function getIndicatorVisualTag(indicator) {
  if (indicator?.needs_diagram !== true) return null
  const types = Array.isArray(indicator.diagram_types) ? indicator.diagram_types : []
  const hasTable = types.includes('table')
  const hasChart = types.some((t) => CHART_VISUAL_TYPES.has(t))
  const hasShape = types.some((t) => SHAPE_VISUAL_TYPES.has(t))

  if (hasTable && !hasChart && !hasShape) {
    return {
      label: 'Tables',
      kind: 'table',
      title: indicator.diagram_note || 'Supports table-based questions',
    }
  }
  if (hasTable && hasChart) {
    return {
      label: 'Tables & charts',
      kind: 'table',
      title: indicator.diagram_note || 'Supports tables and chart questions',
    }
  }
  if (hasTable && hasShape) {
    return {
      label: 'Diagrams & tables',
      kind: 'table',
      title: indicator.diagram_note || 'Supports diagram and table questions',
    }
  }
  if (hasChart && !hasShape) {
    return {
      label: 'Graphs & charts',
      kind: 'chart',
      title: indicator.diagram_note || 'Supports graph and chart questions',
    }
  }
  return {
    label: 'Diagrams',
    kind: 'diagram',
    title: indicator.diagram_note || 'Supports diagram-based questions',
  }
}

export function computeExpectedDiagramRange({ selectedIndicators, quantity, visualMode = 'auto' }) {
  const list = Array.isArray(selectedIndicators) ? selectedIndicators : []
  const audited = list.length > 0 && list.some((ind) => typeof ind?.needs_diagram === 'boolean')
  if (!audited) {
    return {
      audited: false,
      diagramIndicatorsCount: 0,
      totalIndicatorsCount: list.length,
      minDiagrams: 0,
      targetDiagrams: 0,
    }
  }

  const qty = Math.max(0, Number(quantity) || 0)
  const total = list.length
  const diag = list.filter((ind) => ind?.needs_diagram === true).length
  if (visualMode === 'none' || diag <= 0 || qty <= 0) {
    return {
      audited: true,
      diagramIndicatorsCount: diag,
      totalIndicatorsCount: total,
      minDiagrams: 0,
      targetDiagrams: 0,
    }
  }

  let eligible = qty
  if (diag < total) {
    const textCount = total - diag
    const proportional = Math.round((qty * diag) / total)
    const maxWithoutStarving = Math.max(1, qty - textCount)
    const rawE = qty >= total ? Math.max(diag, proportional) : Math.max(1, proportional)
    eligible = Math.max(1, Math.min(maxWithoutStarving, rawE))
  }

  if (visualMode === 'more') {
    const minDiagrams = Math.min(eligible, Math.ceil(qty * 0.4))
    const targetDiagrams = Math.max(minDiagrams, Math.min(eligible, Math.ceil(qty * 0.5)))
    return {
      audited: true,
      diagramIndicatorsCount: diag,
      totalIndicatorsCount: total,
      minDiagrams,
      targetDiagrams,
    }
  }

  const minDiagrams = Math.min(eligible, Math.ceil(qty * 0.3))
  return {
    audited: true,
    diagramIndicatorsCount: diag,
    totalIndicatorsCount: total,
    minDiagrams,
    targetDiagrams: minDiagrams,
  }
}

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

export const READING_LEVEL_ELIGIBLE_LEVELS = new Set([
  'Basic 1',
  'Basic 2',
  'Basic 3',
  'Basic 4',
  'Basic 5',
])

const LOWER_PRIMARY_SIMPLE_DEFAULTS = new Set(['Basic 1', 'Basic 2', 'Basic 3'])

export const READING_LEVEL_OPTIONS = [
  {
    value: 'simple',
    label: 'Simple',
    help: 'Short sentences and everyday words. Keeps the same thinking skill.',
  },
  {
    value: 'medium',
    label: 'Medium',
    help: 'Standard Primary textbook English. Keeps the same thinking skill.',
  },
  {
    value: 'challenging',
    label: 'Challenging',
    help: 'Richer academic vocabulary for confident readers. Keeps the same thinking skill.',
  },
]

export const READING_LEVEL_LABELS = {
  simple: 'Simple',
  medium: 'Medium',
  challenging: 'Challenging',
}

export function isReadingLevelEligible(level = '') {
  const norm = String(level || '').replace(/\s+/g, ' ').trim()
  return READING_LEVEL_ELIGIBLE_LEVELS.has(norm)
}

export function defaultReadingLevelForClass(level = '') {
  const norm = String(level || '').replace(/\s+/g, ' ').trim()
  if (!READING_LEVEL_ELIGIBLE_LEVELS.has(norm)) return ''
  return LOWER_PRIMARY_SIMPLE_DEFAULTS.has(norm) ? 'simple' : 'medium'
}

export function areQuestionOptionsDefault({
  questionFormat,
  quantity,
  difficulty,
  bloom,
  visualMode = 'auto',
  level = '',
  readingLevel = '',
  indicatorFocus = '',
  indicatorFocusById = null,
  defaultQuestionQuantity,
}) {
  const selectedBlooms = normalizeBloomLevels(bloom)
  const expectedReadingLevel = defaultReadingLevelForClass(level)
  const readingIsDefault = !expectedReadingLevel || !readingLevel || readingLevel === expectedReadingLevel
  const hasIndicatorFocus = Boolean(String(indicatorFocus || '').trim())
    || Boolean(indicatorFocusById && Object.values(indicatorFocusById).some((val) => String(val || '').trim()))
  return questionFormat === 'multiple_choice'
    && Number(quantity) === defaultQuestionQuantity
    && difficulty === 'core'
    && visualMode === 'auto'
    && readingIsDefault
    && !hasIndicatorFocus
    && selectedBlooms.length === DEFAULT_BLOOM_LEVELS.length
    && selectedBlooms.every((item, index) => item === DEFAULT_BLOOM_LEVELS[index])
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
