const STOP_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'into', 'of', 'on',
  'or', 'the', 'their', 'this', 'to', 'using', 'with', 'learners', 'can',
]);

const GHANAIAN_STOP_WORDS = new Set([
  'asuafo', 'asuafoɔ', 'adesuafo', 'adesuafoɔ', 'sukuufo', 'sukuufoɔ',
  'esuafo', 'adzesuafo', 'no', 'betumi', 'bɛtumi', 'botum', 'tumi',
  'a', 'wɔ', 'wɔde', 'wɔdze', 'ne', 'na', 'mu', 'so', 'ho', 'ma', 'ɛwɔ',
  'yɛ', 'de', 'dze', 'fa', 'afa',
]);

const GHANAIAN_STARTER_RE = /^(?:(?:a|e|ade|adze)?suafoɔ?|sukuufoɔ?|kasasuafoɔ?)\s+(?:no\s+)?(?:b[eɛo]tumi|botum|tumi)\s+/u;

function comparisonTokens(value, includeGhanaianStopWords = false) {
  const lowered = String(value || '')
    .toLocaleLowerCase()
    .replace(/^learners\s+can\s+/, '')
    .replace(GHANAIAN_STARTER_RE, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return lowered
    .split(/\s+/)
    .filter((token) => (
      token
      && !STOP_WORDS.has(token)
      && (!includeGhanaianStopWords || !GHANAIAN_STOP_WORDS.has(token))
    ));
}

function tokenSimilarity(left, right, includeGhanaianStopWords = false) {
  const leftTokens = new Set(comparisonTokens(left, includeGhanaianStopWords));
  const rightTokens = new Set(comparisonTokens(right, includeGhanaianStopWords));
  const union = new Set([...leftTokens, ...rightTokens]);
  if (!union.size) return 1;
  let intersectionSize = 0;
  leftTokens.forEach((token) => {
    if (rightTokens.has(token)) intersectionSize += 1;
  });
  return intersectionSize / union.size;
}

export function deduplicatePerformanceIndicators(values, existing = []) {
  const kept = [];
  const removed = [];
  const allItems = [...existing, ...(Array.isArray(values) ? values : [])];
  const includeGhanaianStopWords = allItems.some(
    (item) => typeof item === 'string' && GHANAIAN_STARTER_RE.test(item.trim().toLocaleLowerCase()),
  );
  allItems.forEach((value) => {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) return;
    const duplicateOf = kept.find((candidate) => (
      typeof candidate === 'string'
      && tokenSimilarity(text, candidate, includeGhanaianStopWords) >= 0.82
    ));
    if (duplicateOf) removed.push({ indicator: text, keptIndicator: duplicateOf });
    else kept.push(text);
  });
  return { indicators: kept, removed };
}
