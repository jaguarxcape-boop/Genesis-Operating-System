export function coverageOverrideKey(index, exemplar) {
  return `${index}:${exemplar}`;
}

export function isCoverageOutcomeCountValid(outcomes, exemplars) {
  return outcomes.every((outcome) => typeof outcome === 'string' && outcome.trim()) &&
    (outcomes.length === 0 || outcomes.length === 1 || outcomes.length === exemplars.length);
}

export function isExemplarCoverageRequested(exemplarScope, exemplars) {
  return exemplarScope === 'all' && Array.isArray(exemplars) && exemplars.length > 0;
}

export function resolveCoverageOutcomes(outcomes, exemplars, overrides = {}) {
  if (outcomes.length !== 1) return outcomes;
  const shared = outcomes[0].trim();
  return exemplars.map((exemplar, index) => (
    overrides[coverageOverrideKey(index, exemplar)]?.trim() || shared
  ));
}

export function teacherCoverageOutcomesForRetry(plan) {
  if (plan?.performance_indicators_source !== 'teacher') return undefined;
  const lessons = plan.exemplar_lessons;
  if (!Array.isArray(lessons) || !lessons.length) return null;
  const outcomes = lessons.map((lesson) => lesson?.performance_indicators?.[0]);
  return outcomes.every((outcome) => typeof outcome === 'string' && outcome.trim())
    ? outcomes.map((outcome) => outcome.trim())
    : null;
}
