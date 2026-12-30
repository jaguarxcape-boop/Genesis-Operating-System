"""
Incremental parser and canonical JSON compiler for Delimiter-Framed Streaming
Markdown study notes (``<!-- block:<kind> [title="..."] -->``).

Zero Django/network dependencies so it can be unit-tested cleanly and reused
across streaming views.

Key guarantees:
1. Strict ``<!--`` prefix lookback buffering: math expressions like ``$x < 5$``
   and inline HTML like ``<b>`` flush immediately without stalling the stream.
2. Anti-deadlock cap: any unclosed ``<!--`` exceeding 120 characters or hitting
   a newline is flushed immediately as plain text.
3. Discards conversational preamble before the first ``<!-- block:... -->``.
4. Compiles finished streams into the exact canonical ``study_notes`` JSON
   shape consumed by ``GeneratedLessonPlan.plan_data`` and
   ``studyNotesAdapter.js``, with a ``## Heading`` fallback when a model omits
   HTML comment markers.
"""

from __future__ import annotations

import re

MARKER_PREFIX = '<!--'
MAX_MARKER_LOOKAHEAD = 120

BLOCK_MARKER_RE = re.compile(
    r'^<!--\s*block:([a-z_]+)(?:\s+title="([^"]*)")?\s*-->$',
    re.IGNORECASE,
)
VALID_BLOCK_KINDS = frozenset({
    'topic',
    'overview',
    'concept',
    'misconceptions',
    'example',
    'activity',
    'keywords',
    'summary',
})

BULLET_PREFIX_RE = re.compile(r'^(?:[-*•])\s+')
NUMBERED_STEP_RE = re.compile(r'^(?:step\s*\d+|\d+)\s*[:.)]\s*', re.IGNORECASE)
QUESTION_LABEL_RE = re.compile(r'^(?:\*\*|__)?question\s*:(?:\*\*|__)?\s*', re.IGNORECASE)
STEPS_LABEL_RE = re.compile(r'^(?:\*\*|__)?steps\s*:(?:\*\*|__)?\s*$', re.IGNORECASE)
ANSWER_LABEL_RE = re.compile(r'^(?:\*\*|__)?(?:final\s+)?answer\s*:(?:\*\*|__)?\s*', re.IGNORECASE)
L1_BEFORE_COLON_RE = re.compile(r'^(.*?)\s*\(\s*L1\s*:\s*([^)]+)\)\s*$', re.IGNORECASE)
L1_AFTER_MEANING_RE = re.compile(r'^(.*?)\s*\(\s*L1\s*:\s*([^)]+)\)\s*\.?\s*$', re.IGNORECASE)
HEADING_SPLIT_RE = re.compile(r'^##\s+(.+?)\s*$', re.MULTILINE)
SECTION_SLOT_ID_RE = re.compile(r'^section:(\d+)$', re.IGNORECASE)
EXAMPLE_SLOT_ID_RE = re.compile(r'^example:(\d+)$', re.IGNORECASE)


def _collapse_blank_lines(text: str) -> str:
    lines = [line.rstrip() for line in text.replace('\r\n', '\n').replace('\r', '\n').split('\n')]
    # Trim leading/trailing blank lines
    while lines and not lines[0].strip():
        lines.pop(0)
    while lines and not lines[-1].strip():
        lines.pop()
    collapsed = []
    blank_seen = False
    for line in lines:
        if not line.strip():
            if not blank_seen:
                collapsed.append('')
            blank_seen = True
        else:
            collapsed.append(line)
            blank_seen = False
    return '\n'.join(collapsed).strip()


def _parse_bullet_lines(text: str) -> list[str]:
    points: list[str] = []
    for raw_line in text.replace('\r\n', '\n').replace('\r', '\n').split('\n'):
        line = raw_line.strip()
        if not line:
            continue
        cleaned = BULLET_PREFIX_RE.sub('', line).strip()
        if cleaned:
            points.append(cleaned)
    return points


def _parse_concept_points(text: str) -> list[str]:
    points: list[str] = []
    for raw_line in text.replace('\r\n', '\n').replace('\r', '\n').split('\n'):
        line = raw_line.strip()
        if not line:
            continue
        # Keep Markdown pipe table rows intact so studyNotesAdapter.parsePipeTable detects them.
        if line.startswith('|') and line.endswith('|'):
            points.append(line)
            continue
        cleaned = BULLET_PREFIX_RE.sub('', line).strip()
        if cleaned:
            points.append(cleaned)
    return points


def _parse_keywords(text: str) -> list[dict]:
    items: list[dict] = []
    for line in _parse_bullet_lines(text):
        colon_idx = line.find(':')
        if colon_idx <= 0:
            items.append({'term': line, 'meaning': ''})
            continue
        # Guard against colons inside "(L1: Asante Twi):" appearing before the real separator.
        l1_term_match = re.match(r'^(.*?)\s*\(\s*L1\s*:\s*([^)]+)\)\s*:\s*(.*)$', line, re.IGNORECASE)
        if l1_term_match:
            term = l1_term_match.group(1).strip()
            l1 = l1_term_match.group(2).strip()
            meaning = l1_term_match.group(3).strip()
            entry = {'term': term, 'meaning': meaning}
            if l1:
                entry['l1'] = l1
            items.append(entry)
            continue

        term = line[:colon_idx].strip()
        meaning = line[colon_idx + 1:].strip()
        l1 = ''
        l1_match = L1_AFTER_MEANING_RE.match(meaning)
        if l1_match:
            meaning = l1_match.group(1).strip()
            l1 = l1_match.group(2).strip()
        entry = {'term': term, 'meaning': meaning}
        if l1:
            entry['l1'] = l1
        items.append(entry)
    return items


def _normalize_worked_example(text: str) -> str:
    cleaned = _collapse_blank_lines(text)
    if not cleaned:
        return ''
    question_lines: list[str] = []
    steps: list[str] = []
    answer_lines: list[str] = []
    mode = 'question'

    for raw_line in cleaned.split('\n'):
        line = raw_line.strip()
        if not line:
            continue
        if ANSWER_LABEL_RE.match(line):
            mode = 'answer'
            rest = ANSWER_LABEL_RE.sub('', line).strip()
            if rest:
                answer_lines.append(rest)
            continue
        if STEPS_LABEL_RE.match(line):
            mode = 'steps'
            continue
        if QUESTION_LABEL_RE.match(line):
            mode = 'question'
            rest = QUESTION_LABEL_RE.sub('', line).strip()
            if rest:
                question_lines.append(rest)
            continue

        if mode == 'answer':
            answer_lines.append(line)
        elif mode == 'steps' or NUMBERED_STEP_RE.match(line):
            mode = 'steps'
            step_text = NUMBERED_STEP_RE.sub('', line).strip()
            if step_text:
                steps.append(step_text)
        else:
            question_lines.append(line)

    parts: list[str] = []
    if question_lines:
        parts.append(' '.join(question_lines))
    for idx, step in enumerate(steps, start=1):
        parts.append(f'Step {idx}: {step}')
    if answer_lines:
        parts.append(f"Answer: {' '.join(answer_lines)}")
    return '\n'.join(parts) if parts else cleaned


class StudyNotesStreamParser:
    """
    Incremental state machine turning streamed Markdown chunks with
    ``<!-- block:<kind> [title="..."] -->`` delimiters into SSE block events
    and a compiled canonical ``study_notes`` dictionary.
    """

    def __init__(self) -> None:
        self._buf = ''
        self._preamble = ''
        self._raw_parts: list[str] = []
        self.saw_marker = False
        self.used_heading_fallback = False
        self.blocks: list[dict] = []
        self._active_block: dict | None = None
        self._section_count = 0
        self._example_count = 0

    def _allocate_slot_id(self, kind: str) -> str:
        if kind in ('concept', 'misconceptions'):
            slot_id = f'section:{self._section_count}'
            self._section_count += 1
            return slot_id
        if kind == 'example':
            slot_id = f'example:{self._example_count}'
            self._example_count += 1
            return slot_id
        return kind

    def seed_existing_blocks(self, blocks: list[dict]) -> None:
        """
        Pre-populate the parser with previously streamed blocks so an
        interrupted study-notes SSE stream can resume seamlessly mid-stream.

        Restores ``section:<n>`` and ``example:<n>`` counters to avoid
        ``slot_id`` collisions, and sets the last block as active when
        ``closed`` is False so leading continuation tokens emit ``delta``
        events under that existing ``slot_id``.
        """
        if not blocks:
            return
        self._buf = ''
        self._preamble = ''
        self.blocks = []
        self._active_block = None
        self._section_count = 0
        self._example_count = 0
        self.saw_marker = True
        self.used_heading_fallback = False

        section_seen = 0
        example_seen = 0
        last_closed = True

        for raw in blocks:
            if not isinstance(raw, dict):
                raise ValueError('Each seeded block must be an object.')
            kind = str(raw.get('kind') or '').strip().lower()
            if kind not in VALID_BLOCK_KINDS:
                raise ValueError(f"Unsupported study notes block kind '{kind}'.")
            title = str(raw.get('title') or '').strip()
            text = str(raw.get('text') or '')
            raw_slot_id = str(raw.get('slot_id') or '').strip()

            if kind in ('concept', 'misconceptions'):
                section_seen += 1
                if raw_slot_id:
                    slot_id = raw_slot_id
                    match = SECTION_SLOT_ID_RE.match(slot_id)
                    if match:
                        self._section_count = max(self._section_count, int(match.group(1)) + 1)
                    self._section_count = max(self._section_count, section_seen)
                else:
                    slot_id = self._allocate_slot_id(kind)
            elif kind == 'example':
                example_seen += 1
                if raw_slot_id:
                    slot_id = raw_slot_id
                    match = EXAMPLE_SLOT_ID_RE.match(slot_id)
                    if match:
                        self._example_count = max(self._example_count, int(match.group(1)) + 1)
                    self._example_count = max(self._example_count, example_seen)
                else:
                    slot_id = self._allocate_slot_id(kind)
            else:
                slot_id = raw_slot_id or kind

            block = {
                'slot_id': slot_id,
                'kind': kind,
                'title': title,
                'parts': [text] if text else [],
            }
            self.blocks.append(block)
            last_closed = bool(raw.get('closed', True))

        if self.blocks and not last_closed:
            self._active_block = self.blocks[-1]

    def _emit_text(self, text: str, events: list[dict]) -> None:
        if not text:
            return
        if not self.saw_marker:
            self._preamble += text
            return
        if self._active_block is None:
            return
        self._active_block['parts'].append(text)
        events.append({
            'event': 'delta',
            'slot_id': self._active_block['slot_id'],
            'text': text,
        })

    def _open_block(self, kind: str, title: str, events: list[dict]) -> None:
        if self._active_block is not None:
            events.append({
                'event': 'block_end',
                'slot_id': self._active_block['slot_id'],
            })
        self.saw_marker = True
        slot_id = self._allocate_slot_id(kind)
        block = {
            'slot_id': slot_id,
            'kind': kind,
            'title': title.strip(),
            'parts': [],
        }
        self.blocks.append(block)
        self._active_block = block
        events.append({
            'event': 'block_start',
            'slot_id': slot_id,
            'kind': kind,
            'title': block['title'],
        })

    def _drain(self, events: list[dict], *, final: bool = False) -> None:
        buf = self._buf
        pos = 0
        length = len(buf)

        while pos < length:
            lt_idx = buf.find('<', pos)
            if lt_idx == -1:
                self._emit_text(buf[pos:], events)
                pos = length
                break

            if lt_idx > pos:
                self._emit_text(buf[pos:lt_idx], events)
                pos = lt_idx

            remaining = buf[pos:]

            # Strict prefix check for "<!--" so "$x < 5$" and "<b>" flush immediately.
            if len(remaining) < len(MARKER_PREFIX):
                if MARKER_PREFIX.startswith(remaining):
                    if final:
                        self._emit_text(remaining, events)
                        pos = length
                    break
                # Next char breaks "<!--" prefix; flush '<' immediately.
                self._emit_text('<', events)
                pos += 1
                continue

            if not remaining.startswith(MARKER_PREFIX):
                self._emit_text('<', events)
                pos += 1
                continue

            # Candidate starts with "<!--". Look for "-->" on the same line within cap.
            after_open = remaining[len(MARKER_PREFIX):]
            close_idx = after_open.find('-->')
            nl_idx = after_open.find('\n')

            if close_idx != -1 and (nl_idx == -1 or close_idx < nl_idx) and close_idx <= MAX_MARKER_LOOKAHEAD:
                full_comment = remaining[:len(MARKER_PREFIX) + close_idx + 3]
                match = BLOCK_MARKER_RE.match(full_comment)
                if match and match.group(1).lower() in VALID_BLOCK_KINDS:
                    kind = match.group(1).lower()
                    title = match.group(2) or ''
                    self._open_block(kind, title, events)
                else:
                    # Non-block comment (or unknown block kind): keep normal text harmlessly ignored
                    # unless it was never a marker inside an active block.
                    self._emit_text(full_comment, events)
                pos += len(full_comment)
                continue

            # Anti-deadlock guard: flush "<!--" immediately on newline or excessive length (or EOF).
            if nl_idx != -1 or len(after_open) > MAX_MARKER_LOOKAHEAD or final:
                self._emit_text(MARKER_PREFIX, events)
                pos += len(MARKER_PREFIX)
                continue

            # Still a valid, short, single-line candidate waiting for more bytes.
            break

        self._buf = buf[pos:]

    def feed(self, chunk: str) -> list[dict]:
        """Consume a streamed text chunk and return ordered block events."""
        if not chunk:
            return []
        self._raw_parts.append(chunk)
        self._buf += chunk
        events: list[dict] = []
        self._drain(events, final=False)
        return events

    def finish(self) -> list[dict]:
        """Flush any buffered tail text and close the active block."""
        events: list[dict] = []
        self._drain(events, final=True)
        if self._active_block is not None:
            events.append({
                'event': 'block_end',
                'slot_id': self._active_block['slot_id'],
            })
            self._active_block = None
        return events

    def _compile_heading_fallback(self, raw_text: str, fallback_topic: str) -> dict:
        self.used_heading_fallback = True
        normalized = raw_text.replace('\r\n', '\n').replace('\r', '\n')
        matches = list(HEADING_SPLIT_RE.finditer(normalized))

        topic = fallback_topic
        introduction = ''
        sections: list[dict] = []
        examples: list[str] = []
        activity = ''
        key_words: list[dict] = []
        summary = ''

        for idx, match in enumerate(matches):
            heading = match.group(1).strip()
            body_start = match.end()
            body_end = matches[idx + 1].start() if idx + 1 < len(matches) else len(normalized)
            body = _collapse_blank_lines(normalized[body_start:body_end])
            lower = heading.lower()

            if lower in ('overview', 'introduction', 'big picture'):
                introduction = body
            elif 'summary' in lower or 'takeaway' in lower:
                summary = body
            elif 'activity' in lower:
                activity = body
            elif 'key word' in lower or 'key term' in lower or 'glossary' in lower or 'vocabulary' in lower:
                key_words.extend(_parse_keywords(body))
            elif 'worked example' in lower or lower == 'examples' or lower.startswith('example '):
                # Split multiple examples if separated by blank lines starting with Question:
                chunks = re.split(r'\n(?=(?:\*\*|__)?question\s*:)', body, flags=re.IGNORECASE)
                for chunk in chunks:
                    norm = _normalize_worked_example(chunk)
                    if norm:
                        examples.append(norm)
            elif 'misconception' in lower or 'mix-up' in lower or 'common mistake' in lower:
                sections.append({
                    'heading': heading,
                    'points': _parse_bullet_lines(body),
                })
            else:
                points = _parse_concept_points(body)
                if points:
                    sections.append({
                        'heading': heading,
                        'points': points,
                    })

        if not matches and normalized.strip():
            introduction = _collapse_blank_lines(normalized)

        return {
            'topic': topic,
            'introduction': introduction,
            'sections': sections,
            'examples': examples,
            'activity': activity,
            'key_words': key_words,
            'summary': summary,
            'review_questions': [],
        }

    def to_canonical_study_notes(self, fallback_topic: str = '') -> dict:
        """
        Compile accumulated blocks into the exact canonical ``study_notes`` JSON
        contract consumed by ``GeneratedLessonPlan.plan_data`` and
        ``studyNotesAdapter.js``.
        """
        if not self.saw_marker:
            raw_text = ''.join(self._raw_parts)
            return self._compile_heading_fallback(raw_text, fallback_topic)

        topic = ''
        introduction = ''
        sections: list[dict] = []
        examples: list[str] = []
        activity = ''
        key_words: list[dict] = []
        summary = ''

        for block in self.blocks:
            kind = block['kind']
            title = block['title']
            raw_body = ''.join(block['parts'])
            body = _collapse_blank_lines(raw_body)
            if not body:
                continue

            if kind == 'topic':
                topic = body.split('\n', 1)[0].strip()
            elif kind == 'overview':
                introduction = body if not introduction else f'{introduction}\n\n{body}'
            elif kind == 'concept':
                points = _parse_concept_points(body)
                if points:
                    sections.append({
                        'heading': title or 'Core Concept',
                        'points': points,
                    })
            elif kind == 'misconceptions':
                points = _parse_bullet_lines(body)
                if points:
                    sections.append({
                        'heading': title or 'Common Misconceptions',
                        'points': points,
                    })
            elif kind == 'example':
                norm = _normalize_worked_example(body)
                if norm:
                    examples.append(norm)
            elif kind == 'activity':
                activity = body if not activity else f'{activity}\n\n{body}'
            elif kind == 'keywords':
                key_words.extend(_parse_keywords(body))
            elif kind == 'summary':
                summary = body if not summary else f'{summary}\n\n{body}'

        return {
            'topic': topic or fallback_topic,
            'introduction': introduction,
            'sections': sections,
            'examples': examples,
            'activity': activity,
            'key_words': key_words,
            'summary': summary,
            'review_questions': [],
        }
