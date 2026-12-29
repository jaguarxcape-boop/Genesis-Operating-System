import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applySlotPatchToNotes,
  applyUndoEntryToNotes,
  createUndoRecordForSlot,
  insertAnswerIntoSlot,
  normalizeStudyChatState,
  serializeStudyChatState,
  slotIdToDomId,
} from './notesSlots.js';

function makeNotes() {
  return {
    topic: 'Living and Non-Living Things',
    introduction: 'Living things grow and respire.',
    sections: [
      { heading: 'Growth', points: ['Increase in size.', 'Irreversible change.'] },
      { heading: 'Sensitivity', points: ['Responding to stimuli.'] },
    ],
    examples: ['Seedling example\nStep 1: Sunlight.\nAnswer: Grows green.'],
    activity: 'Observe a bean seed.',
    key_words: [{ term: 'Growth', meaning: 'Increase in size.' }],
    summary: 'Life processes define living organisms.',
    review_questions: [],
  };
}

test('applySlotPatchToNotes mutates only targeted slot and undo restores byte-identically', () => {
  const original = makeNotes();
  const snapshot = JSON.parse(JSON.stringify(original));

  const patched = applySlotPatchToNotes(original, 'section:1', {
    heading: 'Sensitivity in Ghanaian Plants',
    points: ['Mimosa folds when touched.'],
  });

  // Untouched slots stay byte-identical
  assert.equal(patched.introduction, snapshot.introduction);
  assert.deepEqual(patched.sections[0], snapshot.sections[0]);
  assert.deepEqual(patched.examples, snapshot.examples);
  assert.equal(patched.activity, snapshot.activity);
  assert.deepEqual(patched.key_words, snapshot.key_words);
  assert.equal(patched.summary, snapshot.summary);
  assert.equal(patched.sections[1].heading, 'Sensitivity in Ghanaian Plants');

  const reverted = applyUndoEntryToNotes(patched, {
    id: 'undo-1',
    slot_id: 'section:1',
    previous_value: snapshot.sections[1],
  });
  assert.deepEqual(reverted, snapshot);
});

test('examples:append and undo entry cleanly append and revert', () => {
  const original = makeNotes();
  const appended = applySlotPatchToNotes(original, 'examples:append', 'Kumasi market example');
  assert.equal(appended.examples.length, 2);
  assert.equal(appended.examples[1], 'Kumasi market example');

  const reverted = applyUndoEntryToNotes(appended, {
    id: 'undo-ex',
    slot_id: 'examples:append',
    previous_value: { appended_index: 1 },
  });
  assert.deepEqual(reverted.examples, original.examples);
});

test('insertAnswerIntoSlot appends bullet into section and generates reversible undo entry', () => {
  const original = makeNotes();
  const { studyNotes, undoEntry } = insertAnswerIntoSlot(
    original,
    'section:0',
    'Egestion removes undigested food while excretion removes metabolic waste.',
  );
  assert.equal(studyNotes.sections[0].points.length, 3);
  assert.equal(studyNotes.sections[1].points.length, 1);

  const reverted = applyUndoEntryToNotes(studyNotes, undoEntry);
  assert.deepEqual(reverted, original);
});

test('normalizeStudyChatState and serializeStudyChatState enforce 8-turn and 3-undo caps', () => {
  const turns = Array.from({ length: 12 }, (_, i) => ({ id: `t${i}`, role: 'user', text: `msg ${i}` }));
  const undoStack = Array.from({ length: 6 }, (_, i) => ({ id: `u${i}`, slot_id: 'overview', previous_value: `v${i}` }));

  const norm = normalizeStudyChatState({ turns, undo_stack: undoStack, board_summary: { wordCount: 210 } });
  assert.equal(norm.turns.length, 8);
  assert.equal(norm.turns[0].id, 't4');
  assert.equal(norm.undoStack.length, 3);
  assert.equal(norm.undoStack[0].id, 'u3');
  assert.equal(norm.boardSummary.wordCount, 210);

  const ser = serializeStudyChatState({
    turns: [...norm.turns, { id: 'live', role: 'assistant', text: '...', isStreaming: true }],
    undoStack: norm.undoStack,
    boardSummary: norm.boardSummary,
  });
  assert.equal(ser.turns.length, 8);
  assert.equal(ser.turns.some((t) => t.id === 'live'), false);
  assert.equal(ser.undo_stack.length, 3);
});

test('slotIdToDomId resolves section and singleton DOM ids accurately', () => {
  const adapted = {
    sections: [{ id: 'section-0-growth' }, { id: 'section-1-sensitivity' }],
  };
  assert.equal(slotIdToDomId('overview', adapted), 'overview');
  assert.equal(slotIdToDomId('section:1', adapted), 'section-1-sensitivity');
  assert.equal(slotIdToDomId('example:0', adapted), 'examples');
  assert.equal(slotIdToDomId('keywords', adapted), 'key-words');
  assert.equal(slotIdToDomId('summary', adapted), 'summary');
});

test('createUndoRecordForSlot and notesLocked round-trip cleanly', () => {
  const original = makeNotes();
  const undoRec = createUndoRecordForSlot(original, 'example:0', 'Example 1', { undo_chat_token: 'tok-prev' });
  const patched = applySlotPatchToNotes(original, 'example:0', 'Kejetia market example');
  assert.notEqual(patched.examples[0], original.examples[0]);

  const reverted = applyUndoEntryToNotes(patched, undoRec);
  assert.deepEqual(reverted, original);
  assert.equal(undoRec.undo_chat_token, 'tok-prev');

  const ser = serializeStudyChatState({ notesLocked: true });
  const norm = normalizeStudyChatState(ser);
  assert.equal(norm.notesLocked, true);
});
