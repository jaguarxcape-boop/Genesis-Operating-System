const COMMON_TOPICS = [
  'Venn diagrams',
  'Fractions',
  'Decimals',
  'Percentages',
  'Place value',
  'Addition and subtraction',
  'Multiplication and division',
  'Perimeter and area',
  'Angles and shapes',
  'Time and money',
  'Bar charts and pictograms',
  'Factors and multiples',
  'Ratios and proportions',
  'Algebraic expressions',
  'Photosynthesis',
  'Parts of a plant',
  'States of matter',
  'Water cycle',
  'Solar system',
  'Electricity and circuits',
  'Simple machines',
  'Human digestive system',
  'Living and non-living things',
  'Soil types and conservation',
  'Sound and light energy',
  'Weather and climate',
  'Nouns and pronouns',
  'Verbs and tenses',
  'Adjectives and adverbs',
  'Reading comprehension',
  'Punctuation and capitalization',
  'Letter writing',
  'Ghanaian festivals',
  'Map of Ghana and regions',
  'Our environment and sanitation',
  'Citizenship and community',
  'Parts of a computer',
  'Internet safety',
];

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function phoneticKey(word) {
  return word
    .replace(/ph/g, 'f')
    .replace(/v/g, 'b')
    .replace(/ck/g, 'k')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/z/g, 's')
    .replace(/(.)\1+/g, '$1');
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array(b.length + 1);

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) {
      prev[j] = curr[j];
    }
  }
  return prev[b.length];
}

function tokenSimilarity(queryToken, targetToken) {
  if (queryToken === targetToken) return 1;
  if (targetToken.startsWith(queryToken) && queryToken.length >= 3) return 0.9;
  if (phoneticKey(queryToken) === phoneticKey(targetToken)) return 0.92;

  const maxLen = Math.max(queryToken.length, targetToken.length);
  if (maxLen < 3) return 0;
  const dist = levenshtein(queryToken, targetToken);
  const ratio = 1 - dist / maxLen;
  if (dist <= 2 && ratio >= 0.5) return ratio;
  return 0;
}

function scoreCandidate(query, candidateLabel, sameLevel = false) {
  const normQuery = normalizeText(query);
  const normCandidate = normalizeText(candidateLabel);
  if (!normQuery || !normCandidate) return 0;
  if (normQuery === normCandidate) return 100 + (sameLevel ? 10 : 0);

  const queryTokens = normQuery.split(' ').filter(Boolean);
  const candidateTokens = normCandidate.split(' ').filter(Boolean);
  if (!queryTokens.length || !candidateTokens.length) return 0;

  let totalScore = 0;
  let matchedTokens = 0;

  for (const qt of queryTokens) {
    let best = 0;
    for (const ct of candidateTokens) {
      const sim = tokenSimilarity(qt, ct);
      if (sim > best) best = sim;
    }
    if (best >= 0.5) {
      matchedTokens += 1;
      totalScore += best;
    }
  }

  if (matchedTokens === 0) return 0;

  const coverage = matchedTokens / queryTokens.length;
  if (queryTokens.length >= 2 && coverage < 0.5) return 0;

  let score = (totalScore / queryTokens.length) * 60 + coverage * 25;
  if (normCandidate.includes(normQuery)) score += 15;
  if (sameLevel) score += 10;
  if (candidateLabel.length <= 45) score += 5;
  return score;
}

/**
 * Returns a typo correction ("didYouMean") and clickable topic suggestions
 * for a learner's typed topic, prioritizing class-matched curriculum items.
 */
export function getTopicSuggestions(typedTopic, { level = '', indicators = [], maxSuggestions = 4 } = {}) {
  const trimmed = String(typedTopic || '').trim();
  const normQuery = normalizeText(trimmed);
  if (normQuery.length < 2) {
    return { didYouMean: null, suggestions: [] };
  }

  const seen = new Set();
  const candidates = [];

  for (const item of Array.isArray(indicators) ? indicators : []) {
    const label = String(item?.description || '').trim();
    if (!label) continue;
    const key = normalizeText(label);
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push({
      label,
      subject: item.subject || '',
      level: item.level || '',
      indicator: item,
      sameLevel: Boolean(level && item.level === level),
      isCommon: false,
    });
  }

  for (const label of COMMON_TOPICS) {
    const key = normalizeText(label);
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push({
      label,
      subject: '',
      level: '',
      indicator: null,
      sameLevel: false,
      isCommon: true,
    });
  }

  const ranked = candidates
    .map((candidate) => ({
      ...candidate,
      score: scoreCandidate(normQuery, candidate.label, candidate.sameLevel),
    }))
    .filter((candidate) => candidate.score >= 42)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.isCommon !== b.isCommon) return a.isCommon ? -1 : 1;
      return a.label.length - b.label.length;
    });

  const exactMatch = ranked.find((item) => normalizeText(item.label) === normQuery);

  let didYouMean = null;
  if (!exactMatch) {
    const typoTarget = ranked.find((item) => {
      const normLabel = normalizeText(item.label);
      if (normLabel === normQuery) return false;
      const queryWords = normQuery.split(' ');
      const labelWords = normLabel.split(' ');
      if (queryWords.length === labelWords.length) {
        return queryWords.every((qw, idx) => tokenSimilarity(qw, labelWords[idx]) >= 0.55);
      }
      return item.isCommon && item.score >= 70;
    });
    if (typoTarget) {
      didYouMean = typoTarget;
    }
  }

  const suggestions = ranked
    .filter((item) => normalizeText(item.label) !== normQuery && item.label !== didYouMean?.label)
    .slice(0, maxSuggestions);

  return { didYouMean, suggestions };
}
