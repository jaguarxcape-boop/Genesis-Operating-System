/**
 * Pure ESM slot-patching, undo, and chat-state helpers for the Dual-Mode
 * NaCCA Study Notes Copilot (Milestone 2).
 *
 * Mirrors `Website_Portal/lessons/notes_slots.py` with zero React/DOM imports
 * so it can be unit-tested directly under Node `node --test`.
 */

export const MAX_STORED_CHAT_TURNS = 8;
export const MAX_STORED_UNDO_ENTRIES = 3;

const SECTION_SLOT_RE = /^section:(\d+)$/i;
const EXAMPLE_SLOT_RE = /^example:(\d+)$/i;

function cloneValue(value) {
  if (value === null || value === undefined || typeof value !== 'object') return value;
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

/**
 * Normalize bounded `_study_chat` metadata stored on `planData._study_chat`.
 */
export function normalizeStudyChatState(raw) {
  const state = raw && typeof raw === 'object' ? raw : {};
  const rawTurns = Array.isArray(state.turns) ? state.turns : [];
  const rawUndo = Array.isArray(state.undo_stack)
    ? state.undo_stack
    : Array.isArray(state.undoStack)
      ? state.undoStack
      : [];
  const boardSummary = state.board_summary && typeof state.board_summary === 'object'
    ? state.board_summary
    : state.boardSummary && typeof state.boardSummary === 'object'
      ? state.boardSummary
      : null;

  const notesLocked = Boolean(state.notes_locked ?? state.notesLocked ?? false);

  return {
    turns: rawTurns.filter((t) => t && typeof t === 'object').slice(-MAX_STORED_CHAT_TURNS),
    undoStack: rawUndo
      .filter((u) => u && typeof u === 'object' && u.id && u.slot_id)
      .slice(-MAX_STORED_UNDO_ENTRIES),
    boardSummary,
    notesLocked,
  };
}

/**
 * Serialize chat state into the exact snake_case shape persisted inside `planData._study_chat`.
 */
export function serializeStudyChatState({
  turns = [],
  undoStack = [],
  boardSummary = null,
  notesLocked = false,
} = {}) {
  return {
    turns: (Array.isArray(turns) ? turns : [])
      .filter((t) => t && typeof t === 'object' && !t.isStreaming)
      .slice(-MAX_STORED_CHAT_TURNS),
    undo_stack: (Array.isArray(undoStack) ? undoStack : [])
      .filter((u) => u && typeof u === 'object' && u.id && u.slot_id)
      .slice(-MAX_STORED_UNDO_ENTRIES),
    board_summary: boardSummary && typeof boardSummary === 'object' ? boardSummary : null,
    notes_locked: Boolean(notesLocked),
  };
}

/**
 * Capture the exact pre-patch slot value as a compact reversible undo record
 * right before applying a user-approved Proposed Revision.
 */
export function createUndoRecordForSlot(studyNotes, slotId, slotLabel = '', extra = {}) {
  const notes = studyNotes && typeof studyNotes === 'object' ? studyNotes : {};
  const sid = String(slotId || '').trim().toLowerCase();
  const base = {
    id: `undo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    slot_id: sid,
    slot_label: slotLabel || sid,
    created_at: Date.now(),
    ...(extra && typeof extra === 'object' ? extra : {}),
  };

  if (sid === 'overview') {
    return { ...base, slot_label: slotLabel || 'Overview', previous_value: String(notes.introduction || '') };
  }
  if (sid === 'activity') {
    return { ...base, slot_label: slotLabel || 'Try This Activity', previous_value: String(notes.activity || '') };
  }
  if (sid === 'summary') {
    return { ...base, slot_label: slotLabel || 'Summary', previous_value: String(notes.summary || '') };
  }
  if (sid === 'keywords') {
    return {
      ...base,
      slot_label: slotLabel || 'Key Terms',
      previous_value: Array.isArray(notes.key_words) ? cloneValue(notes.key_words) : [],
    };
  }
  if (sid === 'review_questions') {
    return {
      ...base,
      slot_label: slotLabel || 'Class Exercise',
      previous_value: Array.isArray(notes.review_questions) ? cloneValue(notes.review_questions) : [],
    };
  }
  if (sid === 'examples:append') {
    const existingLen = Array.isArray(notes.examples) ? notes.examples.length : 0;
    return {
      ...base,
      slot_label: slotLabel || `Example ${existingLen + 1}`,
      previous_value: { appended_index: existingLen },
    };
  }

  const secMatch = sid.match(SECTION_SLOT_RE);
  if (secMatch) {
    const idx = Number(secMatch[1]);
    const existing = Array.isArray(notes.sections) ? notes.sections[idx] : null;
    return {
      ...base,
      slot_label: slotLabel || existing?.heading || `Section ${idx + 1}`,
      previous_value: existing ? cloneValue(existing) : { heading: `Section ${idx + 1}`, points: [] },
    };
  }

  const exMatch = sid.match(EXAMPLE_SLOT_RE);
  if (exMatch) {
    const idx = Number(exMatch[1]);
    const existing = Array.isArray(notes.examples) ? notes.examples[idx] : '';
    return {
      ...base,
      slot_label: slotLabel || `Example ${idx + 1}`,
      previous_value: String(existing || ''),
    };
  }

  return { ...base, previous_value: null };
}

/**
 * Apply a single-slot patch to a `study_notes` object, leaving all untouched
 * fields byte-identical.
 */
export function applySlotPatchToNotes(studyNotes, slotId, patchedValue) {
  const notes = studyNotes && typeof studyNotes === 'object' ? studyNotes : {};
  const sid = String(slotId || '').trim().toLowerCase();
  const next = { ...notes };
  delete next.structured_blocks;

  if (sid === 'overview') {
    next.introduction = String(patchedValue || '').trim();
    return next;
  }
  if (sid === 'activity') {
    next.activity = String(patchedValue || '').trim();
    return next;
  }
  if (sid === 'summary') {
    next.summary = String(patchedValue || '').trim();
    return next;
  }
  if (sid === 'keywords') {
    next.key_words = Array.isArray(patchedValue) ? cloneValue(patchedValue) : [];
    return next;
  }
  if (sid === 'review_questions') {
    next.review_questions = Array.isArray(patchedValue)
      ? patchedValue.map((q) => String(q || '').trim()).filter(Boolean)
      : [];
    return next;
  }
  if (sid === 'examples:append') {
    const existing = Array.isArray(notes.examples) ? [...notes.examples] : [];
    existing.push(String(patchedValue || '').trim());
    next.examples = existing;
    return next;
  }

  const secMatch = sid.match(SECTION_SLOT_RE);
  if (secMatch) {
    const idx = Number(secMatch[1]);
    const existing = Array.isArray(notes.sections) ? [...notes.sections] : [];
    if (idx >= 0 && idx < existing.length && patchedValue && typeof patchedValue === 'object') {
      existing[idx] = {
        heading: String(patchedValue.heading || existing[idx]?.heading || `Section ${idx + 1}`).trim(),
        points: Array.isArray(patchedValue.points)
          ? patchedValue.points.map((p) => String(p || '').trim()).filter(Boolean)
          : [],
      };
      next.sections = existing;
    }
    return next;
  }

  const exMatch = sid.match(EXAMPLE_SLOT_RE);
  if (exMatch) {
    const idx = Number(exMatch[1]);
    const existing = Array.isArray(notes.examples) ? [...notes.examples] : [];
    if (idx >= 0 && idx < existing.length) {
      existing[idx] = String(patchedValue || '').trim();
      next.examples = existing;
    }
    return next;
  }

  return next;
}

/**
 * Deterministically reverse a compact slot-level undo entry.
 */
export function applyUndoEntryToNotes(studyNotes, undoEntry) {
  const notes = studyNotes && typeof studyNotes === 'object' ? studyNotes : {};
  if (!undoEntry || typeof undoEntry !== 'object') return { ...notes };
  const sid = String(undoEntry.slot_id || '').trim().toLowerCase();
  const prev = undoEntry.previous_value;
  const next = { ...notes };

  if (sid === 'overview') {
    next.introduction = String(prev || '');
    return next;
  }
  if (sid === 'activity') {
    next.activity = String(prev || '');
    return next;
  }
  if (sid === 'summary') {
    next.summary = String(prev || '');
    return next;
  }
  if (sid === 'keywords') {
    next.key_words = Array.isArray(prev) ? cloneValue(prev) : [];
    return next;
  }
  if (sid === 'review_questions') {
    next.review_questions = Array.isArray(prev) ? cloneValue(prev) : [];
    return next;
  }
  if (sid === 'examples:append') {
    const existing = Array.isArray(notes.examples) ? [...notes.examples] : [];
    const idx = prev && typeof prev === 'object' && Number.isInteger(prev.appended_index)
      ? prev.appended_index
      : existing.length - 1;
    if (idx >= 0 && idx < existing.length) {
      existing.splice(idx, 1);
    }
    next.examples = existing;
    return next;
  }

  const secMatch = sid.match(SECTION_SLOT_RE);
  if (secMatch) {
    const idx = Number(secMatch[1]);
    const existing = Array.isArray(notes.sections) ? [...notes.sections] : [];
    if (idx >= 0 && idx < existing.length && prev && typeof prev === 'object') {
      existing[idx] = cloneValue(prev);
      next.sections = existing;
    }
    return next;
  }

  const exMatch = sid.match(EXAMPLE_SLOT_RE);
  if (exMatch) {
    const idx = Number(exMatch[1]);
    const existing = Array.isArray(notes.examples) ? [...notes.examples] : [];
    if (idx >= 0 && idx < existing.length) {
      existing[idx] = String(prev || '');
      next.examples = existing;
    }
    return next;
  }

  return next;
}

/**
 * Append a Q&A answer cleanly into a chosen slot and return `{ studyNotes, undoEntry }`.
 */
export function insertAnswerIntoSlot(studyNotes, slotId, answerText, slotLabel = '') {
  const notes = studyNotes && typeof studyNotes === 'object' ? studyNotes : {};
  const cleanText = String(answerText || '').trim();
  const sid = String(slotId || '').trim().toLowerCase() || (Array.isArray(notes.sections) && notes.sections.length ? 'section:0' : 'overview');
  if (!cleanText) {
    return { studyNotes: { ...notes }, undoEntry: null };
  }

  const undoBase = {
    id: `undo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    slot_id: sid,
    created_at: Date.now(),
  };

  const secMatch = sid.match(SECTION_SLOT_RE);
  if (secMatch && Array.isArray(notes.sections) && notes.sections[Number(secMatch[1])]) {
    const idx = Number(secMatch[1]);
    const prevSec = cloneValue(notes.sections[idx]);
    const nextSec = {
      heading: prevSec.heading || slotLabel || `Section ${idx + 1}`,
      points: [...(Array.isArray(prevSec.points) ? prevSec.points : []), cleanText],
    };
    return {
      studyNotes: applySlotPatchToNotes(notes, sid, nextSec),
      undoEntry: {
        ...undoBase,
        slot_label: slotLabel || nextSec.heading,
        previous_value: prevSec,
      },
    };
  }

  if (sid === 'examples:append') {
    const prevLen = Array.isArray(notes.examples) ? notes.examples.length : 0;
    return {
      studyNotes: applySlotPatchToNotes(notes, 'examples:append', cleanText),
      undoEntry: {
        ...undoBase,
        slot_label: slotLabel || `Example ${prevLen + 1}`,
        previous_value: { appended_index: prevLen },
      },
    };
  }

  const fieldKey = sid === 'activity' ? 'activity' : sid === 'summary' ? 'summary' : 'introduction';
  const normalizedSid = sid === 'activity' || sid === 'summary' ? sid : 'overview';
  const prevStr = String(notes[fieldKey] || '');
  const nextStr = prevStr ? `${prevStr}\n\n${cleanText}` : cleanText;
  return {
    studyNotes: applySlotPatchToNotes(notes, normalizedSid, nextStr),
    undoEntry: {
      ...undoBase,
      slot_id: normalizedSid,
      slot_label: slotLabel || (normalizedSid === 'overview' ? 'Overview' : normalizedSid === 'activity' ? 'Try This Activity' : 'Summary'),
      previous_value: prevStr,
    },
  };
}

/**
 * Resolve a canonical `slot_id` to the DOM element ID rendered in `NotesChatMessageStream`.
 */
export function slotIdToDomId(slotId, adapted = {}) {
  const sid = String(slotId || '').trim().toLowerCase();
  if (sid === 'overview') return 'overview';
  if (sid === 'activity') return 'activity';
  if (sid === 'keywords') return 'key-words';
  if (sid === 'summary') return 'summary';
  if (sid === 'review_questions') return 'self-check';
  if (sid === 'examples:append' || EXAMPLE_SLOT_RE.test(sid)) return 'examples';

  const secMatch = sid.match(SECTION_SLOT_RE);
  if (secMatch) {
    const idx = Number(secMatch[1]);
    const sec = Array.isArray(adapted.sections) ? adapted.sections[idx] : null;
    return sec?.id || '';
  }
  return '';
}
