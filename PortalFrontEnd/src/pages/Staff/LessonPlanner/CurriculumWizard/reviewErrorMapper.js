/**
 * Maps Lesson Planner validation / generation errors to their exact Review page
 * source card, wizard target step, focused subfield, and optional conspicuous
 * one-tap Suggested Fix for explicit teacher approval.
 */

const ABSTRACT_VERB_SUGGESTIONS = {
  appreciate: 'describe',
  comprehend: 'explain',
  know: 'state',
  learn: 'demonstrate',
  understand: 'explain',
};

const VALID_SOURCE_FIELDS = new Set([
  'material_type',
  'class_subject',
  'curriculum_area',
  'nacca_indicators',
  'performance_indicators',
  'teaching_time',
  'class_details',
  'source_material',
  'schedule',
]);

/**
 * Compute a safe, teacher-approvable rewrite for common performance indicator phrasing errors.
 */
export function suggestPerformanceIndicatorFixClient(rawText, { subject = '', languageVariant = '' } = {}) {
  const text = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';

  let candidate = text.replace(/^["']|["']$/g, '');
  candidate = candidate.replace(/^(?:[-*•]\s*|\d+[.)]\s*)/, '');
  candidate = candidate.replace(/^By the end of (?:this|the) lesson,?\s*/i, '');

  const isGhanaianLanguage = /ghanaian\s+language|twi|fante|mfantse|ewe|eʋegbe|\bga\b/i.test(
    `${subject} ${languageVariant}`,
  );
  const startsWithEnglishLearnerPrefix = /^(?:learners?|students?|pupils?)\s+(?:(?:will|should|must|can|may|are)\s+)*(?:be\s+able\s+to\s+|can\s+|will\s+|should\s+|must\s+)/i.test(
    candidate,
  );
  if (isGhanaianLanguage && !startsWithEnglishLearnerPrefix) {
    let repaired = candidate.replace(
      /\b(?:[A-Za-zɛɔƐƆ]+3[A-Za-zɛɔƐƆ]*|[A-Za-zɛɔƐƆ]*3[A-Za-zɛɔƐƆ]+)\b/g,
      (token) => (/^[Bb][1-9]$/.test(token) ? token : token.replace(/3/g, 'ɛ')),
    );
    repaired = repaired.replace(/[.!?]+$/, '').trim();
    if (/[.!?]\s+\S/.test(repaired)) {
      repaired = repaired.replace(/[.!?]+\s+/g, '; ');
    }
    const finalText = `${repaired}.`;
    return finalText.toLowerCase() === text.toLowerCase() ? '' : finalText;
  }

  candidate = candidate.replace(
    /^(?:learners?|students?|pupils?)\s+(?:(?:will|should|must|can|may|are)\s+)*be\s+able\s+to\s+/i,
    'Learners can ',
  );
  candidate = candidate.replace(
    /^(?:learners?|students?|pupils?)\s+(?:should|must|will|can)\s+/i,
    'Learners can ',
  );
  candidate = candidate.replace(/[.!?]+$/, '').trim();
  if (/[.!?]\s+\S/.test(candidate)) {
    candidate = candidate.replace(/[.!?]+\s+/g, '; ');
  }

  const verbMatch = /^Learners can\s+([A-Za-z]+)\b(.*)$/i.exec(candidate);
  if (verbMatch) {
    const verb = verbMatch[1].toLowerCase();
    const rest = verbMatch[2].trim();
    if (ABSTRACT_VERB_SUGGESTIONS[verb] && rest.length >= 2) {
      candidate = `Learners can ${ABSTRACT_VERB_SUGGESTIONS[verb]} ${rest}`;
    } else if (verb === 'be') {
      return '';
    }
  } else {
    return '';
  }

  const finalSentence = `${candidate.replace(/[.!?]+$/, '')}.`;
  return finalSentence.toLowerCase() === text.toLowerCase() ? '' : finalSentence;
}

function inferSourceFieldFromMessage(message, data = {}) {
  if (data?.recovery_target === 'source_material') return 'source_material';
  if (data?.error_code === 'weekly_lesson_capacity_exceeded') return 'teaching_time';

  const lower = String(message || '').toLowerCase();
  if (/performance indicator|learner outcome|approved_performance_indicators|observable action verb|exemplar outcome/.test(lower)) {
    return 'performance_indicators';
  }
  if (/source material|uploaded source|source excerpt|poem|source_evidence|extracted source/.test(lower)) {
    return 'source_material';
  }
  if (/duration|minutes per lesson|teaching_days|teaching days|lesson_count|lesson count|exemplar_scope/.test(lower)) {
    return 'teaching_time';
  }
  if (/class_size|class size|learners|teacher_notes|teacher guidance/.test(lower)) {
    return 'class_details';
  }
  if (/ghanaian language|dialect|language_variant|multiple subjects|subject.*level|class_stream/.test(lower)) {
    return 'class_subject';
  }
  if (/sub-strand|sub_strand|strand|content_standard|selected subject, level, and sub-strand/.test(lower)) {
    return 'curriculum_area';
  }
  if (/indicator_code|indicator_codes|indicator_id|curriculum indicator|curriculum scope|too large for one safe weekly|most \d+ indicators/.test(lower)) {
    return 'nacca_indicators';
  }
  if (/date_range|date range|week_number|week number|\bterm\b/.test(lower)) {
    return 'schedule';
  }
  if (/artifact_type|weekly planning is available|coverage plans require|indicator-based lessons require/.test(lower)) {
    return 'material_type';
  }
  return null;
}

function stepForSourceField(sourceField, { isLearnerNotes = false } = {}) {
  switch (sourceField) {
    case 'material_type':
      return 1;
    case 'class_subject':
      return 2;
    case 'curriculum_area':
      return isLearnerNotes ? 2 : 3;
    case 'nacca_indicators':
    case 'performance_indicators':
      return 4;
    case 'teaching_time':
      return isLearnerNotes ? 7 : 6;
    case 'class_details':
      return isLearnerNotes ? 7 : 6;
    case 'source_material':
      return isLearnerNotes ? 7 : 4;
    case 'schedule':
      return isLearnerNotes ? 7 : 6;
    default:
      return 7;
  }
}

function defaultActionLabel(sourceField, { itemIndex = null, focusSubfield = '', scope = '' } = {}) {
  switch (sourceField) {
    case 'material_type':
      return 'Change material type';
    case 'class_subject':
      return focusSubfield === 'language_variant' ? 'Choose Ghanaian language' : 'Fix class & subject';
    case 'curriculum_area':
      return 'Fix curriculum topic';
    case 'nacca_indicators':
      return 'Fix NaCCA indicators';
    case 'performance_indicators':
      return itemIndex ? `Edit performance indicator #${itemIndex}` : 'Edit performance indicators';
    case 'teaching_time':
      if (focusSubfield === 'lesson_count') return 'Adjust lesson count';
      if (focusSubfield === 'teaching_days') return 'Fix teaching days';
      return 'Fix lesson duration';
    case 'class_details':
      return focusSubfield === 'teacher_notes' ? 'Edit teacher guidance' : 'Fix number of learners';
    case 'source_material':
      return scope === 'indicator_upload' ? 'Review indicator source' : 'Edit indicator source';
    case 'schedule':
      return 'Fix schedule details';
    default:
      return 'Review setup';
  }
}

function normalizeSuggestedFix(rawFix, { sourceField, message, fieldContext, indicatorCode, itemIndex, payload }) {
  if (rawFix && typeof rawFix === 'object' && rawFix.kind) {
    const normalized = { ...rawFix };
    if (normalized.kind === 'replace_performance_indicator') {
      normalized.indicatorCode = normalized.indicator_code || indicatorCode || null;
      normalized.itemIndex = Number(normalized.item_index || itemIndex || 1);
      normalized.previewBefore = normalized.original_text || fieldContext?.item_text || '';
      normalized.previewAfter = normalized.replacement_text || '';
      normalized.label = normalized.label || 'Approve & apply suggested wording';
    }
    return normalized;
  }

  // Client-side fallback suggestions when backend omits suggested_fix
  if (sourceField === 'performance_indicators') {
    const quotedMatch = String(message || '').match(/Performance indicator\s+\d+\s*\("([^"]+)"\)/i);
    const originalText = fieldContext?.item_text || quotedMatch?.[1] || '';
    const replacement = suggestPerformanceIndicatorFixClient(originalText, {
      subject: payload?.subject || '',
      languageVariant: payload?.language_variant || '',
    });
    if (replacement) {
      return {
        kind: 'replace_performance_indicator',
        indicatorCode: indicatorCode || null,
        itemIndex: Number(itemIndex || 1),
        previewBefore: originalText,
        previewAfter: replacement,
        label: 'Approve & apply suggested wording',
      };
    }
  }

  if (sourceField === 'teaching_time') {
    const capMatch = String(message || '').match(/require at least (\d+) lessons/i);
    if (capMatch) {
      const minLessons = Number(capMatch[1]);
      if (minLessons >= 1 && minLessons <= 5) {
        return {
          kind: 'set_lesson_count',
          lesson_count: minLessons,
          label: `Switch to ${minLessons} lessons`,
        };
      }
    }
    const rawDuration = Number(payload?.duration_minutes);
    if (/minutes per lesson|duration/i.test(String(message || '')) && Number.isFinite(rawDuration)) {
      const clamped = Math.min(120, Math.max(30, Math.round(rawDuration) || 60));
      return {
        kind: 'set_duration',
        duration_minutes: clamped,
        label: `Set duration to ${clamped} minutes`,
      };
    }
  }

  if (sourceField === 'class_details') {
    const rawSize = Number(payload?.class_size);
    if (/class size|learners/i.test(String(message || '')) && Number.isFinite(rawSize)) {
      const clamped = Math.min(100, Math.max(5, Math.round(rawSize) || 35));
      return {
        kind: 'set_class_size',
        class_size: clamped,
        label: `Set class size to ${clamped} learners`,
      };
    }
    if (/teacher guidance|2,?000 characters/i.test(String(message || ''))) {
      return {
        kind: 'trim_teacher_notes',
        max_length: 2000,
        label: 'Trim guidance to 2,000 characters',
      };
    }
  }

  if (sourceField === 'source_material') {
    if (/poem/i.test(String(message || ''))) {
      return {
        kind: 'set_source_type_poem',
        label: 'Switch material type to Poem',
      };
    }
    if (fieldContext?.scope !== 'indicator_upload') {
      return {
        kind: 'skip_source_material',
        label: 'Skip source for now',
      };
    }
  }

  return null;
}

/**
 * Resolve an API/generation error into a structured Lesson Planner Review remediation
 * target, or `null` if the failure is transient/non-field (e.g. 429, 502, 503, offline).
 */
export function resolveLessonReviewError(error, payload = null, { isLearnerNotes = false } = {}) {
  if (!error) return null;

  const data = (error?.data && typeof error.data === 'object') ? error.data : {};
  const status = Number(error?.status || error?.response?.status || 0);
  const message = String(data.error || data.detail || error?.message || '').trim();
  if (!message) return null;

  const rawSourceField = VALID_SOURCE_FIELDS.has(data.source_field)
    ? data.source_field
    : null;

  // Never falsely highlight a setup card on transient server, rate-limit, or network failures
  // unless the backend explicitly attributed the failure to a source_field or source_material.
  const isSetupFailure = status === 400 || status === 404 || status === 422
    || Boolean(rawSourceField)
    || data.recovery_target === 'source_material';
  if (!isSetupFailure) return null;

  const sourceField = rawSourceField || inferSourceFieldFromMessage(message, data);
  if (!sourceField) return null;

  const fieldContext = (data.field_context && typeof data.field_context === 'object')
    ? data.field_context
    : {};
  const indicatorCode = fieldContext.indicator_code
    || message.match(/\b[A-Z]{1,3}\d+(?:\.\d+)+\b/i)?.[0]
    || Object.keys(payload?.approved_performance_indicators_by_code || {})[0]
    || payload?.indicator_codes?.[0]
    || payload?.indicator_code
    || null;
  const parsedIndex = Number(
    fieldContext.item_index ?? message.match(/performance indicator\s+(\d+)/i)?.[1] ?? 0,
  );
  const itemIndex = Number.isInteger(parsedIndex) && parsedIndex >= 1 ? parsedIndex : null;
  const focusSubfield = fieldContext.field
    || (sourceField === 'class_subject' && /ghanaian|dialect|variety/i.test(message) ? 'language_variant' : '')
    || (sourceField === 'class_details' && /guidance|notes/i.test(message) ? 'teacher_notes' : '')
    || (sourceField === 'teaching_time' && /teaching_days|teaching days/i.test(message) ? 'teaching_days' : '')
    || (sourceField === 'teaching_time' && /lesson_count|lesson count|require at least/i.test(message) ? 'lesson_count' : '')
    || (sourceField === 'teaching_time' && /duration|minutes/i.test(message) ? 'duration_minutes' : '')
    || '';

  const step = stepForSourceField(sourceField, { isLearnerNotes, fieldContext });
  const actionLabel = defaultActionLabel(sourceField, {
    itemIndex,
    focusSubfield,
    scope: fieldContext.scope || '',
  });

  const secondaryField = VALID_SOURCE_FIELDS.has(data.secondary_field)
    ? data.secondary_field
    : (data.error_code === 'weekly_lesson_capacity_exceeded' && sourceField === 'teaching_time'
      ? 'performance_indicators'
      : null);
  const secondaryAction = secondaryField
    ? {
        sourceField: secondaryField,
        step: stepForSourceField(secondaryField, { isLearnerNotes }),
        actionLabel: secondaryField === 'performance_indicators'
          ? 'Reduce performance indicators'
          : defaultActionLabel(secondaryField),
      }
    : null;

  const suggestedFix = normalizeSuggestedFix(data.suggested_fix, {
    sourceField,
    message,
    fieldContext,
    indicatorCode,
    itemIndex,
    payload,
  });

  return {
    sourceField,
    step,
    focusSubfield,
    scope: fieldContext.scope || '',
    indicatorCode: (sourceField === 'performance_indicators' || sourceField === 'nacca_indicators' || fieldContext.scope === 'indicator_upload')
      ? indicatorCode
      : null,
    itemIndex: sourceField === 'performance_indicators' ? itemIndex : null,
    errorCode: data.error_code || null,
    actionLabel,
    secondaryAction,
    suggestedFix,
    message,
    requestId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  };
}
