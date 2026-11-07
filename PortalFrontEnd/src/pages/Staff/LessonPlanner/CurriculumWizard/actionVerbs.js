export const ACTION_VERBS = Object.freeze(
  'act add analyse analyze apply arrange assemble build calculate categorise categorize check choose cite classify collect compare complete compose compute conduct construct contrast convert create demonstrate derive describe design determine differentiate discuss divide draw estimate evaluate examine execute exemplify explain extract factor generate graph group identify illustrate infer interpret investigate judge justify label list map measure mix model multiply name observe operate order organise organize outline paint paraphrase perform plan plant plot predict prepare present produce pronounce prove read recall recite recognise recognize record represent select sequence show sing sketch solve sort speak state subtract summarise summarize support test trace transcribe translate use verify weave write'
    .split(' ')
    .sort((a, b) => a.localeCompare(b)),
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
