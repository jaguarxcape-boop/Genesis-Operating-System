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

export function curriculumIndicatorsInOrder(tree, subject, level) {
  return (tree?.strands || []).flatMap((strand) => (strand.sub_strands || []).flatMap((subStrand) => (
    (subStrand.content_standards || []).flatMap((standard) => (standard.indicators || []).map((indicator) => ({
      ...indicator,
      strand: strand.name,
      sub_strand: subStrand.name,
      standard: standard.code,
      subject,
      level,
    })))
  )));
}

export function nextCurriculumIndicator(tree, code, subject, level) {
  if (!code) return null;
  const indicators = curriculumIndicatorsInOrder(tree, subject, level);
  const index = indicators.findIndex((indicator) => indicator.code === code);
  return index < 0 ? null : indicators[index + 1] || null;
}

export function summarizeIndicatorCoverage(indicators = []) {
  const strands = new Map();
  indicators.forEach((indicator) => {
    const strandName = indicator.strand || 'Selected curriculum';
    const subStrandName = indicator.sub_strand || 'Other indicators';
    if (!strands.has(strandName)) strands.set(strandName, new Map());
    const subStrands = strands.get(strandName);
    subStrands.set(subStrandName, (subStrands.get(subStrandName) || 0) + 1);
  });
  return [...strands.entries()].map(([strand, subStrands]) => ({
    strand,
    subStrands: [...subStrands.entries()].map(([name, count]) => ({ name, count })),
  }));
}
