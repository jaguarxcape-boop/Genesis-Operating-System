/**
 * Pure ESM mapper converting incremental SSE live blocks into the `adapted`
 * shape consumed by `NotesChatMessageStream.jsx`, with golden-fixture parity
 * against `Website_Portal/lessons/notes_stream_parser.py`.
 *
 * Zero React or DOM dependencies so it can be unit-tested directly with `node --test`.
 */

import {
  classifySection,
  parseKeyWord,
  parseWorkedExample,
} from '../NotesStudio/studyNotesAdapter.js';

export const ANSWER_SPOILER_RE = /(?:^|\r?\n)\s*(?:\*\*|__)?(?:Final\s+)?Answer\s*:(?:\*\*|__)?/i;

const BULLET_PREFIX_RE = /^(?:[-*•])\s+/;
const NUMBERED_STEP_RE = /^(?:step\s*\d+|\d+)\s*[:.)]\s*/i;
const QUESTION_LABEL_RE = /^(?:\*\*|__)?question\s*:(?:\*\*|__)?\s*/i;
const STEPS_LABEL_RE = /^(?:\*\*|__)?steps\s*:(?:\*\*|__)?\s*$/i;
const ANSWER_LABEL_RE = /^(?:\*\*|__)?(?:final\s+)?answer\s*:(?:\*\*|__)?\s*/i;
const L1_TERM_LINE_RE = /^(.*?)\s*\(\s*L1\s*:\s*([^)]+)\)\s*:\s*(.*)$/i;
const L1_AFTER_MEANING_RE = /^(.*?)\s*\(\s*L1\s*:\s*([^)]+)\)\s*\.?\s*$/i;

function asText(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function slugifyId(prefix, label, index) {
  const base = String(label || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return base ? `${prefix}-${index}-${base}` : `${prefix}-${index}`;
}

function splitBulletLines(text) {
  if (!text) return [];
  const points = [];
  for (const rawLine of String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    // Keep Markdown pipe-table rows intact so classifySection/parsePipeTable detects them.
    if (line.startsWith('|') && line.endsWith('|')) {
      points.push(line);
      continue;
    }
    const cleaned = line.replace(BULLET_PREFIX_RE, '').trim();
    if (cleaned) {
      points.push(cleaned);
    }
  }
  return points;
}

function normalizeExampleLines(rawText) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const questionLines = [];
  const steps = [];
  const answerLines = [];
  let mode = 'question';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (ANSWER_LABEL_RE.test(line)) {
      mode = 'answer';
      const rest = line.replace(ANSWER_LABEL_RE, '').trim();
      if (rest) answerLines.push(rest);
      continue;
    }
    if (STEPS_LABEL_RE.test(line)) {
      mode = 'steps';
      continue;
    }
    if (QUESTION_LABEL_RE.test(line)) {
      mode = 'question';
      const rest = line.replace(QUESTION_LABEL_RE, '').trim();
      if (rest) questionLines.push(rest);
      continue;
    }

    if (mode === 'answer') {
      answerLines.push(line);
    } else if (mode === 'steps' || NUMBERED_STEP_RE.test(line)) {
      mode = 'steps';
      const stepText = line.replace(NUMBERED_STEP_RE, '').trim();
      if (stepText) steps.push(stepText);
    } else {
      questionLines.push(line);
    }
  }

  const parts = [];
  if (questionLines.length > 0) parts.push(questionLines.join(' '));
  steps.forEach((step, idx) => {
    parts.push(`Step ${idx + 1}: ${step}`);
  });
  if (answerLines.length > 0) {
    parts.push(`Answer: ${answerLines.join(' ')}`);
  }
  return parts.join('\n');
}

function parseLiveExample(rawText, { hideAnswer = false } = {}) {
  let working = String(rawText || '');
  let answerStreaming = false;

  if (hideAnswer) {
    const spoilerMatch = working.match(ANSWER_SPOILER_RE);
    if (spoilerMatch) {
      working = working.slice(0, spoilerMatch.index).trimEnd();
      answerStreaming = true;
    }
  }

  const normalized = normalizeExampleLines(working);
  const parsed = parseWorkedExample(normalized);
  if (hideAnswer) {
    parsed.answer = '';
  }
  if (parsed.steps.length === 0 && !parsed.question && normalized) {
    parsed.question = normalized;
  }

  return {
    ...parsed,
    answerStreaming,
  };
}

function parseLiveKeywords(rawText) {
  const lines = splitBulletLines(rawText);
  return lines
    .map((line) => {
      // Match "(L1: Asante Twi):" before the meaning separator.
      const l1TermMatch = line.match(L1_TERM_LINE_RE);
      if (l1TermMatch) {
        return {
          term: l1TermMatch[1].trim(),
          meaning: l1TermMatch[3].trim(),
          l1: l1TermMatch[2].trim(),
        };
      }

      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        const term = line.slice(0, colonIdx).trim();
        let meaning = line.slice(colonIdx + 1).trim();
        let l1 = '';
        const l1AfterMatch = meaning.match(L1_AFTER_MEANING_RE);
        if (l1AfterMatch) {
          meaning = l1AfterMatch[1].trim();
          l1 = l1AfterMatch[2].trim();
        }
        return { term, meaning, l1 };
      }

      return parseKeyWord(line);
    })
    .filter((kw) => kw.term);
}

function normalizeMeta(metaInput = {}) {
  const m = metaInput && typeof metaInput === 'object' ? metaInput : {};
  return {
    subject: asText(m.subject),
    level: asText(m.level),
    strandCode: asText(m.strandCode || m.strand_code),
    strandName: asText(m.strandName || m.strand || m.strand_name),
    subStrandCode: asText(m.subStrandCode || m.sub_strand_code),
    subStrandName: asText(m.subStrandName || m.sub_strand || m.sub_strand_name),
    contentStandardCode: asText(m.contentStandardCode || m.content_standard_code),
    contentStandardDescription: asText(m.contentStandardDescription || m.content_standard_description),
    indicatorCode: asText(m.indicatorCode || m.indicator_code),
    indicatorDescription: asText(m.indicatorDescription || m.indicator_description),
    languageVariant: asText(m.languageVariant || m.language_variant),
    hasSourceMaterial: Boolean(m.hasSourceMaterial || m.has_source_material),
    uploadedSources: Array.isArray(m.uploadedSources) ? m.uploadedSources : [],
    aiGenerated: true,
    fallbackReason: '',
  };
}

/**
 * Convert incremental `liveBlocks` (`[{ slot_id, kind, title, text, closed }]`)
 * into `{ adapted, activeFieldId }` matching `NotesChatMessageStream.jsx`.
 */
export function liveBlocksToAdapted(
  liveBlocks = [],
  metaInput = {},
  { isStreaming = true } = {},
) {
  const blocks = Array.isArray(liveBlocks) ? liveBlocks : [];
  const meta = normalizeMeta(metaInput);

  let topic = asText(metaInput?.topic);
  let introduction = '';
  const sections = [];
  const examples = [];
  let activity = '';
  let keyWords = [];
  let summary = '';
  const outline = [];
  let activeFieldId = '';

  // The active streaming block is the last non-closed block, or the final block while streaming.
  let activeBlockIndex = -1;
  if (isStreaming && blocks.length > 0) {
    for (let i = blocks.length - 1; i >= 0; i -= 1) {
      if (!blocks[i]?.closed) {
        activeBlockIndex = i;
        break;
      }
    }
    if (activeBlockIndex === -1) {
      activeBlockIndex = blocks.length - 1;
    }
  }

  let examplesOutlineAdded = false;

  blocks.forEach((block, blockIndex) => {
    if (!block || typeof block !== 'object') return;
    const isActive = isStreaming && blockIndex === activeBlockIndex;
    const kind = asText(block.kind).toLowerCase();
    const text = String(block.text || '');

    if (kind === 'topic') {
      topic = text.trim();
      if (isActive) activeFieldId = 'topic';
      return;
    }

    if (kind === 'overview') {
      introduction = text.trim();
      outline.push({ id: 'overview', label: 'Overview', kind: 'overview' });
      if (isActive) activeFieldId = 'intro';
      return;
    }

    if (kind === 'concept' || kind === 'misconceptions') {
      const heading = asText(block.title)
        || (kind === 'misconceptions' ? 'Common Misconceptions' : 'Core Concept');
      const points = splitBulletLines(text);
      const classified = classifySection({ heading, points });
      const secIdx = sections.length;
      const id = slugifyId('section', heading || `section-${secIdx + 1}`, secIdx);

      const sectionEntry = {
        id,
        ...classified,
        heading,
        rawPoints: points,
      };
      if (classified.kind === 'worked_example') {
        sectionEntry.workedExample = parseWorkedExample(points.join('\n'));
      }
      sections.push(sectionEntry);
      outline.push({ id, label: heading, kind: classified.kind });

      if (isActive) {
        if (classified.kind === 'misconceptions' && Array.isArray(classified.misconceptions) && classified.misconceptions.length > 0) {
          const lastIdx = classified.misconceptions.length - 1;
          const lastItem = classified.misconceptions[lastIdx];
          if (lastItem.wrong && lastItem.right) {
            activeFieldId = `sec-${secIdx}-m-${lastIdx}-r`;
          } else if (lastItem.wrong) {
            activeFieldId = `sec-${secIdx}-m-${lastIdx}-w`;
          } else {
            activeFieldId = `sec-${secIdx}-m-${lastIdx}-raw`;
          }
        } else if (classified.kind === 'table' && classified.table?.rows?.length > 0) {
          const lastRowIdx = classified.table.rows.length - 1;
          const lastColIdx = Math.max(0, (classified.table.rows[lastRowIdx]?.length || 1) - 1);
          activeFieldId = `sec-${secIdx}-r-${lastRowIdx}-c-${lastColIdx}`;
        } else if (points.length > 0) {
          activeFieldId = `sec-${secIdx}-pt-${points.length - 1}`;
        } else {
          activeFieldId = `sec-${secIdx}-head`;
        }
      }
      return;
    }

    if (kind === 'example') {
      // Never flash the answer while streaming or when an example block was interrupted unclosed.
      const hideAnswer = Boolean(isStreaming || !block.closed);
      const parsed = parseLiveExample(text, { hideAnswer });
      const exIdx = examples.length;
      examples.push(parsed);

      if (!examplesOutlineAdded) {
        examplesOutlineAdded = true;
        outline.push({ id: 'examples', label: 'Worked Examples', kind: 'examples' });
      }

      if (isActive) {
        if (parsed.answerStreaming) {
          activeFieldId = '';
        } else if (parsed.steps.length > 0) {
          activeFieldId = `ex-${exIdx}-s-${parsed.steps.length - 1}`;
        } else {
          activeFieldId = `ex-${exIdx}-q`;
        }
      }
      return;
    }

    if (kind === 'activity') {
      activity = text.trim();
      outline.push({ id: 'activity', label: 'Try This Activity', kind: 'activity' });
      if (isActive) activeFieldId = 'activity';
      return;
    }

    if (kind === 'keywords') {
      keyWords = parseLiveKeywords(text);
      outline.push({ id: 'key-words', label: 'Key Terms', kind: 'key_words' });
      if (isActive && keyWords.length > 0) {
        const lastIdx = keyWords.length - 1;
        activeFieldId = keyWords[lastIdx].meaning ? `kw-${lastIdx}-m` : `kw-${lastIdx}-t`;
      }
      return;
    }

    if (kind === 'summary') {
      summary = text.trim();
      outline.push({ id: 'summary', label: 'Summary', kind: 'summary' });
      if (isActive) activeFieldId = 'summary';
    }
  });

  const hasContent = Boolean(
    topic
    || introduction
    || sections.length > 0
    || examples.length > 0
    || activity
    || keyWords.length > 0
    || summary,
  );

  const buildPlainText = () => {
    const parts = [];
    if (topic) parts.push(topic.toUpperCase());
    const metaLine = [meta.level, meta.subject, meta.indicatorCode].filter(Boolean).join(' · ');
    if (metaLine) parts.push(metaLine);
    if (introduction) parts.push(`\nINTRODUCTION\n${introduction}`);
    sections.forEach((sec) => {
      parts.push(`\n${sec.heading.toUpperCase()}`);
      (sec.rawPoints || []).forEach((pt) => parts.push(`- ${pt}`));
    });
    if (examples.length > 0) {
      parts.push('\nWORKED EXAMPLES');
      examples.forEach((ex, idx) => parts.push(`${idx + 1}. ${ex.raw}`));
    }
    if (activity) parts.push(`\nACTIVITY\n${activity}`);
    if (keyWords.length > 0) {
      parts.push('\nKEY WORDS');
      keyWords.forEach((kw) => parts.push(`- ${kw.term}: ${kw.meaning}`));
    }
    if (summary) parts.push(`\nSUMMARY\n${summary}`);
    return parts.join('\n').trim();
  };

  return {
    adapted: {
      topic,
      introduction,
      sections,
      keyWords,
      examples,
      activity,
      summary,
      reviewQuestions: [],
      outline,
      meta,
      hasContent,
      buildPlainText,
    },
    activeFieldId: isStreaming ? activeFieldId : '',
  };
}
