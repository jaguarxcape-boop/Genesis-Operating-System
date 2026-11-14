export function indicatorIdsForSubStrand(subStrand) {
  return [...new Set(subStrand.content_standards.flatMap((standard) => standard.indicators.map((indicator) => indicator.id)))];
}

export function indicatorIdsForStrand(strand) {
  return [...new Set(strand.sub_strands.flatMap(indicatorIdsForSubStrand))];
}

export function updateIndicatorsForStrand(current, ids, checked, firstStrand) {
  if (!checked) return current.filter((id) => !ids.includes(id));
  return firstStrand ? ids : [...new Set([...current, ...ids])];
}

export function suggestedQuestionCount(indicatorCount) {
  return Math.min(40, Math.max(5, indicatorCount));
}
