"""
Restricted rich text for teacher edits on generated NaCCA documents.

Why a restricted model instead of raw HTML
------------------------------------------
A teacher polishing a generated lesson note in the browser needs the small set of
formatting affordances a word processor gives them — bold, italic, underline and
bullet/numbered lists — because that is exactly what they otherwise re-apply by
hand after pasting the sheet into Word.

Persisting whatever ``contentEditable`` produces would mean storing
attacker-controlled HTML in a school's teaching record and rendering it back with
``dangerouslySetInnerHTML``. So instead:

* every edit is reduced on the SERVER to the tag allowlist below, with **all**
  attributes stripped — no ``on*`` handler, ``style``, ``href`` or ``src`` can
  survive — and only that sanitized form is persisted;
* the reader maps those tags onto React elements directly, so nothing is ever
  handed to the browser as HTML.

The editable *surface* is a whitelist too. A teacher may rewrite the prose the AI
wrote; they may not touch ``curriculum_metadata``, the indicator code or the
document type. Those are the sheet's claims about NaCCA, and an edit must not be
able to turn a Basic 5 Science note into another indicator's record.
"""

import html
import json
import re

# Inline emphasis + list structure only: precisely what Word's Bold / Italic /
# Underline / Bullets / Numbering buttons emit.
ALLOWED_RICH_TAGS = frozenset({
    'b', 'strong', 'i', 'em', 'u', 'br', 'p', 'div', 'ul', 'ol', 'li',
})

VOID_RICH_TAGS = frozenset({'br'})

# Tags whose *content* is dropped, not merely the tag. The text inside them is
# not prose the teacher typed, so keeping it would print markup payload on the
# sheet as if it were lesson content.
DROPPED_WITH_CONTENT = frozenset({
    'script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template',
    'noscript', 'head', 'title', 'form', 'input', 'textarea', 'select',
    'button', 'link', 'meta',
})

TAG_PATTERN = re.compile(r'<\s*(/?)\s*([a-zA-Z][a-zA-Z0-9]*)([^>]*)>')
WHITESPACE_PATTERN = re.compile(r'[ \t\r\n\f\v]+')

# Bounds. A lesson note is a page of prose, not a manuscript: these caps exist so
# a runaway client cannot inflate the JSONField past anything a teacher could
# have typed, and so the printed sheet cannot be drowned by a paste accident.
MAX_EDIT_LENGTH = 4000
MAX_EDIT_FIELDS = 400
MAX_EDIT_LIST_ITEMS = 80
MAX_TAGS_PER_FIELD = 600


def _escape_text(chunk):
    """
    Decode entities (Word pastes arrive entity-heavy) then re-escape the three
    characters that would otherwise be re-read as markup by the reader.

    The entity pass happens first because `&nbsp;` decodes to a raw U+00A0 that
    the caller's normalisation (which ran on the pre-tokenised source) has not
    seen yet; left in place it reaches the sheet as an invisible oddity that
    breaks the printed line.
    """
    if not chunk:
        return ''
    decoded = html.unescape(chunk).replace('\u00a0', ' ').replace('\u200b', '')
    collapsed = WHITESPACE_PATTERN.sub(' ', decoded)
    return html.escape(collapsed, quote=False)


def sanitize_rich_html(value, *, max_length=MAX_EDIT_LENGTH):
    """
    Reduce ``value`` to the allowlisted rich-text subset and return it.

    Anything that is not a non-empty string (or string-castable) becomes ``''``.
    The result is always re-parseable by the reader: text nodes are
    entity-escaped and only bare, attribute-free allowlisted tags are emitted.
    """
    if value is None:
        return ''
    text = str(value)
    if not text:
        return ''
    # Word pastes are littered with these and they render as mojibake in print.
    text = text.replace('\u00a0', ' ').replace('\u200b', '')

    out = []
    tag_count = 0
    # Stack of dropped-with-content tags currently open. While non-empty, text is
    # discarded until the matching close tag arrives.
    skip_stack = []
    position = 0

    for match in TAG_PATTERN.finditer(text):
        chunk = text[position:match.start()]
        position = match.end()

        if not skip_stack:
            out.append(_escape_text(chunk))

        is_closing = bool(match.group(1))
        name = match.group(2).lower()

        if skip_stack:
            if name == skip_stack[-1]:
                if is_closing:
                    skip_stack.pop()
                else:
                    skip_stack.append(name)
            continue

        if name in DROPPED_WITH_CONTENT:
            if not is_closing:
                skip_stack.append(name)
            continue

        if name not in ALLOWED_RICH_TAGS:
            # Unwrap everything else (`span`, `font`, `table`...): the formatting
            # goes, the teacher's words stay.
            continue

        if tag_count >= MAX_TAGS_PER_FIELD:
            continue
        tag_count += 1

        if name in VOID_RICH_TAGS:
            if not is_closing:
                out.append('<br />')
            continue

        out.append('</{}>'.format(name) if is_closing else '<{}>'.format(name))

    tail = text[position:]
    if not skip_stack:
        out.append(_escape_text(tail))

    cleaned = ''.join(out).strip()
    cleaned = re.sub(r'\s+', ' ', cleaned)
    if len(cleaned) > max_length:
        cleaned = cleaned[:max_length]
        # Never persist a half-written tag (`<bo`) that the reader would escape
        # and print as literal text on the sheet.
        last_open = cleaned.rfind('<')
        if last_open > cleaned.rfind('>'):
            cleaned = cleaned[:last_open].rstrip()
    return cleaned



# ---------------------------------------------------------------------------
# Editable surface
# ---------------------------------------------------------------------------
# Every editable field, addressed as a dotted path. `[*]` matches a list index,
# so one entry covers a whole repeated block.
#
# Deliberately ABSENT: `curriculum_metadata` (the strand/indicator codes and
# descriptions the sheet attributes to NaCCA), `doc_type`, `plan_id`,
# `_ai_generated`, `_fallback_reason` and `notes_status`. Those are provenance and
# authority claims rather than prose: an edit must not be able to restate them, or
# the sheet would misreport what NaCCA says and what the engine did.
EDITABLE_SCALAR_PATHS = (
    'lesson_overview.topic',
    'lesson_overview.week',
    'lesson_overview.date',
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
    # Coverage mode: one entry of `exemplar_lessons` IS a lesson of its own, so it
    # carries the same editable narrative surface as the document's own `phases`.
    # `exemplar_index` and `exemplar` stay non-editable for the same reason
    # `curriculum_metadata` does: they are the sheet's claim about what NaCCA says,
    # re-stamped from the database by the coverage guard.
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
    'teaching_days[*].weekday',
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
)

EDITABLE_LIST_PATHS = (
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
    # Coverage mode: the per-lesson exercise/assessment/homework lists of each
    # exemplar lesson, for the same reason the document's own lists are editable.
    'exemplar_lessons[*].phases.class_exercises',
    'exemplar_lessons[*].phases.phase_3_reflection.formative_assessment_questions',
    'exemplar_lessons[*].phases.phase_3_reflection.homework_or_project',
    'teaching_days[*].phases.class_exercises',
    'teaching_days[*].phases.phase_3_reflection.formative_assessment_questions',
    'teaching_days[*].phases.phase_3_reflection.homework_or_project',
)

# The board note is a small document of its own: a title and sections, each with a
# heading, a kind (steps / bullets / paragraph) and points. It is edited as one
# object because a teacher may add or remove a whole section, and a per-leaf
# overlay could then not represent the result.
EDITABLE_NOTE_PATHS = (
    'phases.detailed_student_notes',
    # Each exemplar lesson has its own board note; it is edited as one object for
    # the same reason as the document's own note.
    'exemplar_lessons[*].phases.detailed_student_notes',
    'teaching_days[*].phases.detailed_student_notes',
)

# Deliberately NOT editable: `lesson_overview.performance_indicators`,
# `teaching_learning_materials` and `key_words` print as one joined prose line
# (`join('; ')` / `join(', ')`) rather than as the arrays they are stored as, so
# any scalar editor would round-trip them as different text and record an edit
# nobody made. They stay as generated until the sheet renders them item by item.

KIND_SCALAR = 'scalar'
KIND_LIST = 'list'
KIND_NOTE = 'note'

NOTE_KINDS = frozenset({'steps', 'bullets', 'paragraph'})
MAX_NOTE_SECTIONS = 40
TEACHING_WEEKDAYS = frozenset({
    'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
})


class RichTextEditError(ValueError):
    """The submitted edits payload cannot be interpreted at all."""


def _compile_template(template):
    """`a.b[*].c` → regex matching `a.b[12].c`."""
    parts = [re.escape(part) for part in template.split('[*]')]
    return re.compile(r'^' + r'\[\d{1,3}\]'.join(parts) + r'$')


_SCALAR_TEMPLATES = tuple(
    (template, _compile_template(template)) for template in EDITABLE_SCALAR_PATHS
)
_LIST_TEMPLATES = tuple(
    (template, _compile_template(template)) for template in EDITABLE_LIST_PATHS
)
_NOTE_TEMPLATES = tuple(
    (template, _compile_template(template)) for template in EDITABLE_NOTE_PATHS
)


def editable_path_templates():
    """Every accepted path template. Used by tests and for client parity."""
    return EDITABLE_SCALAR_PATHS + EDITABLE_LIST_PATHS + EDITABLE_NOTE_PATHS


def editable_field_kind(path):
    """
    ``'scalar'``, ``'list'``, ``'note'``, or ``None`` when the path is not editable.

    The kind is what the reader must expect back: a scalar is one sanitized string,
    a list is an array of sanitized strings that replaces the AI's array wholesale
    (so a teacher may add, remove or reorder items), and a note is a structured
    ``{title, sections}`` document replaced wholesale for the same reason.
    """
    if not isinstance(path, str):
        return None
    for _template, pattern in _NOTE_TEMPLATES:
        if pattern.match(path):
            return KIND_NOTE
    for _template, pattern in _SCALAR_TEMPLATES:
        if pattern.match(path):
            return KIND_SCALAR
    for _template, pattern in _LIST_TEMPLATES:
        if pattern.match(path):
            return KIND_LIST
    return None


def _path_segments(path):
    """
    `study_notes.sections[2].points` → ``['study_notes', 'sections', 2, 'points']``.

    Scanned by hand rather than with a finditer over segment-shaped tokens: those
    skip the dots between keys, so the positions never line up and every dotted
    path would look malformed. Anything that is not a key, an index, or a
    separator between them (``a[0]b``, ``a..b``, ``a.``) returns ``None``, so a
    malformed path can never be silently read as "no original value".
    """
    if not isinstance(path, str) or not path:
        return None

    segments = []
    expect_key = True
    position = 0
    length = len(path)

    while position < length:
        char = path[position]

        if char == '.':
            if expect_key:
                return None
            expect_key = True
            position += 1
            continue

        if char == '[':
            closing = path.find(']', position)
            if closing == -1:
                return None
            index = path[position + 1:closing]
            if not index.isdigit():
                return None
            segments.append(int(index))
            expect_key = False
            position = closing + 1
            continue

        if char == ']':
            return None

        # A bare key: only valid where a key is due, so `a[0]b` is rejected.
        if not expect_key:
            return None
        end = position
        while end < length and path[end] not in '.[]':
            end += 1
        segments.append(path[position:end])
        expect_key = False
        position = end

    if expect_key:
        return None
    return segments or None


def get_at_path(data, path):
    """Read a dotted/indexed path out of a plan payload; ``None`` if absent."""
    if not isinstance(data, dict):
        return None
    segments = _path_segments(path)
    if segments is None:
        return None
    current = data
    for segment in segments:
        if isinstance(segment, int):
            if not isinstance(current, (list, tuple)) or segment >= len(current):
                return None
            current = current[segment]
        else:
            if not isinstance(current, dict) or segment not in current:
                return None
            current = current[segment]
    return current


def _original_value(plan_data, path, kind):
    """
    The AI-written value at ``path``, in the same shape a client submits, so a
    submitted field can be compared against it and only real changes stored.
    """
    value = get_at_path(plan_data or {}, path)
    if kind == KIND_NOTE:
        return _original_note(plan_data, path)
    if kind == KIND_SCALAR:
        if isinstance(value, (list, tuple)):
            value = ' '.join(str(item) for item in value)
        return sanitize_rich_html(value) if value is not None else ''
    if isinstance(value, (list, tuple)):
        items = value
    elif value is None:
        items = []
    else:
        # Legacy payloads store this field as one newline-joined string.
        items = [value]
    return [sanitize_rich_html(item) for item in items]


def _sanitize_submitted(path, value, kind, rejected):
    """
    Shape-check one submitted value. ``None`` means "reject": numeric, boolean and
    nested values are not text a teacher typed, so they are reported rather than
    coerced into something the sheet would print.
    """
    if kind == KIND_SCALAR:
        if value is None or isinstance(value, (list, tuple, dict, bool)):
            rejected.append(path)
            return None
        return sanitize_rich_html(value)

    if isinstance(value, str):
        # A single string is a one-item list: that is how the editor submits a
        # field whose AI original was one paragraph, and how a list field that a
        # teacher emptied and retyped arrives.
        value = [value]
    if not isinstance(value, (list, tuple)):
        rejected.append(path)
        return None
    if len(value) > MAX_EDIT_LIST_ITEMS:
        rejected.append(path)
        return None

    items = []
    for item in value:
        if item is None or isinstance(item, (list, tuple, dict, bool)):
            rejected.append(path)
            return None
        items.append(sanitize_rich_html(item))
    return items


# ---------------------------------------------------------------------------
# The board note (`detailed_student_notes`)
# ---------------------------------------------------------------------------
# The prompt asks the engine for a structured note — a title and sections, each
# with a heading, a kind and points. Whatever actually comes back is normalised
# here, so the stored payload, the printed sheet and the editor all read one shape
# instead of three interpretations of a string.


def _inline_html(text):
    """
    Markdown inline marks → the restricted rich-text subset, on escaped text.

    Legacy AI text carries `**bold**` and `*italic*`; the kind carries the list
    formatting, so the marks inside a point are emphasis and nothing more.
    """
    if not text:
        return ''
    escaped = html.escape(str(text), quote=False)
    escaped = re.sub(r'\*\*([^*]+)\*\*', r'<b>\1</b>', escaped)
    escaped = re.sub(r'(^|[\s(])\*([^*\n]+)\*', r'\1<i>\2</i>', escaped)
    return escaped


def _note_heading_text(raw):
    """A heading, from either a markdown marker line or a plain field."""
    if isinstance(raw, str):
        text = re.sub(r'^\s*#{1,6}\s*', '', raw).strip()
        text = re.sub(r'^\s*\*\*([^*]+)\*\*\s*:?\s*$', r'\1', text).strip()
        text = text.rstrip(':').strip()
        return sanitize_rich_html(_inline_html(text))
    return ''


def _infer_note_kind(points):
    """
    The kind for a response that omitted it. `bullets` is the safe default:
    numbering a list of facts wrongly is worse than bulleting a procedure, and the
    prompt now supplies the kind anyway — inference only covers malformed input.
    """
    return 'bullets' if points else 'paragraph'


def _note_kind(value, points):
    if isinstance(value, str) and value.strip().lower() in NOTE_KINDS:
        return value.strip().lower()
    return _infer_note_kind(points)


def _normalise_structured_note(note):
    sections = []
    raw_sections = note.get('sections')
    if isinstance(raw_sections, list):
        for raw in raw_sections:
            if not isinstance(raw, dict):
                # A bare string where a section object was expected: keep the words.
                text = sanitize_rich_html(_inline_html(raw))
                if text:
                    sections.append({'heading': '', 'kind': 'paragraph', 'points': [text]})
                continue

            heading = _note_heading_text(raw.get('heading'))
            points = raw.get('points')
            if isinstance(points, str):
                points = [points]
            if not isinstance(points, (list, tuple)):
                points = []
            items = []
            for point in points:
                if point is None or isinstance(point, (list, tuple, dict, bool)):
                    continue
                cleaned = sanitize_rich_html(_inline_html(point))
                if cleaned:
                    items.append(cleaned)
            if not heading and not items:
                continue
            sections.append({
                'heading': heading,
                'kind': _note_kind(raw.get('kind'), items),
                'points': items[:MAX_EDIT_LIST_ITEMS],
            })
            if len(sections) >= MAX_NOTE_SECTIONS:
                break

    return {'title': _note_heading_text(note.get('title')), 'sections': sections}


def _normalise_text_note(value):
    """
    A legacy note — markdown in one string, the shape the engine returned before
    the prompt asked for structure. Parsed with the reader's own rules, so an old
    plan keeps printing exactly what it printed before.
    """
    if value is None:
        return {'title': '', 'sections': []}
    if isinstance(value, (list, tuple)):
        text = '\n'.join(str(item) for item in value)
    elif isinstance(value, str):
        text = value
    else:
        return {'title': '', 'sections': []}

    sections = []
    title = ''
    current = None

    def flush():
        nonlocal current
        if current and current['points']:
            sections.append(current)
        current = None

    for raw_line in text.replace('\r\n', '\n').split('\n'):
        stripped = raw_line.strip()
        if not stripped:
            flush()
            continue

        marker = re.match(r'^#{1,6}\s+(.*)$', stripped)
        bold_only = re.match(r'^\*\*[^*]+\*\*:?\s*$', stripped)
        if marker or bold_only:
            flush()
            heading = _note_heading_text(stripped)
            if not title and not sections:
                title = heading
            else:
                current = {'heading': heading, 'kind': 'bullets', 'points': []}
            continue

        bullet = re.match(r'^[-*•‣]\s+(.*)$', stripped)
        numbered = re.match(r'^\d+[.)]\s+(.*)$', stripped)
        if bullet or numbered:
            kind = 'steps' if numbered else 'bullets'
            if current is None or current['kind'] != kind:
                flush()
                current = {'heading': '', 'kind': kind, 'points': []}
            current['points'].append(
                sanitize_rich_html(_inline_html((bullet or numbered).group(1)))
            )
            continue

        if current is None or current['kind'] != 'paragraph':
            flush()
            current = {'heading': '', 'kind': 'paragraph', 'points': []}
        current['points'].append(sanitize_rich_html(_inline_html(stripped)))

    flush()
    return {'title': title, 'sections': sections}


def normalise_note_blocks(value):
    """
    Whatever the engine produced for the board note → the structured note shape.

    A structured response is validated and kept; a legacy string is parsed with the
    reader's own rules; anything unusable becomes an empty note, which the sheet
    already renders as "the teacher should develop the topic note from the
    activities above" rather than as a broken block.
    """
    if isinstance(value, dict):
        return _normalise_structured_note(value)
    return _normalise_text_note(value)


def _sanitize_note_value(value, rejected, path):
    """
    Shape-check and sanitise a submitted note. ``None`` means "reject": the note is
    one object, so a malformed section would otherwise be persisted as a broken
    document rather than reported.
    """
    if not isinstance(value, dict):
        rejected.append(path)
        return None

    raw_sections = value.get('sections')
    if raw_sections is None:
        raw_sections = []
    if not isinstance(raw_sections, (list, tuple)) or len(raw_sections) > MAX_NOTE_SECTIONS:
        rejected.append(path)
        return None

    sections = []
    for raw in raw_sections:
        if not isinstance(raw, dict):
            rejected.append(path)
            return None

        heading = sanitize_rich_html(raw.get('heading'))
        kind = raw.get('kind')
        kind = kind.strip().lower() if isinstance(kind, str) else ''
        if kind not in NOTE_KINDS:
            rejected.append(path)
            return None

        points = raw.get('points')
        if isinstance(points, str):
            points = [points]
        if not isinstance(points, (list, tuple)) or len(points) > MAX_EDIT_LIST_ITEMS:
            rejected.append(path)
            return None

        items = []
        for point in points:
            if point is None or isinstance(point, (list, tuple, dict, bool)):
                rejected.append(path)
                return None
            items.append(sanitize_rich_html(point))
        sections.append({'heading': heading, 'kind': kind, 'points': items})

    return {'title': sanitize_rich_html(value.get('title')), 'sections': sections}


def _original_note(plan_data, path):
    """The engine's note, in the same shape a client submits and sanitised."""
    original = normalise_note_blocks(get_at_path(plan_data or {}, path))
    return _sanitize_note_value(original, [], path) or {'title': '', 'sections': []}


def note_to_text(value):
    """
    The note as plain text, whatever shape it is in.

    Used by the honesty guard's substring checks: those ask "does the note contain
    a verbatim NaCCA exemplar?", which only means anything when a structured note
    has been flattened to the words a learner would read. Inline tags are dropped
    so `<b>` never breaks a match.
    """
    if isinstance(value, dict):
        parts = []

        def add(text):
            if isinstance(text, str) and text.strip():
                clean = re.sub(r'</?(?:b|strong|i|em|u)>', '', text).strip()
                if clean:
                    parts.append(clean)

        add(value.get('title'))
        raw_sections = value.get('sections')
        if isinstance(raw_sections, list):
            for section in raw_sections:
                if not isinstance(section, dict):
                    add(section)
                    continue
                add(section.get('heading'))
                points = section.get('points')
                if isinstance(points, str):
                    points = [points]
                for point in points or []:
                    add(point)
        return '\n'.join(parts)

    if isinstance(value, list):
        return '\n'.join(str(line) for line in value if str(line).strip())
    return str(value or '').strip()


def _comparable(kind, value):
    """
    A comparison form that is insensitive to how a list was *stored*.

    ``phases.detailed_student_notes`` was one newline-joined string in older
    payloads and is an array now. Comparing the two shapes item-by-item would
    make a teacher's untouched field look edited — and the sheet would then claim
    an edit that never happened — so the wording is what gets compared, not the
    line breaks.
    """
    if kind == KIND_NOTE:
        return json.dumps(value, sort_keys=True)
    if kind == KIND_SCALAR:
        return value
    if isinstance(value, str):
        value = [value]
    if not isinstance(value, (list, tuple)):
        return value
    return ' '.join(str(item).strip() for item in value if str(item).strip())


def _sanitize_custom_document_html(raw_html):
    """Sanitize full-document HTML from the rich document editor while keeping table/layout markup."""
    if not isinstance(raw_html, str):
        return None
    cleaned = raw_html.strip()
    if not cleaned:
        return None
    if len(cleaned) > 500_000:
        raise RichTextEditError('Custom document HTML exceeds the maximum allowed size.')
    cleaned = re.sub(
        r'<\s*(script|style|iframe|object|embed|form|input|textarea|select|button|link|meta)\b[^>]*>[\s\S]*?<\s*/\s*\1\s*>',
        '',
        cleaned,
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(r'<\s*(script|style|iframe|object|embed|link|meta)\b[^>]*/?\s*>', '', cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r'\s+on[a-z]+\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+)', '', cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r'javascript\s*:', '', cleaned, flags=re.IGNORECASE)
    return cleaned


def sanitize_edits(raw_edits, *, plan_data=None, replace=True, existing=None):
    """
    Validate, sanitize and de-duplicate a submitted ``edits`` map.

    Returns ``(edits, rejected)``:

    * ``edits`` — ``{path: sanitized value}`` for the fields whose submitted value
      genuinely differs from the AI-written text. Storing only the differences
      keeps ``plan_data['edits']`` meaning "what the teacher changed", which is
      what the printed provenance line reports, and means an untouched field can
      never drift from the engine's output.
    * ``rejected`` — paths that are not editable or not well-formed. The view
      surfaces these, so a stale client cannot appear to save successfully while
      silently dropping content.

    Unknown paths are rejected rather than ignored: accepting them would persist
    arbitrary keys into a school's teaching record.
    """
    if raw_edits is None:
        raw_edits = {}
    if not isinstance(raw_edits, dict):
        raise RichTextEditError('The edits payload must be an object of field paths.')
    if len(raw_edits) > MAX_EDIT_FIELDS:
        raise RichTextEditError(
            'Too many edited fields ({}) — the limit is {}.'.format(
                len(raw_edits), MAX_EDIT_FIELDS
            )
        )

    sanitized = {}
    rejected = []
    for path, value in raw_edits.items():
        if path == 'custom_document_html':
            cleaned_doc = _sanitize_custom_document_html(value)
            if cleaned_doc is None:
                continue
            sanitized[path] = cleaned_doc
            continue
        kind = editable_field_kind(path)
        if kind is None or _path_segments(path) is None:
            rejected.append(path)
            continue
        if kind == KIND_LIST and isinstance(get_at_path(plan_data, path), dict):
            # A structured note lives at this path now; coercing it into a legacy
            # string field would overwrite the document with escaped JSON text.
            rejected.append(path)
            continue
        if kind == KIND_NOTE:
            cleaned = _sanitize_note_value(value, rejected, path)
        else:
            cleaned = _sanitize_submitted(path, value, kind, rejected)
        if cleaned is None:
            continue
        if kind == KIND_LIST and path.endswith('.performance_indicators') and len(cleaned) > 5:
            rejected.append(path)
            continue
        if path == 'lesson_overview.session_count':
            available_days = len((plan_data or {}).get('teaching_days') or [])
            try:
                session_count = int(cleaned)
            except (TypeError, ValueError):
                rejected.append(path)
                continue
            if not 1 <= session_count <= min(5, available_days):
                rejected.append(path)
                continue
        elif re.fullmatch(r'teaching_days\[\d{1,3}\]\.weekday', path):
            if cleaned not in TEACHING_WEEKDAYS and cleaned != '':
                rejected.append(path)
                continue
        if _comparable(kind, cleaned) == _comparable(
            kind, _original_value(plan_data, path, kind)
        ):
            # Identical to the engine's text: not an edit, so not stored.
            continue
        sanitized[path] = cleaned

    if not replace and isinstance(existing, dict) and existing:
        # A merge keeps fields the client did not send (e.g. a targeted fix).
        # Carried fields are re-checked against the whitelist too, so a row that
        # predates a narrowing of the editable surface cannot be laundered
        # forward by the next save.
        carried = {
            path: value
            for path, value in existing.items()
            if editable_field_kind(path) is not None
        }
        carried.update(sanitized)
        sanitized = carried

    return sanitized, rejected
