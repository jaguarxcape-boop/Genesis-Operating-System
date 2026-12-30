/**
 * Pure adapter converting live SSE block events from `/api/lessons/[public/]stream-plan/`
 * into progressive `WeeklyPlanReview` lesson previews and live outline previews.
 */

const BLOCK_PHASE_MAP = {
  materials: null,
  keywords: null,
  competencies: null,
  starter_teacher: 'phase_1_starter',
  starter_learner: 'phase_1_starter',
  activity_teacher: 'phase_2_main_activities',
  activity_learner: 'phase_2_main_activities',
  board_notes: 'phase_2_main_activities',
  exercises: 'phase_2_main_activities',
  reflection_plenary: 'phase_3_reflection',
  reflection_questions: 'phase_3_reflection',
  reflection_homework: 'phase_3_reflection',
  differentiation: 'differentiation',
};

const BLOCK_LABELS = {
  materials: 'Listing teaching & learning materials…',
  keywords: 'Identifying key vocabulary…',
  competencies: 'Mapping NaCCA core competencies…',
  starter_teacher: 'Writing Phase 1: Starter (Teacher activities)…',
  starter_learner: 'Writing Phase 1: Starter (Learner activities)…',
  activity_teacher: 'Writing Phase 2: Main Activities (Teacher)…',
  activity_learner: 'Writing Phase 2: Main Activities (Learner)…',
  board_notes: 'Drafting learner board notes…',
  exercises: 'Writing class exercises…',
  reflection_plenary: 'Writing Phase 3: Reflection & Plenary…',
  reflection_questions: 'Writing formative assessment questions…',
  reflection_homework: 'Writing take-home practice task…',
  differentiation: 'Writing Differentiation (Support & Extension)…',
};

const OUTLINE_LINE_PREFIXES = ['focus', 'outcome', 'practice', 'teaching', 'assessment', 'source', 'sourcenote', 'source note'];

function isPartialOutlinePrefix(line) {
  const cleaned = String(line || '').replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim().toLowerCase();
  if (!cleaned || cleaned.includes(':')) return false;
  if (cleaned.length > 28) return false;
  return OUTLINE_LINE_PREFIXES.some((prefix) => prefix.startsWith(cleaned) || cleaned.startsWith('outcome'));
}

function parseListLines(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim())
    .filter(Boolean);
}

function parseDurationAttr(attrs) {
  const raw = String(attrs?.duration || '').trim();
  const match = raw.match(/\d+/);
  return match ? `${match[0]} mins` : '';
}

function parseActivityIndex(slotId) {
  const parts = String(slotId || '').split(':');
  const num = Number(parts[1]);
  return Number.isInteger(num) && num >= 1 ? num : 1;
}

/**
 * Compile incremental streamed lesson blocks into a partial `WeeklyPlanReview`
 * lesson shape plus live phase/field status metadata.
 */
export function compileStreamBlocksToLessonPreview(blocks = [], baseLesson = null) {
  const basePhases = baseLesson?.phases && typeof baseLesson.phases === 'object'
    ? baseLesson.phases
    : {};

  const materials = [];
  const keywords = [];
  const competencies = [];
  let starterTeacher = '';
  let starterLearner = '';
  let starterDuration = '';

  const activitiesByIndex = new Map();
  const activityOrder = [];

  let boardNotesTitle = '';
  let boardNotesText = '';
  const exercises = [];

  let reflectionPlenary = '';
  let reflectionDuration = '';
  const reflectionQuestions = [];
  const reflectionHomework = [];
  const differentiation = {};

  const ensureActivity = (idx) => {
    if (!activitiesByIndex.has(idx)) {
      activityOrder.push(idx);
      activitiesByIndex.set(idx, {
        step: `Step ${idx}`,
        title: `Activity ${idx}`,
        duration: '',
        teacher_activities: '',
        learner_activities: '',
        core_competencies_applied: [],
      });
    }
    return activitiesByIndex.get(idx);
  };

  let activeBlock = null;
  let totalChars = 0;

  for (const block of blocks) {
    if (!block || !block.kind) continue;
    activeBlock = block;
    const rawText = String(block.text || '');
    totalChars += rawText.length;
    const text = rawText.trim();
    const attrs = block.attrs || {};

    switch (block.kind) {
      case 'materials':
        materials.push(...parseListLines(text));
        break;
      case 'keywords':
        keywords.push(...parseListLines(text));
        break;
      case 'competencies':
        competencies.push(...parseListLines(text));
        break;
      case 'starter_teacher':
        starterTeacher = starterTeacher ? `${starterTeacher}\n${text}` : text;
        if (!starterDuration) starterDuration = parseDurationAttr(attrs);
        break;
      case 'starter_learner':
        starterLearner = starterLearner ? `${starterLearner}\n${text}` : text;
        if (!starterDuration) starterDuration = parseDurationAttr(attrs);
        break;
      case 'activity_teacher': {
        const idx = parseActivityIndex(block.slot_id);
        const entry = ensureActivity(idx);
        if (attrs.title?.trim() || block.title?.trim()) {
          entry.title = (attrs.title || block.title).trim();
        }
        const dur = parseDurationAttr(attrs);
        if (dur) entry.duration = dur;
        if (attrs.competencies?.trim()) {
          entry.core_competencies_applied = attrs.competencies
            .split(/[;,]/)
            .map((c) => c.trim())
            .filter(Boolean);
        }
        entry.teacher_activities = entry.teacher_activities
          ? `${entry.teacher_activities}\n${text}`
          : text;
        break;
      }
      case 'activity_learner': {
        const idx = parseActivityIndex(block.slot_id);
        const entry = ensureActivity(idx);
        entry.learner_activities = entry.learner_activities
          ? `${entry.learner_activities}\n${text}`
          : text;
        break;
      }
      case 'board_notes':
        if (attrs.title?.trim() || block.title?.trim()) {
          boardNotesTitle = (attrs.title || block.title).trim();
        }
        boardNotesText = boardNotesText ? `${boardNotesText}\n\n${text}` : text;
        break;
      case 'exercises':
        exercises.push(...parseListLines(text));
        break;
      case 'reflection_plenary':
        reflectionPlenary = reflectionPlenary ? `${reflectionPlenary}\n${text}` : text;
        if (!reflectionDuration) reflectionDuration = parseDurationAttr(attrs);
        break;
      case 'reflection_questions':
        reflectionQuestions.push(...parseListLines(text));
        break;
      case 'reflection_homework':
        reflectionHomework.push(...parseListLines(text));
        break;
      case 'differentiation': {
        for (const line of parseListLines(text)) {
          const low = line.toLowerCase();
          if (low.startsWith('support:')) {
            differentiation.support = line.slice(line.indexOf(':') + 1).trim();
          } else if (low.startsWith('extension:') || low.startsWith('challenge:')) {
            differentiation.extension = line.slice(line.indexOf(':') + 1).trim();
          } else if (!differentiation.support) {
            differentiation.support = line;
          } else {
            differentiation.extension = differentiation.extension
              ? `${differentiation.extension} ${line}`
              : line;
          }
        }
        break;
      }
      default:
        break;
    }
  }

  const phases = { ...basePhases };

  if (starterTeacher || starterLearner) {
    phases.phase_1_starter = {
      ...(basePhases.phase_1_starter || {}),
      ...(starterDuration ? { duration: starterDuration } : {}),
      teacher_activities: starterTeacher,
      learner_activities: starterLearner,
    };
  }

  if (activityOrder.length > 0) {
    phases.phase_2_main_activities = activityOrder.map((idx) => activitiesByIndex.get(idx));
  }

  if (boardNotesText) {
    phases.detailed_student_notes = boardNotesTitle
      ? `${boardNotesTitle}\n\n${boardNotesText}`
      : boardNotesText;
  }

  if (exercises.length > 0) {
    phases.class_exercises = exercises;
  }

  if (reflectionPlenary || reflectionQuestions.length > 0 || reflectionHomework.length > 0) {
    phases.phase_3_reflection = {
      ...(basePhases.phase_3_reflection || {}),
      ...(reflectionDuration ? { duration: reflectionDuration } : {}),
      summary_plenary: reflectionPlenary,
      formative_assessment_questions: reflectionQuestions,
      homework_or_project: reflectionHomework,
    };
  }

  const hasDifferentiation = Boolean(differentiation.support || differentiation.extension);
  const activeKind = activeBlock && !activeBlock.closed ? activeBlock.kind : null;
  const activePhase = activeKind ? (BLOCK_PHASE_MAP[activeKind] ?? null) : null;
  const activeSlotId = activeBlock && !activeBlock.closed ? activeBlock.slot_id : null;
  const activeLabel = activeKind
    ? (BLOCK_LABELS[activeKind] || 'Writing lesson plan…')
    : (blocks.length > 0 ? 'Checking timing and curriculum alignment…' : '');

  return {
    partialLesson: {
      ...(baseLesson || {}),
      ...(materials.length > 0 ? { teaching_learning_materials: materials } : {}),
      ...(keywords.length > 0 ? { key_words: keywords } : {}),
      ...(competencies.length > 0 ? { core_competencies: competencies } : {}),
      ...(hasDifferentiation ? { differentiation } : {}),
      phases,
    },
    activeKind,
    activePhase,
    activeSlotId,
    activeLabel,
    streamSignature: `${blocks.length}:${totalChars}:${activeSlotId || ''}`,
  };
}

/**
 * Compile incremental streamed outline blocks into a unified Step 1 live sequence
 * preview whose card anatomy matches the completed reviewable outline 1:1.
 */
export function compileStreamBlocksToOutlinePreview(blocks = [], fallbackIndicatorCodes = []) {
  let title = '';
  let rationale = '';
  const lessons = [];
  const defaultCodes = Array.isArray(fallbackIndicatorCodes)
    ? fallbackIndicatorCodes.filter(Boolean)
    : [];
  const defaultCode = defaultCodes[0] || '';

  let activeBlock = null;
  let activeLessonIndex = -1;
  let activeOutcomeIndex = -1;
  let activeField = null;
  let totalChars = 0;

  for (const block of blocks) {
    if (!block || !block.kind) continue;
    activeBlock = block;
    const rawText = String(block.text || '');
    totalChars += rawText.length;
    const text = rawText.trim();
    const attrs = block.attrs || {};
    const isBlockActive = !block.closed;

    if (block.kind === 'outline_title') {
      title = text.split('\n')[0]?.trim() || title;
      if (isBlockActive) {
        activeField = 'title';
      }
    } else if (block.kind === 'outline_rationale') {
      rationale = rationale ? `${rationale} ${text}`.trim() : text;
      if (isBlockActive) {
        activeField = 'rationale';
      }
    } else if (block.kind === 'outline_lesson') {
      const lessonIdx = lessons.length;
      const rawCodes = String(attrs.codes || '').split(/[,;\s]+/).filter(Boolean);
      const lessonCodes = rawCodes.length > 0 ? [...new Set(rawCodes)] : (defaultCode ? [defaultCode] : []);
      let focus = '';
      const outcomes = [];
      const coverage = [];
      let currentCov = null;
      let lastFieldInLesson = null;

      const lines = rawText.replace(/\r\n/g, '\n').split('\n');
      lines.forEach((rawLine, lineIdx) => {
        const line = rawLine.trim();
        if (!line) return;
        const isLastStreamingLine = isBlockActive && lineIdx === lines.length - 1;
        const stripped = line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim();
        const low = stripped.toLowerCase();

        if (low.startsWith('focus:')) {
          focus = stripped.slice(stripped.indexOf(':') + 1).trim();
          lastFieldInLesson = 'focus';
          return;
        }

        const outcomeMatch = stripped.match(/^outcome(?:\s*\[([^\]]+)\])?(?:\s*\(([^)]+)\))?\s*:\s*(.*)$/i);
        if (outcomeMatch) {
          const outcomeId = (outcomeMatch[1] || '').trim();
          const outcomeCode = (outcomeMatch[2] || '').trim();
          const outcomeText = (outcomeMatch[3] || '').trim();
          const resolvedCode = outcomeCode || lessonCodes[0] || defaultCode;
          if (resolvedCode && !lessonCodes.includes(resolvedCode)) {
            lessonCodes.push(resolvedCode);
          }
          outcomes.push(outcomeText);
          currentCov = {
            indicator_code: resolvedCode,
            performance_indicator: outcomeText,
            teaching_evidence: '',
            assessment_evidence: '',
            ...(outcomeId ? { outcome_id: outcomeId } : {}),
          };
          coverage.push(currentCov);
          lastFieldInLesson = 'outcome';
          return;
        }

        if (currentCov && (low.startsWith('practice:') || low.startsWith('teaching:'))) {
          currentCov.teaching_evidence = stripped.slice(stripped.indexOf(':') + 1).trim();
          lastFieldInLesson = 'practice';
          return;
        }

        if (currentCov && low.startsWith('assessment:')) {
          currentCov.assessment_evidence = stripped.slice(stripped.indexOf(':') + 1).trim();
          lastFieldInLesson = 'assessment';
          return;
        }

        if (low.startsWith('source:') || low.startsWith('sourcenote:') || low.startsWith('source note:')) {
          return;
        }

        if (isLastStreamingLine && isPartialOutlinePrefix(stripped)) {
          return;
        }

        // Continuation text appended to the active field if a line wrapped
        if (lastFieldInLesson === 'focus' && focus) {
          focus = `${focus} ${stripped}`;
        } else if (lastFieldInLesson === 'outcome' && currentCov) {
          const updated = `${currentCov.performance_indicator} ${stripped}`.trim();
          currentCov.performance_indicator = updated;
          outcomes[outcomes.length - 1] = updated;
        } else if (lastFieldInLesson === 'practice' && currentCov) {
          currentCov.teaching_evidence = `${currentCov.teaching_evidence} ${stripped}`.trim();
        } else if (lastFieldInLesson === 'assessment' && currentCov) {
          currentCov.assessment_evidence = `${currentCov.assessment_evidence} ${stripped}`.trim();
        }
      });

      lessons.push({
        slotId: block.slot_id,
        day: Number(attrs.day) || lessonIdx + 1,
        day_number: Number(attrs.day) || lessonIdx + 1,
        title: (attrs.title || block.title || `Lesson ${lessonIdx + 1}`).trim(),
        codes: lessonCodes,
        indicator_codes: lessonCodes,
        focus,
        outcomes,
        performance_indicators: outcomes,
        indicator_coverage: coverage,
        rawText: text,
        closed: Boolean(block.closed),
        isStreaming: isBlockActive,
      });

      if (isBlockActive) {
        activeLessonIndex = lessonIdx;
        activeOutcomeIndex = Math.max(-1, outcomes.length - 1);
        activeField = lastFieldInLesson || 'lesson';
      }
    }
  }

  const indicatorCodes = [...new Set([
    ...defaultCodes,
    ...lessons.flatMap((lesson) => lesson.indicator_codes || []),
  ])];
  const totalOutcomes = new Set(
    lessons.flatMap((lesson) => (lesson.performance_indicators || []).map((p) => p.trim()).filter(Boolean)),
  ).size;
  const activeKind = activeBlock && !activeBlock.closed ? activeBlock.kind : null;
  const activeSlotId = activeBlock && !activeBlock.closed ? activeBlock.slot_id : null;

  return {
    title,
    rationale,
    indicatorCodes,
    lessons,
    totalOutcomes,
    activeKind,
    activeSlotId,
    activeLessonIndex,
    activeOutcomeIndex,
    activeField,
    streamSignature: `${blocks.length}:${totalChars}:${activeSlotId || ''}`,
  };
}
