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
  differentiation: 'phase_3_reflection',
};

const BLOCK_LABELS = {
  materials: 'Listing teaching & learning materials…',
  keywords: 'Identifying key vocabulary…',
  competencies: 'Mapping NaCCA core competencies…',
  starter_teacher: 'Writing Phase 1 Starter (Teacher activities)…',
  starter_learner: 'Writing Phase 1 Starter (Learner activities)…',
  activity_teacher: 'Writing Phase 2 Main Activity (Teacher)…',
  activity_learner: 'Writing Phase 2 Main Activity (Learner)…',
  board_notes: 'Drafting learner board notes…',
  exercises: 'Writing class exercises…',
  reflection_plenary: 'Writing Phase 3 Reflection & Plenary…',
  reflection_questions: 'Writing formative assessment questions…',
  reflection_homework: 'Writing take-home practice task…',
  differentiation: 'Adding support & extension notes…',
};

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

  for (const block of blocks) {
    if (!block || !block.kind) continue;
    activeBlock = block;
    const text = String(block.text || '').trim();
    const attrs = block.attrs || {};

    switch (block.kind) {
      case 'materials':
        materials.push(...parseListLines(text));
        break;
      case 'keywords':
        keywords.push(...parseListLines(text));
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

  const activeKind = activeBlock && !activeBlock.closed ? activeBlock.kind : null;
  const activePhase = activeKind ? (BLOCK_PHASE_MAP[activeKind] ?? null) : null;
  const activeLabel = activeKind
    ? (BLOCK_LABELS[activeKind] || 'Writing lesson plan…')
    : (blocks.length > 0 ? 'Checking timing and curriculum alignment…' : '');

  return {
    partialLesson: {
      ...(baseLesson || {}),
      ...(materials.length > 0 ? { teaching_learning_materials: materials } : {}),
      ...(keywords.length > 0 ? { key_words: keywords } : {}),
      phases,
    },
    activePhase,
    activeSlotId: activeBlock && !activeBlock.closed ? activeBlock.slot_id : null,
    activeLabel,
  };
}

/**
 * Compile incremental streamed outline blocks into a live outline preview
 * displayed during outline generation before full sequence review.
 */
export function compileStreamBlocksToOutlinePreview(blocks = []) {
  let title = '';
  let rationale = '';
  const lessons = [];

  for (const block of blocks) {
    if (!block || !block.kind) continue;
    const text = String(block.text || '').trim();
    const attrs = block.attrs || {};

    if (block.kind === 'outline_title') {
      title = text.split('\n')[0]?.trim() || title;
    } else if (block.kind === 'outline_rationale') {
      rationale = rationale ? `${rationale} ${text}`.trim() : text;
    } else if (block.kind === 'outline_lesson') {
      const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
      const focusLine = lines.find((l) => /^focus\s*:/i.test(l));
      const outcomes = lines
        .filter((l) => /^[-*•]?\s*outcome/i.test(l))
        .map((l) => l.replace(/^[-*•]?\s*outcome(?:\s*\[[^\]]+\])?(?:\s*\([^)]+\))?\s*:\s*/i, '').trim())
        .filter(Boolean);
      lessons.push({
        slotId: block.slot_id,
        day: Number(attrs.day) || lessons.length + 1,
        title: (attrs.title || block.title || `Lesson ${lessons.length + 1}`).trim(),
        codes: String(attrs.codes || '').split(/[,;\s]+/).filter(Boolean),
        focus: focusLine ? focusLine.replace(/^focus\s*:\s*/i, '').trim() : '',
        outcomes,
        rawText: text,
        closed: Boolean(block.closed),
      });
    }
  }

  return { title, rationale, lessons };
}
