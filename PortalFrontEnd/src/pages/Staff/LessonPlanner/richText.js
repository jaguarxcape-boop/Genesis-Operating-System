/**
 * Restricted rich text for the generated NaCCA documents.
 *
 * Two jobs live here.
 *
 * 1. **Reading the engine's text without destroying its structure.** The model
 *    writes light markdown (`###`, `**bold**`, `- bullets`) into
 *    `phases.detailed_student_notes`. The previous reader stripped the markers and
 *    printed every line as an identical flat paragraph, so bullets arrived as
 *    literal dashes and emphasis vanished. `plainTextToRichHtml` turns that text
 *    into real structure (`<ul>`/`<ol>`/`<b>`), and `richBlocks` parses it back
 *    into blocks and runs for rendering.
 *
 * 2. **Backing the in-app editor.** A teacher's edits are stored as restricted
 *    HTML: inline emphasis and list structure only, never attributes. The tag set
 *    below mirrors `Website_Portal/lessons/richtext.py`, which is the authority —
 *    the server re-sanitises everything it is sent, so this copy exists to keep
 *    the editor honest, not to be trusted.
 *
 * Nothing here ever returns markup for `dangerouslySetInnerHTML`: the renderer
 * maps runs onto React elements, so a stored value cannot become executable
 * markup however it was written.
 */

// Tags a stored edit may contain. Mirrors ALLOWED_RICH_TAGS on the server.
const ALLOWED_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 'br', 'p', 'div', 'ul', 'ol', 'li']);

// Tags dropped WITH their content: the text inside them is not prose the teacher
// typed, so keeping it would print payload on the sheet. Mirrors
// DROPPED_WITH_CONTENT on the server.
const DROPPED_WITH_CONTENT = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template',
  'noscript', 'head', 'title', 'form', 'input', 'textarea', 'select', 'button',
  'link', 'meta',
]);

// The three inline tags the toolbar offers, mapped to their React role.
const INLINE_ROLES = {
  b: 'bold', strong: 'bold', i: 'italic', em: 'italic', u: 'underline',
};

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

// The light markdown and structure markers the engine writes into free-text fields.
const BULLET_LINE = /^\s*[-*•‣]\s+/;
const NUMBERED_LINE = /^\s*(?:\d+[.)]|(?:Step|Phase|Task|Activity)\s+\d+[:.]?)\s+/i;
const HEADING_LINE = /^\s*#{1,6}\s+/;

/** Collapses the invisibles a Word paste leaves behind. */
const normaliseSpaces = (value) =>
  String(value).replace(/[\u00a0\u200b]/g, ' ').replace(/\s+/g, ' ');

const escapeText = (value) =>
  String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Reduces HTML to the allowlisted subset: every attribute is dropped, unknown
 * tags are unwrapped (the words survive, the formatting does not) and payload
 * tags are removed with their content.
 */
export function sanitizeRichHtml(value) {
  if (!value || typeof value !== 'string') return '';
  // Pre-escape any `<` that does not start an allowed tag (b, strong, i, em, u, br, p, div, ul, ol, li).
  // Without this, DOMParser treats mathematical operators like "< 100,000" or "a > b" as HTML tags and drops the entire text after < !
  const prepared = value.replace(/<(?!\/?(?:b|strong|i|em|u|br|p|div|ul|ol|li)\b)/gi, '&lt;');
  const parsed = new DOMParser().parseFromString(prepared, 'text/html');
  const out = parsed.createElement('div');
  appendSanitised(parsed.body, out, parsed);
  return out.innerHTML.replace(/\s+/g, ' ').trim();
}

function appendSanitised(source, target, doc) {
  Array.from(source.childNodes).forEach((node) => {
    if (node.nodeType === TEXT_NODE) {
      const text = normaliseSpaces(node.nodeValue || '');
      if (text) target.appendChild(doc.createTextNode(text));
      return;
    }
    if (node.nodeType !== ELEMENT_NODE) return;

    const tag = node.tagName.toLowerCase();
    if (DROPPED_WITH_CONTENT.has(tag)) return;
    if (tag === 'br') {
      target.appendChild(doc.createElement('br'));
      return;
    }
    if (!ALLOWED_TAGS.has(tag)) {
      appendSanitised(node, target, doc);
      return;
    }

    // A fresh element: no attribute is ever copied across.
    const clean = doc.createElement(tag);
    appendSanitised(node, clean, doc);
    target.appendChild(clean);
  });
}

/** Flattens an inline subtree into styled runs. */
function runsFrom(node, style = {}) {
  if (node.nodeType === TEXT_NODE) {
    const text = normaliseSpaces(node.nodeValue || '');
    return text ? [{ ...style, text }] : [];
  }
  const runs = [];
  Array.from(node.childNodes).forEach((child) => {
    if (child.nodeType === TEXT_NODE) {
      const text = normaliseSpaces(child.nodeValue || '');
      if (text) runs.push({ ...style, text });
      return;
    }
    if (child.nodeType !== ELEMENT_NODE) return;

    const tag = child.tagName.toLowerCase();
    if (tag === 'br') {
      runs.push({ break: true });
      return;
    }

    const role = INLINE_ROLES[tag];
    if (!role) {
      runs.push(...runsFrom(child, style));
      return;
    }
    runs.push(...runsFrom(child, { ...style, [role]: true }));
  });
  return runs;
}

/**
 * Parses restricted HTML into blocks for rendering:
 * `{ type: 'paragraph', runs }` or `{ type: 'list', ordered, items: [runs] }`.
 */
export function richBlocks(value) {
  const html = sanitizeRichHtml(value);
  if (!html) return [];
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  const blocks = [];
  collectBlocks(body, blocks);
  return blocks;
}

function collectBlocks(parent, blocks) {
  Array.from(parent.childNodes).forEach((node) => {
    if (node.nodeType === TEXT_NODE) {
      const runs = runsFrom(node);
      if (runs.length) blocks.push({ type: 'paragraph', runs });
      return;
    }
    if (node.nodeType !== ELEMENT_NODE) return;

    const tag = node.tagName.toLowerCase();

    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(node.children)
        .filter((child) => child.tagName.toLowerCase() === 'li')
        .map((child) => runsFrom(child))
        .filter((runs) => runs.length);
      if (items.length) blocks.push({ type: 'list', ordered: tag === 'ol', items });
      return;
    }

    if (tag === 'p' || tag === 'div') {
      // contentEditable nests lists inside blocks, so a block that holds one is
      // unwrapped rather than flattened into a paragraph.
      if (node.querySelector('ul, ol')) {
        collectBlocks(node, blocks);
        return;
      }
      const runs = runsFrom(node);
      if (runs.length) blocks.push({ type: 'paragraph', runs });
      return;
    }

    if (tag === 'li') {
      const runs = runsFrom(node);
      if (runs.length) blocks.push({ type: 'list', ordered: false, items: [runs] });
      return;
    }

    const runs = runsFrom(node);
    if (runs.length) blocks.push({ type: 'paragraph', runs });
  });
}

/** Renders runs back to plain text. */
export function runsToPlainText(runs) {
  return (runs || [])
    .map((run) => (run.break ? ' ' : run.text))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The document text behind a stored value, for copy builders and comparisons. */
export function richHtmlToPlainText(value) {
  return richBlocks(value)
    .map((block) => {
      if (block.type !== 'list') return runsToPlainText(block.runs);
      return block.items
        .map((runs, index) => `${block.ordered ? `${index + 1}.` : '-'} ${runsToPlainText(runs)}`)
        .join('\n');
    })
    .filter((line) => line.length)
    .join('\n');
}

/** Strip legacy rich markup while leaving newly edited plain-text line breaks intact. */
export function richValueToPlainText(value) {
  if (typeof value !== 'string') return '';
  const hasAllowedMarkup = /<\/?(?:b|strong|i|em|u|br|p|div|ul|ol|li)\b/i.test(value);
  return hasAllowedMarkup ? richHtmlToPlainText(value) : value.replace(/\r\n?/g, '\n');
}

export function isRichHtmlEmpty(value) {
  return richHtmlToPlainText(value).length === 0;
}

/**
 * Turns the engine's plain text into structured, allowlisted HTML.
 *
 * This is what stops the reader destroying the model's formatting: `- item`
 * becomes a real list item rather than a printed dash, `**bold**` becomes
 * emphasis rather than being deleted, and a blank line ends a paragraph instead
 * of being silently dropped.
 *
 * Heading markers (`###`) become bold paragraphs rather than a styled heading,
 * because the storage allowlist carries no attributes — a class name could not
 * survive a save, so the sheet styles what it can from structure alone.
 */
export function plainTextToRichHtml(value) {
  const text = normaliseLines(value);
  if (!text) return '';

  const html = [];
  let list = null;

  const flush = () => {
    if (!list) return;
    const tag = list.ordered ? 'ol' : 'ul';
    html.push(`<${tag}>${list.items.map((item) => `<li>${item}</li>`).join('')}</${tag}>`);
    list = null;
  };

  text.split('\n').forEach((rawLine) => {
    const line = rawLine.replace(/\s+$/, '');
    if (!line.trim()) {
      flush();
      return;
    }

    const bullet = line.match(BULLET_LINE);
    const numbered = bullet ? null : line.match(NUMBERED_LINE);

    if (bullet || numbered) {
      const marker = bullet || numbered;
      const ordered = Boolean(numbered);
      // A change of list style starts a new list, so numbering restarts where
      // the model intended it to.
      if (!list || list.ordered !== ordered) {
        flush();
        list = { ordered, items: [] };
      }
      list.items.push(inlineMarkup(line.slice(marker[0].length)));
      return;
    }

    flush();
    const heading = line.match(HEADING_LINE);
    const body = inlineMarkup(heading ? line.slice(heading[0].length) : line);
    if (!body) return;
    html.push(heading ? `<p><b>${body}</b></p>` : `<p>${body}</p>`);
  });

  flush();
  return html.join('');
}

/**
 * Text for one stored value.
 *
 * Objects have no printable form on these sheets — a nested object here is a
 * shape the payload did not promise, and `String({...})` would print
 * `[object Object]` onto a teacher's document. Dropping it is the honest
 * outcome: the sheet shows nothing rather than a placeholder that looks like
 * content. (A structured board note is handled by the note readers, not here.)
 */
const scalarText = (item) =>
  item === null || item === undefined || typeof item === 'object' ? '' : String(item);

function normaliseLines(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) {
    return value
      .map((item) => scalarText(item).trim())
      .filter(Boolean)
      .join('\n');
  }
  if (typeof value === 'object') return '';
  return String(value).replace(/\r\n?/g, '\n').trim();
}

/** Applies the inline marks the engine uses, on top of escaped text. */
function inlineMarkup(value) {
  if (!value) return '';
  let text = escapeText(value)
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/__([^_]+)__/g, '<b>$1</b>')
    .replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<i>$2</i>')
    .replace(/(^|[\s(])_([^_\n]+)_/g, '$1<i>$2</i>');

  // Format key structural prefixes into bold labels if not already inside a <b> tag
  text = text.replace(
    /^(Step\s+\d+|Phase\s+\d+|Task\s+\d+|Activity\s+\d+|Key Concept|Note|Example|Answer|Remedial Support|Extension Challenge|Objective)[:.-]\s*/i,
    (match) => `<b>${match.trim()}</b> `
  );

  return text;
}

/* ==========================================================================
   Editable surface
   ==========================================================================
   Kept in step with EDITABLE_SCALAR_PATHS / EDITABLE_LIST_PATHS in
   Website_Portal/lessons/richtext.py. The server stays the authority: anything
   it does not accept comes back in `rejected_fields`, so a drift between the two
   lists surfaces as a reported rejection instead of a field whose edit quietly
   goes nowhere.
   ========================================================================== */

export const EDITABLE_SCALAR_PATHS = [
  'lesson_overview.topic',
  'lesson_overview.term',
  'lesson_overview.week',
  'lesson_overview.date',
  'lesson_overview.date_range_start',
  'lesson_overview.date_range_end',
  'lesson_overview.session_count',
  'phases.phase_1_starter.duration',
  'phases.phase_1_starter.teacher_activities',
  'phases.phase_1_starter.learner_activities',
  'phases.phase_2_main_activities[*].title',
  'phases.phase_2_main_activities[*].duration',
  'phases.phase_2_main_activities[*].teacher_activities',
  'phases.phase_2_main_activities[*].learner_activities',
  'phases.phase_3_reflection.duration',
  'phases.phase_3_reflection.summary_plenary',
  'differentiation.remedial_support',
  'differentiation.extension_activities',
  'study_notes.topic',
  'study_notes.introduction',
  'study_notes.summary',
  'study_notes.sections[*].heading',
  'study_notes.key_words[*].term',
  'study_notes.key_words[*].meaning',
  // Coverage mode: one entry of `exemplar_lessons` IS a lesson of its own, so it
  // carries the same editable narrative surface as the document's own `phases`.
  // `exemplar_index` and `exemplar` stay non-editable for the same reason
  // `curriculum_metadata` does: they are the sheet's claim about what NaCCA says.
  'exemplar_lessons[*].title',
  'exemplar_lessons[*].duration',
  'exemplar_lessons[*].phases.phase_1_starter.duration',
  'exemplar_lessons[*].phases.phase_1_starter.teacher_activities',
  'exemplar_lessons[*].phases.phase_1_starter.learner_activities',
  'exemplar_lessons[*].phases.phase_2_main_activities[*].title',
  'exemplar_lessons[*].phases.phase_2_main_activities[*].duration',
  'exemplar_lessons[*].phases.phase_2_main_activities[*].teacher_activities',
  'exemplar_lessons[*].phases.phase_2_main_activities[*].learner_activities',
  'exemplar_lessons[*].phases.phase_3_reflection.duration',
  'exemplar_lessons[*].phases.phase_3_reflection.summary_plenary',
  'exemplar_lessons[*].differentiation.remedial_support',
  'exemplar_lessons[*].differentiation.extension_activities',
  'teaching_days[*].weekday',
  'teaching_days[*].title',
  'teaching_days[*].focus',
  'teaching_days[*].duration',
  'teaching_days[*].phases.phase_1_starter.duration',
  'teaching_days[*].phases.phase_1_starter.teacher_activities',
  'teaching_days[*].phases.phase_1_starter.learner_activities',
  'teaching_days[*].phases.phase_2_main_activities[*].title',
  'teaching_days[*].phases.phase_2_main_activities[*].duration',
  'teaching_days[*].phases.phase_2_main_activities[*].teacher_activities',
  'teaching_days[*].phases.phase_2_main_activities[*].learner_activities',
  'teaching_days[*].phases.phase_3_reflection.duration',
  'teaching_days[*].phases.phase_3_reflection.summary_plenary',
  'teaching_days[*].differentiation.remedial_support',
  'teaching_days[*].differentiation.extension_activities',
  'lesson_overview.sub_strand',
];

export const EDITABLE_LIST_PATHS = [
  'lesson_overview.performance_indicators',
  'exemplar_lessons[*].performance_indicators',
  'lesson_overview.teaching_learning_materials',
  'lesson_overview.key_words',
  'teaching_days[*].performance_indicators',
  'lesson_overview.core_competencies',
  'phases.class_exercises',
  'phases.phase_3_reflection.formative_assessment_questions',
  'phases.phase_3_reflection.homework_or_project',
  'study_notes.sections[*].points',
  'study_notes.examples',
  'study_notes.review_questions',
  // Coverage mode: the per-lesson exercise/assessment/homework lists of each
  // exemplar lesson.
  'exemplar_lessons[*].phases.class_exercises',
  'exemplar_lessons[*].phases.phase_3_reflection.formative_assessment_questions',
  'exemplar_lessons[*].phases.phase_3_reflection.homework_or_project',
  'teaching_days[*].phases.class_exercises',
  'teaching_days[*].phases.phase_3_reflection.formative_assessment_questions',
  'teaching_days[*].phases.phase_3_reflection.homework_or_project',
];

// The board note is one structured object, edited as a whole so a teacher can add
// or remove a section — a per-leaf overlay could not represent that result.
// In coverage mode each exemplar lesson has its own board note.
export const EDITABLE_NOTE_PATHS = [
  'phases.detailed_student_notes',
  'exemplar_lessons[*].phases.detailed_student_notes',
  'teaching_days[*].phases.detailed_student_notes',
];

export const NOTE_KINDS = ['steps', 'bullets', 'paragraph'];

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const patternFor = (template) =>
  new RegExp(
    `^${template
      .split('[*]')
      .map(escapeRegex)
      .join('\\[\\d{1,3}\\]')}$`,
  );

const SCALAR_PATTERNS = EDITABLE_SCALAR_PATHS.map(patternFor);
const LIST_PATTERNS = EDITABLE_LIST_PATHS.map(patternFor);
const NOTE_PATTERNS = EDITABLE_NOTE_PATHS.map(patternFor);

/** `'scalar'`, `'list'`, `'note'`, or `null` when the field is not editable. */
export function editableKind(path) {
  if (typeof path !== 'string') return null;
  if (NOTE_PATTERNS.some((pattern) => pattern.test(path))) return 'note';
  if (SCALAR_PATTERNS.some((pattern) => pattern.test(path))) return 'scalar';
  if (LIST_PATTERNS.some((pattern) => pattern.test(path))) return 'list';
  return null;
}

export function isEditable(path) {
  return editableKind(path) !== null;
}

/**
 * `study_notes.sections[2].points` → `['study_notes', 'sections', 2, 'points']`.
 *
 * Lenient about separators because every path the UI builds here comes from the
 * template lists above; the strict form check lives on the server, where a
 * malformed path would actually be persisted.
 */
export function pathSegments(path) {
  return (String(path).match(/[^.[\]]+|\[\d+\]/g) || []).map((token) =>
    token.startsWith('[') ? Number(token.slice(1, -1)) : token,
  );
}

/** Reads a dotted/indexed path out of a plan payload. */
export function readPath(data, path) {
  let current = data;
  for (const segment of pathSegments(path)) {
    if (current === null || current === undefined) return undefined;
    current = current[segment];
  }
  return current;
}

/** The engine's text for a field, whatever shape it was stored in. */
export function originalText(planData, path) {
  const value = readPath(planData, path);
  if (value === null || value === undefined) return '';
  // A structured note has no string form of its own: render its text, so the
  // conditions and copy builders that ask "is there content?" stay correct.
  if (typeof value === 'object' && !Array.isArray(value)) {
    return noteToPlainText(normaliseNoteShape(value));
  }
  if (Array.isArray(value)) {
    return value.map(scalarText).filter(Boolean).join('\n');
  }
  return scalarText(value);
}

/** The engine's list for a field, whether it was stored as an array or a string. */
export function originalList(planData, path) {
  const value = readPath(planData, path);
  if (Array.isArray(value)) return value.map(scalarText).filter(Boolean);
  if (value === null || value === undefined || value === '') return [];
  return [scalarText(value)].filter(Boolean);
}

/* ==========================================================================
   The board note (`detailed_student_notes`)
   ==========================================================================
   Two shapes exist: the structured `{title, sections}` the prompt now asks for,
   and the legacy markdown string older plans hold. `normaliseNoteShape` reads
   both into one object, mirroring `normalise_note_blocks` in the Python module,
   so an old plan renders and edits exactly like a new one without a migration.
   ========================================================================== */

const HEADING_ONLY_LINE = /^\s*#{1,6}\s+(.*)$/;
const BOLD_ONLY_LINE = /^\s*\*\*[^*]+\*\*:?\s*$/;

const inlineRichHtml = (text) => {
  if (text === null || text === undefined) return '';
  let str = String(text);
  // Strip leading list numbers/bullets like "1. ", "Step 1: ", "- " if present inside a point text
  // so prefixes inside points never print twice on the document (e.g. "1. 1.").
  str = str.replace(NUMBERED_LINE, '').replace(BULLET_LINE, '');
  const formatted = str
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<i>$2</i>');
  return sanitizeRichHtml(formatted);
};

const noteHeadingText = (value) => {
  if (typeof value !== 'string') return '';
  const text = value
    .replace(/^\s*#{1,6}\s*/, '')
    .replace(BOLD_ONLY_LINE, (match) => match.replace(/\*\*/g, ''))
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/:$/, '')
    .trim();
  return sanitizeRichHtml(text);
};

const validNoteKind = (kind, points) =>
  typeof kind === 'string' && NOTE_KINDS.includes(kind.trim().toLowerCase())
    ? kind.trim().toLowerCase()
    // The prompt now supplies the kind; inference only covers a malformed or
    // legacy response, and bullets are the safe default.
    : points.length > 1
      ? 'bullets'
      : 'paragraph';

/** Structured note → normalised note, keeping the engine's shape. */
const normaliseStructuredNote = (note) => {
  const rawSections = Array.isArray(note.sections) ? note.sections : [];
  const sections = [];

  rawSections.forEach((raw) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      const text = inlineRichHtml(raw);
      if (text) sections.push({ heading: '', kind: 'paragraph', points: [text] });
      return;
    }

    const heading = noteHeadingText(raw.heading);
    const rawPoints = Array.isArray(raw.points)
      ? raw.points
      : [raw.points];
    const points = rawPoints
      .filter((point) => point !== null && point !== undefined && typeof point !== 'object')
      .map((point) => inlineRichHtml(point))
      .filter(Boolean);

    if (!heading && !points.length) return;
    sections.push({ heading, kind: validNoteKind(raw.kind, points), points });
  });

  return { title: noteHeadingText(note.title), sections };
};

/** Legacy markdown note → the same structured shape, with the reader's rules. */
const noteFromLegacyText = (value) => {
  const sections = [];
  let title = '';
  let current = null;

  const flush = () => {
    if (current && current.points.length) sections.push(current);
    current = null;
  };

  const source = Array.isArray(value)
    ? value.map((item) => String(item ?? '')).join('\n')
    : typeof value === 'string'
      ? value
      : '';

  source.replace(/\r\n?/g, '\n').split('\n').forEach((rawLine) => {
    const stripped = rawLine.trim();
    if (!stripped) {
      flush();
      return;
    }

    const headingMatch = stripped.match(HEADING_ONLY_LINE);
    if (headingMatch || BOLD_ONLY_LINE.test(stripped)) {
      flush();
      const heading = noteHeadingText(stripped);
      if (!title && !sections.length) title = heading;
      else current = { heading, kind: 'bullets', points: [] };
      return;
    }

    const bullet = stripped.match(BULLET_LINE);
    const numbered = bullet ? null : stripped.match(NUMBERED_LINE);
    if (bullet || numbered) {
      const kind = numbered ? 'steps' : 'bullets';
      const item = inlineRichHtml(stripped.slice((bullet || numbered)[0].length));
      if (!current || current.kind !== kind) {
        flush();
        current = { heading: '', kind, points: [] };
      }
      if (item) current.points.push(item);
      return;
    }

    if (!current || current.kind !== 'paragraph') {
      flush();
      current = { heading: '', kind: 'paragraph', points: [] };
    }
    current.points.push(inlineRichHtml(stripped));
  });

  flush();
  return { title, sections };
};

/**
 * Whatever the payload holds for the board note → `{title, sections}`, where each
 * point is restricted rich HTML ready for `RichText` / `RichTextEditor`.
 */
export function normaliseNoteShape(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return normaliseStructuredNote(value);
  }
  return noteFromLegacyText(value);
}

/** The note as plain text, for copy builders and content checks. */
export function noteToPlainText(note) {
  const lines = [];
  if (note.title) lines.push(note.title);

  note.sections.forEach((section) => {
    if (section.heading) lines.push(section.heading);
    section.points.forEach((point, index) => {
      const marker = section.kind === 'steps' ? `${index + 1}. ` : '- ';
      lines.push(`${marker}${richHtmlToPlainText(point)}`);
    });
  });

  return lines.join('\n');
}
