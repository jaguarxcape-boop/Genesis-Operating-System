/**
 * Pure ESM adapter that normalizes both legacy flat `study_notes` payloads and
 * additive `structured_blocks` payloads (plus teacher `edits` overlays) into
 * clean pedagogical structures for the NotebookLM-style Study Reader.
 *
 * Zero React or DOM dependencies so it can be unit-tested directly with `node --test`.
 */

function asText(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function asStringList(value) {
  if (Array.isArray(value)) {
    return value.map(asText).filter(Boolean);
  }
  const single = asText(value);
  if (!single) return [];
  return single
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•]\s+/, '').trim())
    .filter(Boolean);
}

function stripSimpleHtml(value) {
  const raw = asText(value);
  if (!raw || !/<[a-z][\s\S]*>/i.test(raw)) return raw;
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|div|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function countWords(text) {
  const clean = stripSimpleHtml(text);
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

function slugifyId(prefix, label, index) {
  const base = String(label || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return base ? `${prefix}-${index}-${base}` : `${prefix}-${index}`;
}

/**
 * Extract trailing `(Answer: ...)`, `Answer: ...`, or multiline `Answer:`
 * from a review question string while leaving the question crisp.
 */
export function splitReviewQuestion(raw) {
  const text = asText(raw);
  if (!text) return { question: '', answer: '' };

  // Pattern 1: trailing parenthetical "(Answer: ...)" or "(Key point: ...)"
  const parenMatch = text.match(/^(.*?)\s*\(\s*(?:answer|ans|key\s*point|expected\s*(?:answer|reasoning))\s*:\s*([\s\S]+?)\s*\)\s*$/i);
  if (parenMatch && parenMatch[1].trim()) {
    return {
      question: parenMatch[1].trim(),
      answer: parenMatch[2].trim(),
    };
  }

  // Pattern 2: newline or separator followed by "Answer: ..."
  const lineMatch = text.match(/^([\s\S]+?)(?:\r?\n+|\s+[—–-]\s*|\s{2,})(?:answer|ans|key\s*point)\s*:\s*([\s\S]+)$/i);
  if (lineMatch && lineMatch[1].trim()) {
    return {
      question: lineMatch[1].trim(),
      answer: lineMatch[2].trim(),
    };
  }

  // Pattern 3: inline "Answer: ..." after sentence punctuation (? or .)
  const inlineMatch = text.match(/^([\s\S]*?[?.!])\s+(?:answer|ans|key\s*point)\s*:\s*([\s\S]+)$/i);
  if (inlineMatch && inlineMatch[1].trim()) {
    return {
      question: inlineMatch[1].trim(),
      answer: inlineMatch[2].trim(),
    };
  }

  return { question: text, answer: '' };
}

/**
 * Parse a key word entry from either `{ term, meaning, l1? }` or
 * `"Term: meaning (L1: gloss)"`.
 */
export function parseKeyWord(raw) {
  if (raw && typeof raw === 'object') {
    const term = asText(raw.term);
    let meaning = asText(raw.meaning || raw.definition);
    let l1 = asText(raw.l1);

    if (!l1 && meaning) {
      const l1Match = meaning.match(/^(.*?)\s*\(\s*L1\s*:\s*([^)]+)\)\s*$/i);
      if (l1Match) {
        meaning = l1Match[1].trim();
        l1 = l1Match[2].trim();
      }
    }

    return { term, meaning, l1 };
  }

  const text = asText(raw);
  if (!text) return { term: '', meaning: '', l1: '' };

  const colonIdx = text.indexOf(':');
  if (colonIdx > 0) {
    const term = text.slice(0, colonIdx).trim();
    let meaning = text.slice(colonIdx + 1).trim();
    let l1 = '';
    const l1Match = meaning.match(/^(.*?)\s*\(\s*L1\s*:\s*([^)]+)\)\s*$/i);
    if (l1Match) {
      meaning = l1Match[1].trim();
      l1 = l1Match[2].trim();
    }
    return { term, meaning, l1 };
  }

  return { term: text, meaning: '', l1: '' };
}

const MISCONCEPTION_POINT_RE = /^(?:common\s+misconception|misconception|watch\s+out|pitfall|wrong|common\s+mistake)\s*[:—-]\s*/i;
const WRONG_RIGHT_RE = /^wrong\s*:\s*([\s\S]+?)\s*[-–—|]\s*right\s*:\s*([\s\S]+)$/i;

function parsePipeTable(points, heading) {
  const pipeLines = points.filter((line) => line.includes(' | '));
  if (pipeLines.length < 2) return null;

  const splitRow = (line) =>
    line
      .split('|')
      .map((cell) => cell.trim())
      .filter((cell, idx, arr) => !(cell === '' && (idx === 0 || idx === arr.length - 1)));

  const columns = splitRow(pipeLines[0]);
  if (columns.length < 2) return null;

  const rows = pipeLines
    .slice(1)
    .map(splitRow)
    .filter((row) => row.length > 0 && !row.every((cell) => /^:?-{2,}:?$/.test(cell)));

  if (!rows.length) return null;

  return {
    caption: asText(heading),
    columns,
    rows,
  };
}

function parseMisconceptionItems(points) {
  const items = [];
  for (const point of points) {
    const match = point.match(WRONG_RIGHT_RE);
    if (match) {
      items.push({ wrong: match[1].trim(), right: match[2].trim() });
    } else if (point.trim()) {
      items.push({ wrong: '', right: point.trim(), raw: point.trim() });
    }
  }
  return items;
}

/**
 * Classify a section from the legacy `study_notes.sections[]` array.
 */
export function classifySection(section) {
  const heading = asText(section?.heading);
  const rawPoints = asStringList(section?.points);
  const normalizedHeading = stripSimpleHtml(heading);

  if (/^(answers|what you are looking for)\b/i.test(normalizedHeading)) {
    return {
      kind: 'answers',
      heading,
      points: rawPoints,
    };
  }

  const allWrongRight = rawPoints.length > 0 && rawPoints.every((p) => WRONG_RIGHT_RE.test(p));
  if (
    /misconception|mix these up|pitfall|common mistake/i.test(normalizedHeading) ||
    allWrongRight
  ) {
    return {
      kind: 'misconceptions',
      heading,
      misconceptions: parseMisconceptionItems(rawPoints),
      points: rawPoints,
    };
  }

  const table = parsePipeTable(rawPoints, heading);
  if (table) {
    return {
      kind: 'table',
      heading,
      table,
      points: rawPoints,
    };
  }

  if (/rule to (use|remember)|formula|key rule/i.test(normalizedHeading)) {
    return {
      kind: 'rule',
      heading,
      points: rawPoints,
    };
  }

  if (/worked example/i.test(normalizedHeading)) {
    return {
      kind: 'worked_example',
      heading,
      points: rawPoints,
    };
  }

  return {
    kind: 'concept',
    heading,
    points: rawPoints.map((text) => ({
      text,
      isMisconception: MISCONCEPTION_POINT_RE.test(stripSimpleHtml(text)),
    })),
  };
}

/**
 * Split optional `Step 1:` / `Step 2:` lines and trailing `Answer:` /
 * `Conclusion:` / `Therefore:` from a worked example string.
 */
export function parseWorkedExample(text) {
  const raw = asText(text);
  if (!raw) return { raw: '', question: '', steps: [], answer: '' };

  let working = raw;
  let answer = '';

  const answerMatch = working.match(/^([\s\S]+?)(?:\r?\n+|\s+)(?:final\s+)?(?:answer|conclusion|therefore|result)\s*[:—-]\s*([\s\S]+)$/i);
  if (answerMatch && answerMatch[1].trim()) {
    working = answerMatch[1].trim();
    answer = answerMatch[2].trim();
  }

  // Try multiline step extraction first
  const lines = working.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const stepLineIndices = [];
  lines.forEach((line, idx) => {
    if (/^step\s*\d+\s*[:.)]/i.test(line)) {
      stepLineIndices.push(idx);
    }
  });

  if (stepLineIndices.length >= 1) {
    const firstStepIdx = stepLineIndices[0];
    const question = lines.slice(0, firstStepIdx).join(' ').trim();
    const steps = lines
      .slice(firstStepIdx)
      .map((line) => line.replace(/^step\s*\d+\s*[:.)]\s*/i, '').trim())
      .filter(Boolean);
    return {
      raw,
      question,
      steps,
      answer,
    };
  }

  // Try inline "Step 1: ... Step 2: ..." extraction
  if (/\bstep\s*1\s*[:.)]/i.test(working) && /\bstep\s*2\s*[:.)]/i.test(working)) {
    const firstMatch = working.match(/\bstep\s*1\s*[:.)]/i);
    const intro = firstMatch ? working.slice(0, firstMatch.index).trim() : '';
    const remainder = firstMatch ? working.slice(firstMatch.index) : working;
    const steps = remainder
      .split(/(?=\bstep\s*\d+\s*[:.)])/i)
      .map((part) => part.replace(/^step\s*\d+\s*[:.)]\s*/i, '').trim())
      .filter(Boolean);
    return {
      raw,
      question: intro,
      steps,
      answer,
    };
  }

  return {
    raw,
    question: '',
    steps: [],
    answer,
  };
}

function getEdit(edits, path) {
  if (!edits || typeof edits !== 'object') return undefined;
  return Object.prototype.hasOwnProperty.call(edits, path) ? edits[path] : undefined;
}

function resolveText(edits, path, fallback) {
  const edited = getEdit(edits, path);
  return asText(edited !== undefined ? edited : fallback);
}

function resolveList(edits, path, fallback) {
  const edited = getEdit(edits, path);
  return asStringList(edited !== undefined ? edited : fallback);
}

function extractNumberedAnswers(points) {
  const answersByIndex = new Map();
  points.forEach((line, idx) => {
    const match = stripSimpleHtml(line).match(/^(\d+)\s*[.)]\s*([\s\S]+)$/);
    if (match) {
      answersByIndex.set(Number(match[1]) - 1, match[2].trim());
    } else if (line.trim()) {
      answersByIndex.set(idx, line.trim());
    }
  });
  return answersByIndex;
}

function extractUploadedSourceNames(planData) {
  const names = [];
  const seen = new Set();
  const push = (label) => {
    const clean = asText(label);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      names.push(clean);
    }
  };

  const single = planData?._teacher_source_material;
  if (single && typeof single === 'object' && single.mode === 'teacher_provided') {
    push(single.title || single.type || 'Attached source material');
  }

  const byCode = planData?.indicator_source_materials_by_code;
  if (byCode && typeof byCode === 'object') {
    Object.values(byCode).forEach((entry) => {
      if (Array.isArray(entry?.files)) {
        entry.files.forEach((file) => {
          push(typeof file === 'string' ? file : file?.filename || file?.name);
        });
      }
    });
  }

  return names;
}

/**
 * Normalize a `learner_notes` planData payload into a rich, reader-ready model.
 */
export function adaptStudyNotes(planData = {}) {
  const safeData = planData && typeof planData === 'object' ? planData : {};
  const metaRaw = safeData.curriculum_metadata || {};
  const notes = safeData.study_notes || {};
  const edits = safeData.edits || {};
  const structured = notes.structured_blocks && typeof notes.structured_blocks === 'object'
    ? notes.structured_blocks
    : null;

  const topic = resolveText(edits, 'study_notes.topic', notes.topic || metaRaw.sub_strand_name || '');
  const introduction = resolveText(edits, 'study_notes.introduction', notes.introduction || '');
  const activity = resolveText(edits, 'study_notes.activity', notes.activity || '');
  const summary = resolveText(edits, 'study_notes.summary', notes.summary || '');

  const meta = {
    subject: asText(metaRaw.subject),
    level: asText(metaRaw.level),
    strandCode: asText(metaRaw.strand_code),
    strandName: asText(metaRaw.strand_name),
    subStrandCode: asText(metaRaw.sub_strand_code),
    subStrandName: asText(metaRaw.sub_strand_name),
    contentStandardCode: asText(metaRaw.content_standard_code),
    contentStandardDescription: asText(metaRaw.content_standard_description),
    indicatorCode: asText(metaRaw.indicator_code),
    indicatorDescription: asText(metaRaw.indicator_description),
    week: notes.week ?? null,
    notesMode: asText(notes.notes_mode),
    contentStatus: asText(notes.content_status),
    coverageStatus: asText(notes.coverage_status),
    uploadedSources: extractUploadedSourceNames(safeData),
    aiGenerated: safeData._ai_generated !== false,
    fallbackReason: asText(safeData._fallback_reason),
  };

  // Sections (with teacher edits overlaid)
  const rawSections = Array.isArray(notes.sections) ? notes.sections : [];
  const classifiedSections = [];
  const answerPool = [];
  let hasStructuredRule = false;
  let hasStructuredTable = false;
  let hasStructuredWorked = false;
  let hasStructuredMisconceptions = false;

  // Prefer lossless `structured_blocks` when supplied by the backend
  const structuredRule = asText(structured?.rule);
  const structuredTable = structured?.table && Array.isArray(structured.table.columns) && Array.isArray(structured.table.rows) && structured.table.columns.length > 0 && structured.table.rows.length > 0
    ? {
        caption: asText(structured.table.caption) || 'Comparison Table',
        columns: structured.table.columns.map(asText).filter(Boolean),
        rows: structured.table.rows.map((row) => (Array.isArray(row) ? row.map(asText) : [])).filter((row) => row.length > 0),
      }
    : null;
  const structuredWorked = structured?.worked_example && asText(structured.worked_example.question)
    ? {
        question: asText(structured.worked_example.question),
        steps: asStringList(structured.worked_example.steps),
        answer: asText(structured.worked_example.answer),
      }
    : null;
  const structuredMisconceptions = Array.isArray(structured?.misconceptions)
    ? structured.misconceptions
        .map((m) => ({ wrong: asText(m?.wrong), right: asText(m?.right) }))
        .filter((m) => m.wrong || m.right)
    : [];

  rawSections.forEach((rawSection, idx) => {
    const heading = resolveText(edits, `study_notes.sections[${idx}].heading`, rawSection?.heading || '');
    const points = resolveList(edits, `study_notes.sections[${idx}].points`, rawSection?.points || []);
    if (!heading && !points.length) return;

    const classified = classifySection({ heading, points });

    if (classified.kind === 'answers') {
      answerPool.push(...classified.points);
      return;
    }

    if (classified.kind === 'rule' && structuredRule) {
      hasStructuredRule = true;
      classifiedSections.push({
        id: slugifyId('section', heading || 'key-rule', idx),
        kind: 'rule',
        heading: heading || 'The rule to use',
        points: [structuredRule],
        rawPoints: [structuredRule],
      });
      return;
    }

    if (classified.kind === 'table' && structuredTable) {
      hasStructuredTable = true;
      classifiedSections.push({
        id: slugifyId('section', heading || structuredTable.caption, idx),
        kind: 'table',
        heading: heading || structuredTable.caption,
        table: structuredTable,
        rawPoints: points,
      });
      return;
    }

    if (classified.kind === 'worked_example' && structuredWorked) {
      hasStructuredWorked = true;
      classifiedSections.push({
        id: slugifyId('section', heading || 'worked-example', idx),
        kind: 'worked_example',
        heading: heading || 'Worked example',
        workedExample: {
          raw: [structuredWorked.question, ...structuredWorked.steps, structuredWorked.answer].filter(Boolean).join('\n'),
          ...structuredWorked,
        },
        rawPoints: points,
      });
      return;
    }

    if (classified.kind === 'misconceptions' && structuredMisconceptions.length > 0) {
      hasStructuredMisconceptions = true;
      classifiedSections.push({
        id: slugifyId('section', heading || 'misconceptions', idx),
        kind: 'misconceptions',
        heading: heading || 'Do not mix these up',
        misconceptions: structuredMisconceptions,
        rawPoints: points,
      });
      return;
    }

    if (classified.kind === 'worked_example') {
      const parsed = parseWorkedExample(points.join('\n'));
      if (!parsed.question && points.length > 1) {
        parsed.question = points[0];
        if (!parsed.steps.length) {
          const last = points[points.length - 1];
          const lastAns = last.match(/^(?:final\s+)?answer\s*:\s*([\s\S]+)$/i);
          if (lastAns) {
            parsed.steps = points.slice(1, -1);
            parsed.answer = lastAns[1].trim();
          } else {
            parsed.steps = points.slice(1);
          }
        }
      }
      classifiedSections.push({
        id: slugifyId('section', heading || 'worked-example', idx),
        kind: 'worked_example',
        heading: heading || 'Worked example',
        workedExample: parsed,
        rawPoints: points,
      });
      return;
    }

    classifiedSections.push({
      id: slugifyId('section', heading || `section-${idx + 1}`, idx),
      ...classified,
      heading: heading || `Section ${idx + 1}`,
      rawPoints: points,
    });
  });

  // Append any structured blocks that weren't already matched in legacy sections
  if (structuredRule && !hasStructuredRule) {
    classifiedSections.push({
      id: slugifyId('section', 'key-rule', classifiedSections.length),
      kind: 'rule',
      heading: 'The rule to use',
      points: [structuredRule],
      rawPoints: [structuredRule],
    });
  }
  if (structuredTable && !hasStructuredTable) {
    classifiedSections.push({
      id: slugifyId('section', structuredTable.caption, classifiedSections.length),
      kind: 'table',
      heading: structuredTable.caption,
      table: structuredTable,
      rawPoints: [],
    });
  }
  if (structuredWorked && !hasStructuredWorked) {
    classifiedSections.push({
      id: slugifyId('section', 'worked-example', classifiedSections.length),
      kind: 'worked_example',
      heading: 'Worked example',
      workedExample: {
        raw: [structuredWorked.question, ...structuredWorked.steps, structuredWorked.answer].filter(Boolean).join('\n'),
        ...structuredWorked,
      },
      rawPoints: [],
    });
  }
  if (structuredMisconceptions.length > 0 && !hasStructuredMisconceptions) {
    classifiedSections.push({
      id: slugifyId('section', 'misconceptions', classifiedSections.length),
      kind: 'misconceptions',
      heading: 'Do not mix these up',
      misconceptions: structuredMisconceptions,
      rawPoints: [],
    });
  }

  // Key words (with teacher edits overlaid)
  const rawKeyWords = Array.isArray(notes.key_words) ? notes.key_words : [];
  const keyWords = rawKeyWords
    .map((word, idx) => {
      const base = parseKeyWord(word);
      const term = resolveText(edits, `study_notes.key_words[${idx}].term`, base.term);
      const meaningRaw = resolveText(edits, `study_notes.key_words[${idx}].meaning`, base.meaning);
      const parsed = parseKeyWord({ term, meaning: meaningRaw, l1: base.l1 });
      return parsed;
    })
    .filter((word) => word.term);

  // Examples
  const rawExamples = resolveList(edits, 'study_notes.examples', notes.examples || []);
  const examples = rawExamples.map((item) => parseWorkedExample(item));

  // Review questions (prefer structured self_test unless teacher edited review_questions)
  const hasEditedReviewQuestions = getEdit(edits, 'study_notes.review_questions') !== undefined;
  const structuredSelfTest = !hasEditedReviewQuestions && Array.isArray(structured?.self_test)
    ? structured.self_test
        .map((item) => ({
          question: asText(item?.question),
          answer: asText(item?.answer),
        }))
        .filter((item) => item.question)
    : [];

  let reviewQuestions;
  if (structuredSelfTest.length > 0) {
    reviewQuestions = structuredSelfTest.map((item, idx) => ({
      id: `q-${idx + 1}`,
      index: idx,
      question: item.question,
      answer: item.answer,
    }));
  } else {
    const rawQuestions = resolveList(edits, 'study_notes.review_questions', notes.review_questions || []);
    const answersByIndex = extractNumberedAnswers(answerPool);
    reviewQuestions = rawQuestions.map((rawQ, idx) => {
      const split = splitReviewQuestion(rawQ);
      return {
        id: `q-${idx + 1}`,
        index: idx,
        question: split.question,
        answer: split.answer || answersByIndex.get(idx) || '',
      };
    });
  }

  // Word count & reading time
  let wordCount = countWords(introduction) + countWords(activity) + countWords(summary);
  classifiedSections.forEach((sec) => {
    wordCount += countWords(sec.heading);
    if (sec.rawPoints) {
      sec.rawPoints.forEach((p) => { wordCount += countWords(p); });
    }
    if (sec.table) {
      sec.table.columns.forEach((c) => { wordCount += countWords(c); });
      sec.table.rows.forEach((r) => r.forEach((c) => { wordCount += countWords(c); }));
    }
    if (sec.workedExample) {
      wordCount += countWords(sec.workedExample.question);
      sec.workedExample.steps.forEach((s) => { wordCount += countWords(s); });
      wordCount += countWords(sec.workedExample.answer);
    }
    if (sec.misconceptions) {
      sec.misconceptions.forEach((m) => {
        wordCount += countWords(m.wrong) + countWords(m.right);
      });
    }
  });
  keyWords.forEach((kw) => { wordCount += countWords(kw.term) + countWords(kw.meaning); });
  examples.forEach((ex) => { wordCount += countWords(ex.raw); });
  reviewQuestions.forEach((rq) => { wordCount += countWords(rq.question) + countWords(rq.answer); });

  const readingMinutes = Math.max(1, Math.round(wordCount / 180));

  // Outline for Scroll-Spy Left Rail
  const outline = [];
  if (introduction) {
    outline.push({ id: 'overview', label: 'Overview', kind: 'overview' });
  }
  classifiedSections.forEach((sec) => {
    outline.push({
      id: sec.id,
      label: stripSimpleHtml(sec.heading),
      kind: sec.kind,
    });
  });
  const hasWorkedExampleSection = classifiedSections.some((sec) => sec.kind === 'worked_example');
  if (examples.length > 0) {
    outline.push({
      id: 'examples',
      label: hasWorkedExampleSection ? 'Practice Examples' : 'Worked Examples',
      kind: 'examples',
      count: examples.length,
    });
  }
  if (activity) {
    outline.push({ id: 'activity', label: 'Try This Activity', kind: 'activity' });
  }
  if (keyWords.length > 0) {
    outline.push({ id: 'key-words', label: 'Key Terms', kind: 'key_words', count: keyWords.length });
  }
  if (summary) {
    outline.push({ id: 'summary', label: 'Summary', kind: 'summary' });
  }
  if (reviewQuestions.length > 0) {
    outline.push({ id: 'self-check', label: 'Test Yourself', kind: 'self_check', count: reviewQuestions.length });
  }

  const hasContent = Boolean(
    introduction ||
    classifiedSections.length > 0 ||
    examples.length > 0 ||
    activity ||
    summary ||
    reviewQuestions.length > 0 ||
    keyWords.length > 0,
  );

  // Plain text builder for Copy button & Read Aloud
  const buildPlainText = () => {
    const parts = [];
    if (topic) parts.push(stripSimpleHtml(topic).toUpperCase());
    const metaLine = [meta.level, meta.subject, meta.indicatorCode].filter(Boolean).join(' · ');
    if (metaLine) parts.push(metaLine);
    if (meta.indicatorDescription) parts.push(`Indicator: ${meta.indicatorDescription}`);
    if (introduction) parts.push(`\nINTRODUCTION\n${stripSimpleHtml(introduction)}`);
    classifiedSections.forEach((sec) => {
      parts.push(`\n${stripSimpleHtml(sec.heading).toUpperCase()}`);
      if (sec.kind === 'misconceptions' && sec.misconceptions) {
        sec.misconceptions.forEach((m) => {
          parts.push(m.wrong ? `- Wrong: ${m.wrong} | Right: ${m.right}` : `- ${m.right}`);
        });
      } else if (sec.kind === 'table' && sec.table) {
        parts.push(sec.table.columns.join(' | '));
        sec.table.rows.forEach((r) => parts.push(r.join(' | ')));
      } else if (sec.kind === 'worked_example' && sec.workedExample) {
        if (sec.workedExample.question) parts.push(sec.workedExample.question);
        sec.workedExample.steps.forEach((s, i) => parts.push(`Step ${i + 1}: ${s}`));
        if (sec.workedExample.answer) parts.push(`Answer: ${sec.workedExample.answer}`);
      } else {
        (sec.rawPoints || []).forEach((p) => parts.push(`- ${stripSimpleHtml(p)}`));
      }
    });
    if (examples.length) {
      parts.push('\nEXAMPLES');
      examples.forEach((ex, i) => parts.push(`${i + 1}. ${stripSimpleHtml(ex.raw)}`));
    }
    if (activity) parts.push(`\nACTIVITY\n${stripSimpleHtml(activity)}`);
    if (keyWords.length) {
      parts.push('\nKEY TERMS');
      keyWords.forEach((kw) => {
        const gloss = kw.l1 ? ` (${kw.l1})` : '';
        parts.push(`- ${kw.term}${gloss}: ${kw.meaning}`);
      });
    }
    if (summary) parts.push(`\nSUMMARY\n${stripSimpleHtml(summary)}`);
    if (reviewQuestions.length) {
      parts.push('\nREVIEW QUESTIONS');
      reviewQuestions.forEach((rq, i) => {
        parts.push(`${i + 1}. ${rq.question}${rq.answer ? `\n   Answer: ${rq.answer}` : ''}`);
      });
    }
    return parts.join('\n').trim();
  };

  return {
    meta,
    topic,
    introduction,
    sections: classifiedSections,
    keyWords,
    examples,
    activity,
    summary,
    reviewQuestions,
    outline,
    wordCount,
    readingMinutes,
    hasContent,
    buildPlainText,
  };
}

const TIMELINE_WEIGHTS = {
  overview: 1.2,
  concept: 2.6,
  rule: 1.6,
  table: 2.0,
  misconceptions: 1.4,
  worked_example: 2.2,
  examples: 2.2,
  activity: 1.8,
  key_words: 1.0,
  summary: 0.8,
  self_check: 1.6,
};

function formatMinuteStamp(min) {
  return String(Math.max(0, Math.round(min))).padStart(2, '0');
}

/**
 * Allocate classroom time stamps (e.g. `00–05m`, `05–14m`) across outline items
 * so a teacher can see lesson pacing at a glance.
 */
export function buildLessonTimeline(outline = [], totalMinutes = 40) {
  if (!Array.isArray(outline) || outline.length === 0) return [];
  const safeTotal = Math.max(outline.length, Math.round(Number(totalMinutes) || 40));
  const weights = outline.map((item) => TIMELINE_WEIGHTS[item?.kind] || 1.5);
  const weightSum = weights.reduce((acc, w) => acc + w, 0) || 1;

  let durations;
  if (outline.length >= safeTotal) {
    durations = outline.map(() => 1);
  } else {
    durations = weights.map((w) => Math.max(1, Math.round((w / weightSum) * safeTotal)));
    let diff = safeTotal - durations.reduce((acc, d) => acc + d, 0);
    // Adjust largest items first so small sections never drop below 1 minute.
    let guard = 0;
    while (diff !== 0 && guard < 200) {
      guard += 1;
      if (diff > 0) {
        let bestIdx = 0;
        let bestRatio = -Infinity;
        for (let i = 0; i < durations.length; i += 1) {
          const target = (weights[i] / weightSum) * safeTotal;
          const gap = target - durations[i];
          if (gap > bestRatio) {
            bestRatio = gap;
            bestIdx = i;
          }
        }
        durations[bestIdx] += 1;
        diff -= 1;
      } else {
        let bestIdx = -1;
        let bestDur = 1;
        for (let i = 0; i < durations.length; i += 1) {
          if (durations[i] > bestDur) {
            bestDur = durations[i];
            bestIdx = i;
          }
        }
        if (bestIdx === -1) break;
        durations[bestIdx] -= 1;
        diff += 1;
      }
    }
  }

  let cursor = 0;
  return outline.map((item, idx) => {
    const durationMin = durations[idx];
    const startMin = cursor;
    const endMin = cursor + durationMin;
    cursor = endMin;
    return {
      ...item,
      startMin,
      endMin,
      durationMin,
      timeRange: `${formatMinuteStamp(startMin)}–${formatMinuteStamp(endMin)}m`,
    };
  });
}

function takeFirstSentences(text, count = 2) {
  const clean = stripSimpleHtml(text);
  if (!clean) return '';
  const sentences = clean.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [clean];
  return sentences.slice(0, count).join('').trim();
}

/**
 * Produce a stripped-down Chalkboard / Pupil Exercise-Book copy view with
 * word count and estimated pupil copying time (~14 words/min).
 */
export function buildBoardCopyData(adapted) {
  if (!adapted) {
    return {
      topic: '',
      metaLine: '',
      intro: '',
      sections: [],
      keyWords: [],
      examples: [],
      wordCount: 0,
      copyMinutes: 2,
      plainText: '',
    };
  }
  const meta = adapted.meta || {};
  const topic = stripSimpleHtml(adapted.topic || meta.subStrandName || 'Study Notes');
  const metaLine = [meta.level, meta.subject, meta.indicatorCode].filter(Boolean).join(' · ');
  const intro = takeFirstSentences(adapted.introduction, 2);

  const sections = (adapted.sections || [])
    .filter((sec) => sec.kind === 'concept' || sec.kind === 'rule' || sec.kind === 'table')
    .map((sec) => {
      if (sec.kind === 'table' && sec.table) {
        return {
          id: sec.id,
          heading: stripSimpleHtml(sec.heading),
          kind: 'table',
          table: sec.table,
          points: [],
        };
      }
      const rawPoints = Array.isArray(sec.rawPoints)
        ? sec.rawPoints
        : (sec.points || []).map((p) => (typeof p === 'string' ? p : p?.text || ''));
      const concisePoints = rawPoints
        .filter((p) => !MISCONCEPTION_POINT_RE.test(stripSimpleHtml(p)))
        .map((p) => stripSimpleHtml(p))
        .filter(Boolean)
        .slice(0, 5);
      return {
        id: sec.id,
        heading: stripSimpleHtml(sec.heading),
        kind: sec.kind,
        points: concisePoints,
      };
    })
    .filter((sec) => sec.points.length > 0 || sec.table);

  const keyWords = (adapted.keyWords || []).slice(0, 8);
  const examples = (adapted.examples || []).slice(0, 2);

  const parts = [];
  if (topic) parts.push(topic.toUpperCase());
  if (metaLine) parts.push(metaLine);
  if (intro) parts.push(`\n${intro}`);
  sections.forEach((sec, idx) => {
    parts.push(`\n${idx + 1}. ${sec.heading}`);
    if (sec.kind === 'table' && sec.table) {
      parts.push(sec.table.columns.join(' | '));
      sec.table.rows.forEach((r) => parts.push(r.join(' | ')));
    } else {
      sec.points.forEach((p) => parts.push(`- ${p}`));
    }
  });
  if (examples.length) {
    parts.push('\nEXAMPLES');
    examples.forEach((ex, i) => parts.push(`${i + 1}. ${stripSimpleHtml(ex.raw)}`));
  }
  if (keyWords.length) {
    parts.push('\nKEY WORDS');
    keyWords.forEach((kw) => parts.push(`- ${kw.term}: ${kw.meaning}`));
  }

  const plainText = parts.join('\n').trim();
  const wordCount = countWords(plainText);
  const copyMinutes = Math.max(2, Math.round(wordCount / 14));

  return {
    topic,
    metaLine,
    intro,
    sections,
    keyWords,
    examples,
    wordCount,
    copyMinutes,
    plainText,
  };
}

/**
 * Format study notes cleanly using WhatsApp bold/bullet syntax.
 */
export function buildWhatsAppText(adapted) {
  if (!adapted) return '';
  const meta = adapted.meta || {};
  const topic = stripSimpleHtml(adapted.topic || meta.subStrandName || 'Study Notes');
  const metaLine = [meta.level, meta.subject, meta.indicatorCode].filter(Boolean).join(' · ');
  const parts = [];
  if (topic) parts.push(`*${topic.toUpperCase()}*`);
  if (metaLine) parts.push(metaLine);

  const intro = takeFirstSentences(adapted.introduction, 2);
  if (intro) parts.push(`\n${intro}`);

  (adapted.sections || []).forEach((sec) => {
    const heading = stripSimpleHtml(sec.heading);
    if (!heading) return;
    if (sec.kind === 'table' && sec.table) {
      parts.push(`\n*${heading}*`);
      sec.table.rows.forEach((row) => parts.push(`• ${row.join(' — ')}`));
    } else if (sec.kind === 'misconceptions' && sec.misconceptions) {
      parts.push(`\n*${heading}*`);
      sec.misconceptions.forEach((m) => {
        parts.push(m.wrong ? `• Avoid: ${m.wrong}\n  Right: ${m.right}` : `• ${m.right}`);
      });
    } else if (sec.kind === 'worked_example' && sec.workedExample) {
      parts.push(`\n*${heading}*`);
      if (sec.workedExample.question) parts.push(sec.workedExample.question);
      sec.workedExample.steps.forEach((s, idx) => parts.push(`${idx + 1}. ${s}`));
      if (sec.workedExample.answer) parts.push(`Answer: *${sec.workedExample.answer}*`);
    } else {
      const pts = (sec.rawPoints || []).map(stripSimpleHtml).filter(Boolean);
      if (pts.length) {
        parts.push(`\n*${heading}*`);
        pts.forEach((p) => parts.push(`• ${p}`));
      }
    }
  });

  if (adapted.keyWords?.length) {
    parts.push('\n*Key Terms*');
    adapted.keyWords.slice(0, 8).forEach((kw) => {
      parts.push(`• *${kw.term}*: ${kw.meaning}`);
    });
  }

  if (adapted.summary) {
    parts.push(`\n*Summary*\n${stripSimpleHtml(adapted.summary)}`);
  }

  return parts.join('\n').trim();
}

const REFINE_CUE_RE = /\b(make|add|shorten|simplify|simpler|change|remove|rewrite|expand|fix|translate|update|more|less|except|but)\b/i;
const FINALIZE_PHRASES = new Set([
  'finalize',
  'finalise',
  'finalize notes',
  'finalise notes',
  'finalize this',
  'finalise this',
  'finalize these',
  'finalize these notes',
  'im ready',
  "i'm ready",
  'i am ready',
  'ready',
  'im okay',
  "i'm okay",
  'i am okay',
  'im ok',
  "i'm ok",
  'i am ok',
  'okay with this',
  'ok with this',
  'okay with these',
  'ok with these',
  'im okay with this',
  "i'm okay with this",
  'i am okay with this',
  'im ok with this',
  "i'm ok with this",
  'i am ok with this',
  'im good',
  "i'm good",
  'good to go',
  'looks good',
  'this looks good',
  'im happy with this',
  "i'm happy with this",
  'im happy with these',
  "i'm happy with these",
  'done',
  'all set',
  'perfect',
  'this is fine',
  "it's fine",
  'its fine',
]);

/**
 * Detect whether a teacher's chat message means "finalize these notes" rather
 * than requesting an edit/refinement.
 */
export function isFinalizeIntent(rawText) {
  const cleaned = asText(rawText)
    .toLowerCase()
    .replace(/[.!?,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length > 60) return false;
  if (REFINE_CUE_RE.test(cleaned)) return false;
  return FINALIZE_PHRASES.has(cleaned);
}
