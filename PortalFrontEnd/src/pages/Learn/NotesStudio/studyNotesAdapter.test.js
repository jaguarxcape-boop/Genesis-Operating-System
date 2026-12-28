import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  adaptStudyNotes,
  buildBoardCopyData,
  buildLessonTimeline,
  buildWhatsAppText,
  classifySection,
  isFinalizeIntent,
  parseKeyWord,
  parseWorkedExample,
  splitReviewQuestion,
} from './studyNotesAdapter.js';

describe('splitReviewQuestion', () => {
  it('splits trailing parenthetical (Answer: ...)', () => {
    const res = splitReviewQuestion(
      'What is photosynthesis? (Answer: The process by which green plants make food using sunlight.)',
    );
    assert.equal(res.question, 'What is photosynthesis?');
    assert.equal(res.answer, 'The process by which green plants make food using sunlight.');
  });

  it('splits newline Answer: format', () => {
    const res = splitReviewQuestion('Explain evaporation.\nAnswer: Liquid water changes into vapour.');
    assert.equal(res.question, 'Explain evaporation.');
    assert.equal(res.answer, 'Liquid water changes into vapour.');
  });

  it('returns empty answer when none is present', () => {
    const res = splitReviewQuestion('List three uses of water.');
    assert.equal(res.question, 'List three uses of water.');
    assert.equal(res.answer, '');
  });
});

describe('parseKeyWord', () => {
  it('extracts L1 gloss from object meaning', () => {
    const res = parseKeyWord({ term: 'Melting', meaning: 'Solid turning to liquid (L1: Nane)' });
    assert.deepEqual(res, { term: 'Melting', meaning: 'Solid turning to liquid', l1: 'Nane' });
  });

  it('parses string key word with colon and L1 gloss', () => {
    const res = parseKeyWord('Evaporation: Liquid turning into gas (L1: Nsuo hye)');
    assert.deepEqual(res, { term: 'Evaporation', meaning: 'Liquid turning into gas', l1: 'Nsuo hye' });
  });
});

describe('classifySection', () => {
  it('detects misconception Wrong/Right pairs', () => {
    const sec = classifySection({
      heading: 'Do not mix these up',
      points: ['Wrong: Heat disappears - Right: Heat transfers between objects.'],
    });
    assert.equal(sec.kind, 'misconceptions');
    assert.deepEqual(sec.misconceptions, [
      { wrong: 'Heat disappears', right: 'Heat transfers between objects.' },
    ]);
  });

  it('detects pipe comparison tables', () => {
    const sec = classifySection({
      heading: 'Compare them',
      points: [
        'State | Shape',
        'Solid | Fixed',
        'Liquid | Takes container shape',
      ],
    });
    assert.equal(sec.kind, 'table');
    assert.deepEqual(sec.table.columns, ['State', 'Shape']);
    assert.equal(sec.table.rows.length, 2);
  });

  it('detects answers section so it never spoils questions', () => {
    const sec = classifySection({
      heading: 'Answers:',
      points: ['1. Solid has fixed shape.'],
    });
    assert.equal(sec.kind, 'answers');
  });

  it('flags inline misconception bullets in concept sections', () => {
    const sec = classifySection({
      heading: 'How plants make food',
      points: [
        'Leaves absorb sunlight through chlorophyll.',
        'Common misconception: Plants eat soil directly for food.',
      ],
    });
    assert.equal(sec.kind, 'concept');
    assert.equal(sec.points[0].isMisconception, false);
    assert.equal(sec.points[1].isMisconception, true);
  });
});

describe('parseWorkedExample', () => {
  it('extracts steps and final answer', () => {
    const res = parseWorkedExample(
      'Find the area of a 5 cm by 4 cm rectangle.\nStep 1: Write Area = length × width.\nStep 2: Multiply 5 × 4.\nAnswer: 20 cm²',
    );
    assert.equal(res.question, 'Find the area of a 5 cm by 4 cm rectangle.');
    assert.deepEqual(res.steps, ['Write Area = length × width.', 'Multiply 5 × 4.']);
    assert.equal(res.answer, '20 cm²');
  });

  it('falls back cleanly when unstructured', () => {
    const res = parseWorkedExample('Ice placed in warm sunlight turns into liquid water.');
    assert.deepEqual(res.steps, []);
    assert.equal(res.answer, '');
    assert.equal(res.raw, 'Ice placed in warm sunlight turns into liquid water.');
  });
});

describe('adaptStudyNotes', () => {
  it('merges teacher edits and pairs separate Answers section with review questions', () => {
    const adapted = adaptStudyNotes({
      curriculum_metadata: {
        subject: 'Science',
        level: 'Basic 5',
        indicator_code: 'B5.2.1.1.1',
        indicator_description: 'Know that metals are good conductors.',
      },
      study_notes: {
        topic: 'Metals',
        introduction: 'Original intro.',
        sections: [
          { heading: 'Conductivity', points: ['Metals conduct electricity.'] },
          { heading: 'Answers:', points: ['1. Copper', '2. Wood'] },
        ],
        key_words: [{ term: 'Conductor', meaning: 'Allows heat or electricity to flow.' }],
        review_questions: [
          'Name one metal conductor.',
          'Name one insulator.',
        ],
      },
      edits: {
        'study_notes.introduction': '<p>Updated teacher intro.</p>',
        'study_notes.key_words[0].meaning': 'Allows heat to pass easily.',
      },
    });

    assert.equal(adapted.introduction, '<p>Updated teacher intro.</p>');
    assert.equal(adapted.keyWords[0].meaning, 'Allows heat to pass easily.');
    // Answers section must be omitted from main sections
    assert.equal(adapted.sections.length, 1);
    assert.equal(adapted.reviewQuestions[0].answer, 'Copper');
    assert.equal(adapted.reviewQuestions[1].answer, 'Wood');
    assert.equal(adapted.hasContent, true);
    assert.ok(adapted.outline.some((o) => o.id === 'self-check'));
  });

  it('consumes structured_blocks losslessly without string heuristics', () => {
    const adapted = adaptStudyNotes({
      curriculum_metadata: { subject: 'Mathematics', level: 'Basic 6', indicator_code: 'B6.3.3.1.1' },
      study_notes: {
        topic: 'Mensuration',
        introduction: 'Learn perimeter and area.',
        sections: [
          { heading: 'Compare them', points: ['ignored when structured'] },
        ],
        structured_blocks: {
          rule: 'Area = length × width',
          table: {
            caption: 'Perimeter vs Area',
            columns: ['Measure', 'Unit'],
            rows: [['Perimeter', 'cm'], ['Area', 'cm²']],
          },
          worked_example: {
            question: 'Rectangle 6m by 3m',
            steps: ['Area = 6 × 3'],
            answer: '18 m²',
          },
          misconceptions: [{ wrong: 'Area uses cm', right: 'Area uses cm²' }],
          self_test: [{ question: 'Unit for area?', answer: 'Square units (cm², m²)' }],
        },
      },
    });

    const rule = adapted.sections.find((s) => s.kind === 'rule');
    const table = adapted.sections.find((s) => s.kind === 'table');
    const worked = adapted.sections.find((s) => s.kind === 'worked_example');
    const misc = adapted.sections.find((s) => s.kind === 'misconceptions');

    assert.equal(rule.points[0], 'Area = length × width');
    assert.equal(table.table.caption, 'Perimeter vs Area');
    assert.equal(worked.workedExample.answer, '18 m²');
    assert.equal(misc.misconceptions[0].right, 'Area uses cm²');
    assert.equal(adapted.reviewQuestions[0].answer, 'Square units (cm², m²)');
  });

  it('detects empty fallback templates accurately', () => {
    const adapted = adaptStudyNotes({
      curriculum_metadata: { subject: 'Science', level: 'Basic 4' },
      study_notes: {
        topic: '',
        introduction: '',
        sections: [],
        key_words: [],
        examples: [],
        summary: '',
        review_questions: [],
      },
    });
    assert.equal(adapted.hasContent, false);
  });
});

describe('buildLessonTimeline', () => {
  const sampleOutline = [
    { id: 'overview', label: 'Overview', kind: 'overview' },
    { id: 'sec-1', label: 'Core Idea', kind: 'concept' },
    { id: 'examples', label: 'Worked Examples', kind: 'examples' },
    { id: 'activity', label: 'Activity', kind: 'activity' },
    { id: 'summary', label: 'Summary', kind: 'summary' },
    { id: 'self-check', label: 'Test Yourself', kind: 'self_check' },
  ];

  it('allocates contiguous time stamps summing exactly to 30, 40, and 60 minutes', () => {
    for (const total of [30, 40, 60]) {
      const timeline = buildLessonTimeline(sampleOutline, total);
      assert.equal(timeline.length, sampleOutline.length);
      assert.equal(timeline[0].startMin, 0);
      assert.equal(timeline[timeline.length - 1].endMin, total);
      for (let i = 1; i < timeline.length; i += 1) {
        assert.equal(timeline[i].startMin, timeline[i - 1].endMin);
      }
      assert.match(timeline[0].timeRange, /^\d{2}–\d{2}m$/);
    }
  });
});

describe('buildBoardCopyData & buildWhatsAppText', () => {
  it('builds concise chalkboard copy data with copying time and WhatsApp markdown', () => {
    const adapted = adaptStudyNotes({
      curriculum_metadata: { subject: 'Science', level: 'Basic 5', indicator_code: 'B5.3.2.1.1' },
      study_notes: {
        topic: 'The Solar System',
        introduction: 'The Solar System contains the Sun and planets. It is our home in space. Extra background detail.',
        sections: [
          {
            heading: 'The Sun',
            points: [
              'The Sun is a star.',
              'It gives light and heat to Earth.',
              'Common misconception: The Sun is a planet.',
            ],
          },
        ],
        key_words: [{ term: 'Orbit', meaning: 'Path around the Sun.' }],
        examples: ['Earth orbits the Sun.', 'The Moon orbits Earth.', 'Extra example omitted.'],
        summary: 'The Sun sits at the center.',
      },
    });

    const board = buildBoardCopyData(adapted);
    assert.equal(board.topic, 'The Solar System');
    assert.equal(board.examples.length, 2);
    assert.ok(board.sections[0].points.every((p) => !/misconception/i.test(p)));
    assert.ok(board.wordCount > 0);
    assert.ok(board.copyMinutes >= 2);
    assert.ok(board.plainText.includes('THE SOLAR SYSTEM'));

    const wa = buildWhatsAppText(adapted);
    assert.ok(wa.includes('*THE SOLAR SYSTEM*'));
    assert.ok(wa.includes('*The Sun*'));
    assert.ok(wa.includes('• The Sun is a star.'));
    assert.ok(wa.includes('*Key Terms*'));
    assert.ok(wa.includes('*Summary*'));
  });
});

describe('isFinalizeIntent', () => {
  it('detects common finalize phrases', () => {
    for (const phrase of [
      'finalize',
      'Finalise notes',
      "I'm ready",
      "I'm okay with this.",
      'looks good!',
      'all set',
      'good to go',
    ]) {
      assert.equal(isFinalizeIntent(phrase), true, `Expected true for: ${phrase}`);
    }
  });

  it('rejects blanks and instructions that ask for edits', () => {
    for (const phrase of [
      '',
      '   ',
      "I'm okay with this, just make section 2 shorter",
      'Add 3 examples',
      'Simplify this part',
      'looks good but fix the wording',
    ]) {
      assert.equal(isFinalizeIntent(phrase), false, `Expected false for: ${phrase}`);
    }
  });
});
