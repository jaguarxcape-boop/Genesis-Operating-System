const STOP_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'into', 'of', 'on',
  'or', 'the', 'their', 'this', 'to', 'using', 'with', 'learners', 'can',
]);

function comparisonTokens(value) {
  return String(value || '')
    .toLocaleLowerCase()
    .replace(/^learners\s+can\s+/, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter((token) => token && !STOP_WORDS.has(token));
}

function tokenSimilarity(left, right) {
  const leftTokens = new Set(comparisonTokens(left));
  const rightTokens = new Set(comparisonTokens(right));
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
  [...existing, ...(Array.isArray(values) ? values : [])].forEach((value) => {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) return;
    const duplicateOf = kept.find((candidate) => (
      typeof candidate === 'string' && tokenSimilarity(text, candidate) >= 0.82
    ));
    if (duplicateOf) removed.push({ indicator: text, keptIndicator: duplicateOf });
    else kept.push(text);
  });
  return { indicators: kept, removed };
}
