/**
 * Pure ESM character-budget streaming slicer for ChatGPT-style study notes.
 * Zero React or DOM dependencies so it can be unit-tested directly with `node --test`.
 */

const MATH_TOKEN_RE = /\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$(?!\s)(?:\\.|[^$\\])+(?<!\s)\$/g;

/**
 * Find all inline/display math token spans `[start, end)` in `text`.
 */
function findMathSpans(text) {
  const spans = [];
  if (!text) return spans;
  MATH_TOKEN_RE.lastIndex = 0;
  let match = MATH_TOKEN_RE.exec(text);
  while (match !== null) {
    spans.push([match.index, match.index + match[0].length]);
    match = MATH_TOKEN_RE.exec(text);
  }
  return spans;
}

/**
 * Clamp `targetCount` to `[0, text.length]` while avoiding cutting strictly
 * inside a LaTeX math token (`$$...$$`, `$...$`, `\(...\)`, `\[...\]`).
 * If inside a token, snap to the start if < 50% through, or to the end once >= 50%.
 */
export function safeStreamCut(text, targetCount) {
  const str = typeof text === 'string' ? text : String(text ?? '');
  if (!str.length) return 0;
  const clamped = Math.max(0, Math.min(str.length, Math.floor(targetCount)));
  if (clamped === 0 || clamped === str.length) return clamped;

  const spans = findMathSpans(str);
  for (const [start, end] of spans) {
    if (clamped > start && clamped < end) {
      const midpoint = start + (end - start) / 2;
      return clamped < midpoint ? start : end;
    }
  }
  return clamped;
}

/**
 * Inspect `prefix` for unbalanced math delimiters (`$`, `$$`, `\(`, `\[`)
 * and inline markdown formatting delimiters (`**`, `` ` ``).
 * Returns the character index of the earliest unclosed opener, or `-1` if balanced.
 */
function findUnbalancedOpenerIndex(prefix) {
  if (!prefix) return -1;

  const stack = [];
  for (let i = 0; i < prefix.length; i += 1) {
    const ch = prefix[i];
    if (ch === '\\' && i + 1 < prefix.length) {
      const next = prefix[i + 1];
      if (next === '(') {
        stack.push({ type: 'paren', index: i });
      } else if (next === ')') {
        const idx = stack.findLastIndex((entry) => entry.type === 'paren');
        if (idx >= 0) stack.splice(idx, 1);
      } else if (next === '[') {
        stack.push({ type: 'bracket', index: i });
      } else if (next === ']') {
        const idx = stack.findLastIndex((entry) => entry.type === 'bracket');
        if (idx >= 0) stack.splice(idx, 1);
      }
      i += 1;
      continue;
    }
    if (ch === '$') {
      const type = prefix[i + 1] === '$' ? 'ddollar' : 'dollar';
      const idx = stack.findLastIndex((entry) => entry.type === type);
      if (idx >= 0) stack.splice(idx, 1);
      else stack.push({ type, index: i });
      if (type === 'ddollar') i += 1;
      continue;
    }
    if (ch === '`') {
      const idx = stack.findLastIndex((entry) => entry.type === 'code');
      if (idx >= 0) stack.splice(idx, 1);
      else stack.push({ type: 'code', index: i });
      continue;
    }
    if (ch === '*' && prefix[i + 1] === '*') {
      const idx = stack.findLastIndex((entry) => entry.type === 'bold');
      if (idx >= 0) stack.splice(idx, 1);
      else stack.push({ type: 'bold', index: i });
      i += 1;
    }
  }

  return stack.length ? stack[0].index : -1;
}

const TAIL_UNSAFE_RE = /(\$|\\\(|\\\)|\\\[|\\\]|\*\*|`)/;

/**
 * Split `text` into `{ settled, tail, splitAt }` where:
 * - `settled` is safe to render through Markdown/KaTeX without unbalanced delimiters.
 * - `tail` (at most `tailLen` chars) contains no raw math or bold/code delimiters
 *   so it can be animated character-by-character with motion blur.
 *
 * When a math or markdown delimiter sits right at the frontier tip, returns
 * `tail = ''` briefly so the full token renders cleanly in `settled`.
 */
export function findSafeTailSplit(text, tailLen = 16) {
  const str = typeof text === 'string' ? text : String(text ?? '');
  if (!str.length) {
    return { settled: '', tail: '', splitAt: 0 };
  }

  const safeTailLen = Math.max(0, Math.floor(tailLen));
  let splitAt = Math.max(0, str.length - safeTailLen);

  // If the proposed tail contains math/bold/code syntax, advance splitAt past the last unsafe token
  // so settled renders complete formatted spans and tail stays plain text.
  const initialTail = str.slice(splitAt);
  if (TAIL_UNSAFE_RE.test(initialTail)) {
    const tokenRe = /(\$\$|\$|\\\(|\\\)|\\\[|\\\]|\*\*|`)/g;
    let lastEnd = -1;
    let match = tokenRe.exec(initialTail);
    while (match !== null) {
      lastEnd = match.index + match[0].length;
      match = tokenRe.exec(initialTail);
    }
    if (lastEnd >= 0) {
      splitAt += lastEnd;
    }
  }

  // Ensure `settled` never ends inside an unclosed delimiter.
  const openerIndex = findUnbalancedOpenerIndex(str.slice(0, splitAt));
  if (openerIndex >= 0) {
    if (findUnbalancedOpenerIndex(str) < 0) {
      // Closing delimiter exists later in `str` — hold tail empty briefly until settled completes it.
      splitAt = str.length;
    } else if (str.length - openerIndex <= Math.max(safeTailLen * 4, 80)) {
      // Closing delimiter has not arrived yet — keep `settled` balanced before the opener.
      splitAt = openerIndex;
    } else {
      splitAt = str.length;
    }
  }

  // Also avoid leaving a trailing lone backslash or partial escape at the boundary
  if (splitAt > 0 && splitAt < str.length && str[splitAt - 1] === '\\') {
    splitAt -= 1;
  }

  return {
    settled: str.slice(0, splitAt),
    tail: str.slice(splitAt),
    splitAt,
  };
}

function asLen(value) {
  return typeof value === 'string' ? value.length : String(value ?? '').length;
}

function getPointText(point) {
  return typeof point === 'string' ? point : String(point?.text ?? '');
}

/**
 * Sum the total character count of `adapted` in the exact rendering order
 * used by `NotesChatMessageStream.jsx`.
 *
 * Intentionally skips collapsed hidden answers on worked examples so streaming
 * never stalls on invisible text.
 */
export function countAdaptedChars(adapted) {
  if (!adapted || typeof adapted !== 'object') return 0;
  let total = 0;

  const topic = adapted.topic || adapted.meta?.subStrandName || '';
  total += asLen(topic);

  const focus = adapted.meta?.indicatorDescription || '';
  total += asLen(focus);

  total += asLen(adapted.introduction || '');

  const sections = Array.isArray(adapted.sections) ? adapted.sections : [];
  for (const section of sections) {
    if (!section) continue;
    if (section.kind === 'misconceptions') {
      const items = Array.isArray(section.misconceptions) ? section.misconceptions : [];
      if (!items.length) continue;
      total += asLen(section.heading || 'Common misconceptions');
      for (const item of items) {
        if (item?.wrong) {
          total += asLen(item.wrong);
          total += asLen(item.right);
        } else {
          total += asLen(item?.right || item?.raw || '');
        }
      }
      continue;
    }

    if (section.kind === 'table') {
      const cols = Array.isArray(section.table?.columns) ? section.table.columns : [];
      const rows = Array.isArray(section.table?.rows) ? section.table.rows : [];
      if (!cols.length || !rows.length) continue;
      total += asLen(section.table.caption || section.heading || 'Comparison');
      for (const col of cols) {
        total += asLen(col);
      }
      for (const row of rows) {
        for (let c = 0; c < cols.length; c += 1) {
          total += asLen(row?.[c] ?? '');
        }
      }
      continue;
    }

    if (section.kind === 'worked_example') {
      const ex = section.workedExample || {};
      const hasSteps = Array.isArray(ex.steps) && ex.steps.length > 0;
      const hasAnswer = Boolean(ex.answer);
      const question = ex.question || (!hasSteps && !hasAnswer ? ex.raw : '');
      total += asLen(section.heading || 'Worked Example');
      total += asLen(question);
      if (hasSteps) {
        for (const step of ex.steps) {
          total += asLen(step);
        }
      }
      continue;
    }

    // Default concept / rule section
    total += asLen(section.heading || '');
    const points = Array.isArray(section.points) ? section.points : [];
    for (const point of points) {
      total += asLen(getPointText(point));
    }
  }

  const examples = Array.isArray(adapted.examples) ? adapted.examples : [];
  for (const ex of examples) {
    if (!ex) continue;
    const hasSteps = Array.isArray(ex.steps) && ex.steps.length > 0;
    const hasAnswer = Boolean(ex.answer);
    const question = ex.question || (!hasSteps && !hasAnswer ? ex.raw : '');
    total += asLen(question);
    if (hasSteps) {
      for (const step of ex.steps) {
        total += asLen(step);
      }
    }
  }

  total += asLen(adapted.activity || '');

  const keyWords = Array.isArray(adapted.keyWords) ? adapted.keyWords : [];
  for (const kw of keyWords) {
    if (!kw) continue;
    total += asLen(kw.term || '');
    if (kw.l1) total += asLen(kw.l1);
    total += asLen(kw.meaning || '');
  }

  total += asLen(adapted.summary || '');

  return total;
}

/**
 * Slice an `adapted` study-notes object to `charBudget` characters in exact
 * render order, omitting sections/items that have not yet started and snapping
 * math tokens cleanly via `safeStreamCut`.
 */
export function sliceAdaptedByBudget(adapted, charBudget) {
  const totalChars = countAdaptedChars(adapted);
  if (!adapted || typeof adapted !== 'object') {
    return { adapted, activeFieldId: '', totalChars: 0, isComplete: true };
  }

  const clampedBudget = Math.max(0, Number.isFinite(charBudget) ? Math.floor(charBudget) : totalChars);
  if (clampedBudget >= totalChars) {
    return {
      adapted,
      activeFieldId: '',
      totalChars,
      isComplete: true,
    };
  }

  let remaining = clampedBudget;
  let activeFieldId = '';

  const consume = (rawValue, fieldId) => {
    const str = typeof rawValue === 'string' ? rawValue : String(rawValue ?? '');
    if (!str.length) return '';
    if (remaining <= 0) return '';
    if (remaining >= str.length) {
      remaining -= str.length;
      return str;
    }
    const cut = safeStreamCut(str, remaining);
    activeFieldId = fieldId;
    remaining = 0;
    return str.slice(0, cut);
  };

  const hasMore = () => remaining > 0;

  const rawTopic = adapted.topic || adapted.meta?.subStrandName || '';
  const slicedTopic = consume(rawTopic, 'topic');

  const rawFocus = adapted.meta?.indicatorDescription || '';
  const slicedFocus = consume(rawFocus, 'focus');

  const slicedIntro = consume(adapted.introduction || '', 'intro');

  const visibleOutlineIds = new Set();
  if (slicedIntro) visibleOutlineIds.add('overview');

  const rawSections = Array.isArray(adapted.sections) ? adapted.sections : [];
  const slicedSections = [];

  for (let sectionIdx = 0; sectionIdx < rawSections.length; sectionIdx += 1) {
    if (!hasMore()) break;
    const section = rawSections[sectionIdx];
    if (!section) continue;

    if (section.kind === 'misconceptions') {
      const items = Array.isArray(section.misconceptions) ? section.misconceptions : [];
      if (!items.length) continue;
      const heading = consume(section.heading || 'Common misconceptions', `sec-${sectionIdx}-head`);
      const slicedItems = [];
      for (let i = 0; i < items.length; i += 1) {
        if (!hasMore()) break;
        const item = items[i];
        if (item?.wrong) {
          const wrong = consume(item.wrong, `sec-${sectionIdx}-m-${i}-w`);
          const right = hasMore() ? consume(item.right, `sec-${sectionIdx}-m-${i}-r`) : '';
          slicedItems.push({ ...item, wrong, right });
        } else {
          const right = consume(item?.right || item?.raw || '', `sec-${sectionIdx}-m-${i}-raw`);
          slicedItems.push({ ...item, right, raw: right });
        }
      }
      slicedSections.push({
        ...section,
        heading,
        misconceptions: slicedItems,
      });
      if (section.id) visibleOutlineIds.add(section.id);
      continue;
    }

    if (section.kind === 'table') {
      const cols = Array.isArray(section.table?.columns) ? section.table.columns : [];
      const rows = Array.isArray(section.table?.rows) ? section.table.rows : [];
      if (!cols.length || !rows.length) continue;
      const caption = consume(
        section.table.caption || section.heading || 'Comparison',
        `sec-${sectionIdx}-head`,
      );
      const slicedCols = [];
      for (let c = 0; c < cols.length; c += 1) {
        slicedCols.push(hasMore() ? consume(cols[c], `sec-${sectionIdx}-col-${c}`) : '');
      }
      const slicedRows = [];
      for (let r = 0; r < rows.length; r += 1) {
        if (!hasMore()) break;
        const row = [];
        for (let c = 0; c < cols.length; c += 1) {
          row.push(hasMore() ? consume(rows[r]?.[c] ?? '', `sec-${sectionIdx}-r-${r}-c-${c}`) : '');
        }
        slicedRows.push(row);
      }
      slicedSections.push({
        ...section,
        heading: caption,
        table: {
          ...section.table,
          caption: section.table.caption ? caption : undefined,
          columns: slicedCols,
          rows: slicedRows,
        },
      });
      if (section.id) visibleOutlineIds.add(section.id);
      continue;
    }

    if (section.kind === 'worked_example') {
      const ex = section.workedExample || {};
      const hasSteps = Array.isArray(ex.steps) && ex.steps.length > 0;
      const hasAnswer = Boolean(ex.answer);
      const rawQuestion = ex.question || (!hasSteps && !hasAnswer ? ex.raw : '');

      const heading = consume(section.heading || 'Worked Example', `sec-${sectionIdx}-head`);
      const question = hasMore() ? consume(rawQuestion, `sec-${sectionIdx}-q`) : '';
      const steps = [];
      if (hasSteps) {
        for (let s = 0; s < ex.steps.length; s += 1) {
          if (!hasMore()) break;
          steps.push(consume(ex.steps[s], `sec-${sectionIdx}-s-${s}`));
        }
      }
      slicedSections.push({
        ...section,
        heading,
        workedExample: {
          ...ex,
          question,
          raw: hasSteps || hasAnswer ? ex.raw : question,
          steps,
          answer: ex.answer,
        },
      });
      if (section.id) visibleOutlineIds.add(section.id);
      continue;
    }

    // Concept / rule section
    const heading = consume(section.heading || '', `sec-${sectionIdx}-head`);
    const rawPoints = Array.isArray(section.points) ? section.points : [];
    const slicedPoints = [];
    for (let p = 0; p < rawPoints.length; p += 1) {
      if (!hasMore()) break;
      const pt = rawPoints[p];
      const text = consume(getPointText(pt), `sec-${sectionIdx}-pt-${p}`);
      slicedPoints.push(typeof pt === 'string' ? text : { ...pt, text });
    }
    slicedSections.push({
      ...section,
      heading,
      points: slicedPoints,
    });
    if (section.id) visibleOutlineIds.add(section.id);
  }

  const rawExamples = Array.isArray(adapted.examples) ? adapted.examples : [];
  const slicedExamples = [];
  for (let i = 0; i < rawExamples.length; i += 1) {
    if (!hasMore()) break;
    const ex = rawExamples[i];
    if (!ex) continue;
    const hasSteps = Array.isArray(ex.steps) && ex.steps.length > 0;
    const hasAnswer = Boolean(ex.answer);
    const rawQuestion = ex.question || (!hasSteps && !hasAnswer ? ex.raw : '');

    const question = consume(rawQuestion, `ex-${i}-q`);
    const steps = [];
    if (hasSteps) {
      for (let s = 0; s < ex.steps.length; s += 1) {
        if (!hasMore()) break;
        steps.push(consume(ex.steps[s], `ex-${i}-s-${s}`));
      }
    }
    slicedExamples.push({
      ...ex,
      question,
      raw: hasSteps || hasAnswer ? ex.raw : question,
      steps,
      answer: ex.answer,
    });
  }
  if (slicedExamples.length) visibleOutlineIds.add('examples');

  const slicedActivity = hasMore() ? consume(adapted.activity || '', 'activity') : '';
  if (slicedActivity) visibleOutlineIds.add('activity');

  const rawKeyWords = Array.isArray(adapted.keyWords) ? adapted.keyWords : [];
  const slicedKeyWords = [];
  for (let i = 0; i < rawKeyWords.length; i += 1) {
    if (!hasMore()) break;
    const kw = rawKeyWords[i];
    if (!kw) continue;
    const term = consume(kw.term || '', `kw-${i}-t`);
    const l1 = kw.l1 && hasMore() ? consume(kw.l1, `kw-${i}-l1`) : '';
    const meaning = hasMore() ? consume(kw.meaning || '', `kw-${i}-m`) : '';
    slicedKeyWords.push({ ...kw, term, l1, meaning });
  }
  if (slicedKeyWords.length) visibleOutlineIds.add('key-words');

  const slicedSummary = hasMore() ? consume(adapted.summary || '', 'summary') : '';
  if (slicedSummary) visibleOutlineIds.add('summary');

  const slicedOutline = Array.isArray(adapted.outline)
    ? adapted.outline.filter((item) => visibleOutlineIds.has(item.id))
    : [];

  return {
    adapted: {
      ...adapted,
      meta: {
        ...adapted.meta,
        indicatorDescription: slicedFocus,
      },
      topic: slicedTopic,
      introduction: slicedIntro,
      sections: slicedSections,
      examples: slicedExamples,
      activity: slicedActivity,
      keyWords: slicedKeyWords,
      summary: slicedSummary,
      outline: slicedOutline,
    },
    activeFieldId,
    totalChars,
    isComplete: false,
  };
}
