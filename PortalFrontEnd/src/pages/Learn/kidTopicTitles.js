/**
 * Topic display helpers for Basic 1-6 and JHS 1-3 learners.
 *
 * Topic titles stay as written in the curriculum while fixing obvious spacing
 * typos (such as "theterm's" -> "the term's") for display only. The full
 * original indicator ID and text remain intact for backend requests.
 */

export function formatTopicDescription(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .replace(/\btheterm(['’]s)?\b/gi, (_, suffix = '') => `the term${suffix}`)
    .trim();
}

/**
 * Returns the full topic title for display without truncating with "...".
 */
export function getKidTopicTitle(indicator) {
  if (!indicator || typeof indicator !== 'object') return '';

  const explicit = [indicator.kidTitle, indicator.title, indicator.topic_name]
    .find((value) => typeof value === 'string' && value.trim().length > 0);
  if (explicit) return formatTopicDescription(explicit);

  return formatTopicDescription(indicator.description || '');
}
