export const BLOOM_LABELS = {
  3: 'Apply',
  4: 'Analyze',
  5: 'Evaluate',
  6: 'Create',
}

export const BLOOM_HELP = {
  3: 'Use knowledge or a method in a situation.',
  4: 'Compare information, find patterns, or identify an error.',
  5: 'Judge a claim, answer, or method using evidence.',
  6: 'Choose and organize ideas to form a solution or plan.',
}

export const DIFFICULTY_LABELS = {
  foundation: 'Foundation',
  core: 'Core',
  extended: 'Extended',
}

export const DIFFICULTY_HELP = {
  foundation: 'Introductory challenge, usually with familiar content and fewer reasoning steps.',
  core: 'Standard challenge, with familiar content and some reasoning.',
  extended: 'Greater challenge, often using less familiar contexts or more reasoning steps.',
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
