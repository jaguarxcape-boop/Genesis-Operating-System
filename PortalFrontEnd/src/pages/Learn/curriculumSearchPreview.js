const FEATURED_SUBJECT_ORDER = [
  'science',
  'english language',
  'mathematics',
  'social studies',
  'computing',
  'religious and moral education',
  'creative arts and design',
  'creative arts',
  'ghanaian language',
  'career technology',
  'integrated science',
  'our world and our people',
  'history',
  'biology',
  'chemistry',
  'physics',
  'economics',
  'geography',
  'french',
  'physical and health education',
];

function subjectRank(subject) {
  const normalized = String(subject || '').trim().toLowerCase();
  const idx = FEATURED_SUBJECT_ORDER.indexOf(normalized);
  return idx === -1 ? FEATURED_SUBJECT_ORDER.length : idx;
}

function compareSubjects(a, b) {
  const rankDiff = subjectRank(a) - subjectRank(b);
  if (rankDiff !== 0) return rankDiff;
  return String(a).localeCompare(String(b));
}

function interleaveByLevel(items) {
  const byLevel = new Map();
  for (const item of items) {
    const levelKey = String(item?.level || 'General').trim() || 'General';
    if (!byLevel.has(levelKey)) byLevel.set(levelKey, []);
    byLevel.get(levelKey).push(item);
  }
  const levelQueues = [...byLevel.entries()]
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([, list]) => list);

  const interleaved = [];
  let cursor = 0;
  let added = true;
  while (added) {
    added = false;
    for (const queue of levelQueues) {
      if (cursor < queue.length) {
        interleaved.push(queue[cursor]);
        added = true;
      }
    }
    cursor += 1;
  }
  return interleaved;
}

/**
 * Builds a deterministic, multi-subject & multi-level default preview from a
 * curriculum indicator pool so an empty search query never shows 24 cards of
 * a single alphabetically-first subject (e.g. SHS 1 Additional Mathematics).
 */
export function buildDiverseIndicatorPreview(pool, limit = 24) {
  if (!Array.isArray(pool) || pool.length === 0 || limit <= 0) return [];

  const bySubject = new Map();
  for (const item of pool) {
    const subjectKey = String(item?.subject || 'General').trim() || 'General';
    if (!bySubject.has(subjectKey)) bySubject.set(subjectKey, []);
    bySubject.get(subjectKey).push(item);
  }

  const orderedSubjects = [...bySubject.keys()].sort(compareSubjects);
  const subjectQueues = orderedSubjects.map((subject) => interleaveByLevel(bySubject.get(subject)));

  const result = [];
  let round = 0;
  while (result.length < limit) {
    let addedThisRound = false;
    for (const queue of subjectQueues) {
      if (round < queue.length) {
        result.push(queue[round]);
        addedThisRound = true;
        if (result.length >= limit) break;
      }
    }
    if (!addedThisRound) break;
    round += 1;
  }

  return result;
}

/**
 * Selects a balanced set of popular/core subject chips to display under the
 * search bar so teachers immediately see multi-subject support.
 */
export function getQuickSubjectSuggestions(availableSubjects, limit = 8) {
  if (!Array.isArray(availableSubjects) || availableSubjects.length === 0 || limit <= 0) {
    return [];
  }
  const unique = [...new Set(availableSubjects.map((s) => String(s || '').trim()).filter(Boolean))];
  return unique.sort(compareSubjects).slice(0, limit);
}
