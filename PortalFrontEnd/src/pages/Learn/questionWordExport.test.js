import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import { createQuestionDocument } from './questionWordExport.js';

test('exports edited questions and options followed by a separate answer key', async () => {
  const blob = await createQuestionDocument({
    indicator: { subject: 'Computing', level: 'JHS 1', code: 'B8.1' },
    questions: [
      { question_text: 'Edited question?', options: { A: 'First', B: 'Second' }, correct_answer: 'B', explanation: 'Because it is correct.' },
      { question_text: 'Another question?', options: { A: 'Yes', B: 'No' }, correct_answer: 'A', explanation: '' },
    ],
  });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /Computing/);
  assert.match(xml, /1\. Edited question\?/);
  assert.match(xml, /B\. Second/);
  assert.match(xml, /2\. Another question\?/);
  const answerKey = xml.indexOf('Answer key');
  assert.ok(answerKey > xml.indexOf('2. Another question?'));
  assert.match(xml.slice(answerKey), /1\. B/);
  assert.match(xml.slice(answerKey), /Because it is correct\./);
  assert.match(xml.slice(answerKey), /2\. A/);
  assert.match(xml, /w:pageBreakBefore/);
});
