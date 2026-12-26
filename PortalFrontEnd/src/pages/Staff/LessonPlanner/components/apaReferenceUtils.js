import { toTextList } from '../planViewUtils';

const DEFAULT_AUTHOR = 'National Council for Curriculum and Assessment (NaCCA)';
const DEFAULT_PUBLISHER = 'Ministry of Education, Ghana';

function inferBandMeta(subjectName, levelName) {
  const subject = String(subjectName || '').trim() || 'Curriculum';
  const level = String(levelName || '').trim();
  const levelLower = level.toLowerCase();

  if (/\b(?:kg|kindergarten)\b/.test(levelLower)) {
    return {
      year: '2019',
      title: 'Kindergarten curriculum for KG1\u2013KG2',
    };
  }
  if (/\b(?:jhs|junior high|b7|b8|b9|basic\s*[789])\b/.test(levelLower)) {
    return {
      year: '2020',
      title: `${subject} curriculum for B7\u2013B10 (Common Core Programme)`,
    };
  }
  if (/\b(?:shs|senior high|ss)\b/.test(levelLower)) {
    return {
      year: '2023',
      title: `${subject} curriculum for secondary education (SHS 1\u20133)`,
    };
  }
  if (/\b(?:basic\s*[456]|b[456]|p[456]|primary\s*[456])\b/.test(levelLower)) {
    const isUpperOnly = /\b(?:computing|ict|french)\b/i.test(subject);
    return {
      year: '2019',
      title: `${subject} curriculum for primary schools (${isUpperOnly ? 'Basic 4\u20136' : 'Basic 1\u20136'})`,
    };
  }
  return {
    year: '2019',
    title: `${subject} curriculum for primary schools (Basic 1\u20136)`,
  };
}

export function buildClientApaReference(meta = {}) {
  const { year, title } = inferBandMeta(meta.subject, meta.level);
  const levelLabel = String(meta.level || '').trim() || 'Basic';
  const formatted = `${DEFAULT_AUTHOR}. (${year}). ${title} (${levelLabel}). ${DEFAULT_PUBLISHER}.`;
  return {
    author: DEFAULT_AUTHOR,
    year,
    title,
    level_label: levelLabel,
    pages: '',
    parenthetical: levelLabel,
    publisher: DEFAULT_PUBLISHER,
    formatted,
  };
}

export function formatApaReferencePlainText(referenceApa, fallbackText = '', meta = {}) {
  if (referenceApa && typeof referenceApa === 'object' && referenceApa.formatted) {
    return String(referenceApa.formatted).replace(/\u2014/g, '-');
  }
  if (typeof fallbackText === 'string' && fallbackText.trim()) {
    return fallbackText.trim().replace(/\u2014/g, '-');
  }
  return buildClientApaReference(meta).formatted;
}

export function resolvePhase2Competencies(lesson = {}, phases = null) {
  const lessonPhases = phases || lesson?.phases || lesson || {};
  const steps = Array.isArray(lessonPhases?.phase_2_main_activities)
    ? lessonPhases.phase_2_main_activities
    : Array.isArray(lesson?.main_activities)
      ? lesson.main_activities
      : [];
  const seen = new Set();
  const collected = [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    for (const item of toTextList(step.core_competencies_applied)) {
      const key = item.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      collected.push(item.trim());
    }
  }
  return collected;
}
