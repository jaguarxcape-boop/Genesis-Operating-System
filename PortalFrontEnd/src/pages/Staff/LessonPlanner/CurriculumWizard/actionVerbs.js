export const BLOOM_ACTION_VERB_GROUPS = Object.freeze([
  {
    id: 'remember',
    label: 'Remember',
    description: 'Retrieve facts and recognize information',
    verbs: 'cite define identify label list locate name observe read recall recite recognise recognize state'.split(' '),
  },
  {
    id: 'understand',
    label: 'Understand',
    description: 'Explain meaning and show comprehension',
    verbs: 'categorise categorize classify communicate describe discuss exemplify explain illustrate inform interpret match order paraphrase relate report represent sequence share summarise summarize translate'.split(' '),
  },
  {
    id: 'apply',
    label: 'Apply',
    description: 'Use knowledge, methods, or skills',
    verbs: 'act add apply calculate collect complete compute conduct convert demonstrate dramatise dramatize draw educate execute graph map measure mix multiply operate participate perform plant plot practice practise pronounce record respond show sing solve speak subtract survey transcribe use'.split(' '),
  },
  {
    id: 'analyze',
    label: 'Analyze',
    description: 'Examine parts, patterns, and relationships',
    verbs: 'analyse analyze compare contrast derive determine differentiate distinguish divide examine explore extract factor group infer investigate organise organize outline predict research sort trace'.split(' '),
  },
  {
    id: 'evaluate',
    label: 'Evaluate',
    description: 'Judge ideas using evidence or criteria',
    verbs: 'advocate appraise assess check choose critique debate estimate evaluate judge justify prove recommend review select support test verify'.split(' '),
  },
  {
    id: 'create',
    label: 'Create',
    description: 'Produce or plan something new',
    verbs: 'arrange assemble build compose construct create design develop draft formulate generate make model modify paint plan prepare present produce propose sketch weave write'.split(' '),
  },
].map((group) => Object.freeze({
  ...group,
  verbs: Object.freeze(group.verbs),
})));

export const ACTION_VERBS = Object.freeze(
  BLOOM_ACTION_VERB_GROUPS.flatMap(({ verbs }) => verbs),
);

const ACTION_VERB_SET = new Set(ACTION_VERBS);

export function insertActionVerb(value, verb) {
  const text = typeof value === 'string' ? value : '';
  const normalizedVerb = typeof verb === 'string' && ACTION_VERB_SET.has(verb.toLowerCase())
    ? verb.toLowerCase()
    : '';
  if (!normalizedVerb) return { value: text, caret: text.length };

  const learnerPrefix = /^(\s*(?:learners|students|pupils)\s+can\b\s*)/i.exec(text);
  const prefixLength = learnerPrefix?.[0].length || 0;
  const remaining = text.slice(prefixLength);
  const existingVerb = /^([a-z]+)\b/i.exec(remaining);
  const content = existingVerb && ACTION_VERB_SET.has(existingVerb[1].toLowerCase())
    ? remaining.slice(existingVerb[0].length).trimStart()
    : remaining.trimStart();
  const prefix = learnerPrefix?.[1] || 'Learners can ';
  const nextValue = `${prefix}${normalizedVerb} ${content}`;

  return {
    value: nextValue,
    caret: prefix.length + normalizedVerb.length + 1,
  };
}
