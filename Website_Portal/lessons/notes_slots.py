"""
Canonical Named-Slot engine for the Dual-Mode NaCCA Study Notes Copilot.

Zero Django/network dependencies so it can be unit-tested cleanly.

Guarantees:
1. ``build_skeleton_index(study_notes)`` produces a compact (~200-300 token)
   read-only outline so the LLM knows the entire study note structure without
   re-sending the full 2,000-word note body.
2. ``apply_slot_patch(study_notes, slot_id, new_value)`` mutates ONLY the
   targeted slot, leaving every untouched section/example/keyword byte-identical,
   and returns a compact slot-level ``undo_record``.
3. ``apply_undo_record(study_notes, undo_record)`` deterministically restores
   the exact pre-patch slot state.
4. ``compile_slot_markdown(...)`` reuses the Milestone 1 Markdown/LaTeX/L1
   compilers from ``lessons.notes_stream_parser`` so streamed patches stay
   100% schema-compatible with ``studyNotesAdapter.js`` and exports.
5. ``SlotPatchStreamParser`` incrementally parses ``<!-- block:reply -->`` and
   ``<!-- block:patch -->`` with strict ``<!--`` prefix lookback so math ``<``
   expressions never stall streaming.
"""

from __future__ import annotations

import copy
import re
import time
import uuid
from typing import Any

from .notes_stream_parser import (
    MARKER_PREFIX,
    MAX_MARKER_LOOKAHEAD,
    _collapse_blank_lines,
    _normalize_worked_example,
    _parse_bullet_lines,
    _parse_concept_points,
    _parse_keywords,
)

MAX_STORED_CHAT_TURNS = 8
MAX_STORED_UNDO_ENTRIES = 3
MAX_LEDGER_TURNS = 4

SINGLE_SLOTS = frozenset({'overview', 'activity', 'keywords', 'summary', 'review_questions'})
SECTION_SLOT_RE = re.compile(r'^section:(\d+)$')
EXAMPLE_SLOT_RE = re.compile(r'^example:(\d+)$')
HEADING_LINE_RE = re.compile(r'^(?:#{1,4}\s+|(?:\*\*|__)?heading\s*:(?:\*\*|__)?\s*)(.+)$', re.IGNORECASE)
PATCH_BLOCK_MARKER_RE = re.compile(r'^<!--\s*block:(reply|patch)\s*-->$', re.IGNORECASE)


def _preview(text: Any, limit: int = 130) -> str:
    clean = re.sub(r'\s+', ' ', str(text or '')).strip()
    if len(clean) <= limit:
        return clean
    return f"{clean[: limit - 1].rstrip()}…"


def build_skeleton_index(study_notes: dict) -> dict:
    """Build a compact read-only outline of every addressable slot."""
    notes = study_notes if isinstance(study_notes, dict) else {}
    slots: list[dict] = []

    intro = str(notes.get('introduction') or '').strip()
    if intro:
        slots.append({
            'slot_id': 'overview',
            'kind': 'overview',
            'label': 'Overview',
            'preview': _preview(intro, 140),
        })

    sections = notes.get('sections') if isinstance(notes.get('sections'), list) else []
    for idx, sec in enumerate(sections):
        if not isinstance(sec, dict):
            continue
        heading = str(sec.get('heading') or f'Section {idx + 1}').strip()
        points = sec.get('points') if isinstance(sec.get('points'), list) else []
        first_pt = str(points[0]) if points else ''
        slots.append({
            'slot_id': f'section:{idx}',
            'kind': 'misconceptions' if 'misconception' in heading.lower() else 'concept',
            'label': heading,
            'point_count': len(points),
            'preview': _preview(first_pt, 120),
        })

    examples = notes.get('examples') if isinstance(notes.get('examples'), list) else []
    for idx, ex in enumerate(examples):
        first_line = str(ex or '').strip().split('\n', 1)[0]
        slots.append({
            'slot_id': f'example:{idx}',
            'kind': 'example',
            'label': f'Example {idx + 1}',
            'preview': _preview(first_line, 120),
        })

    activity = str(notes.get('activity') or '').strip()
    if activity:
        slots.append({
            'slot_id': 'activity',
            'kind': 'activity',
            'label': 'Try This Activity',
            'preview': _preview(activity, 120),
        })

    key_words = notes.get('key_words') if isinstance(notes.get('key_words'), list) else []
    if key_words:
        terms = [
            str(kw.get('term') if isinstance(kw, dict) else kw).split(':', 1)[0].strip()
            for kw in key_words[:6]
        ]
        slots.append({
            'slot_id': 'keywords',
            'kind': 'keywords',
            'label': 'Key Terms',
            'count': len(key_words),
            'preview': _preview(', '.join(t for t in terms if t), 120),
        })

    summary = str(notes.get('summary') or '').strip()
    if summary:
        slots.append({
            'slot_id': 'summary',
            'kind': 'summary',
            'label': 'Summary',
            'preview': _preview(summary, 140),
        })

    return {
        'topic': str(notes.get('topic') or '').strip(),
        'slots': slots,
    }


def extract_slot_payload(study_notes: dict, slot_id: str) -> tuple[str, Any]:
    """Return ``(human_label, current_slot_value)`` for an addressable ``slot_id``."""
    notes = study_notes if isinstance(study_notes, dict) else {}
    sid = str(slot_id or '').strip().lower()

    if sid == 'overview':
        return 'Overview', str(notes.get('introduction') or '')
    if sid == 'activity':
        return 'Try This Activity', str(notes.get('activity') or '')
    if sid == 'keywords':
        kw = notes.get('key_words') if isinstance(notes.get('key_words'), list) else []
        return 'Key Terms', copy.deepcopy(kw)
    if sid == 'summary':
        return 'Summary', str(notes.get('summary') or '')
    if sid == 'review_questions':
        rq = notes.get('review_questions') if isinstance(notes.get('review_questions'), list) else []
        return 'Class Exercise', copy.deepcopy(rq)
    if sid == 'examples:append':
        examples = notes.get('examples') if isinstance(notes.get('examples'), list) else []
        return f'Example {len(examples) + 1}', ''

    sec_m = SECTION_SLOT_RE.match(sid)
    if sec_m:
        idx = int(sec_m.group(1))
        sections = notes.get('sections') if isinstance(notes.get('sections'), list) else []
        if 0 <= idx < len(sections) and isinstance(sections[idx], dict):
            sec = sections[idx]
            label = str(sec.get('heading') or f'Section {idx + 1}').strip()
            return label, copy.deepcopy(sec)
        raise ValueError(f"Section slot '{slot_id}' is out of range.")

    ex_m = EXAMPLE_SLOT_RE.match(sid)
    if ex_m:
        idx = int(ex_m.group(1))
        examples = notes.get('examples') if isinstance(notes.get('examples'), list) else []
        if 0 <= idx < len(examples):
            return f'Example {idx + 1}', str(examples[idx] or '')
        raise ValueError(f"Example slot '{slot_id}' is out of range.")

    raise ValueError(f"Unknown slot_id '{slot_id}'.")


def apply_slot_patch(
    study_notes: dict,
    slot_id: str,
    new_value: Any,
    *,
    label_override: str = '',
) -> tuple[dict, dict]:
    """
    Apply a single-slot update to ``study_notes``, guaranteeing every untouched
    slot remains byte-identical. Returns ``(updated_notes, undo_record)``.
    """
    notes = study_notes if isinstance(study_notes, dict) else {}
    sid = str(slot_id or '').strip().lower()
    slot_label, previous_value = extract_slot_payload(notes, sid)
    updated = dict(notes)

    undo_record: dict[str, Any] = {
        'id': f"undo-{int(time.time() * 1000)}-{uuid.uuid4().hex[:6]}",
        'slot_id': sid,
        'slot_label': label_override or slot_label,
        'previous_value': previous_value,
        'created_at': int(time.time() * 1000),
    }

    if sid == 'overview':
        updated['introduction'] = str(new_value or '').strip()
    elif sid == 'activity':
        updated['activity'] = str(new_value or '').strip()
    elif sid == 'keywords':
        if not isinstance(new_value, list):
            raise ValueError('keywords patch must be a list')
        updated['key_words'] = copy.deepcopy(new_value)
    elif sid == 'summary':
        updated['summary'] = str(new_value or '').strip()
    elif sid == 'review_questions':
        if not isinstance(new_value, list):
            raise ValueError('review_questions patch must be a list')
        updated['review_questions'] = [str(q).strip() for q in new_value if str(q).strip()]
    elif sid == 'examples:append':
        examples = list(notes.get('examples') or [])
        appended_index = len(examples)
        examples.append(str(new_value or '').strip())
        updated['examples'] = examples
        undo_record['previous_value'] = {'appended_index': appended_index}
    else:
        sec_m = SECTION_SLOT_RE.match(sid)
        if sec_m:
            idx = int(sec_m.group(1))
            sections = list(notes.get('sections') or [])
            if not isinstance(new_value, dict):
                raise ValueError('section patch must be a dict with heading and points')
            sections[idx] = {
                'heading': str(new_value.get('heading') or slot_label).strip(),
                'points': [str(p).strip() for p in (new_value.get('points') or []) if str(p).strip()],
            }
            updated['sections'] = sections
            undo_record['slot_label'] = sections[idx]['heading']
        else:
            ex_m = EXAMPLE_SLOT_RE.match(sid)
            if ex_m:
                idx = int(ex_m.group(1))
                examples = list(notes.get('examples') or [])
                examples[idx] = str(new_value or '').strip()
                updated['examples'] = examples
            else:
                raise ValueError(f"Unsupported slot_id '{slot_id}'.")

    # Drop stale structured_blocks overlay so studyNotesAdapter reads updated fields cleanly
    if 'structured_blocks' in updated:
        updated.pop('structured_blocks', None)

    return updated, undo_record


def apply_undo_record(study_notes: dict, undo_record: dict) -> dict:
    """Deterministically reverse a compact slot-level undo record."""
    notes = study_notes if isinstance(study_notes, dict) else {}
    if not isinstance(undo_record, dict):
        return dict(notes)
    sid = str(undo_record.get('slot_id') or '').strip().lower()
    prev = undo_record.get('previous_value')
    updated = dict(notes)

    if sid == 'overview':
        updated['introduction'] = str(prev or '')
    elif sid == 'activity':
        updated['activity'] = str(prev or '')
    elif sid == 'keywords':
        updated['key_words'] = copy.deepcopy(prev) if isinstance(prev, list) else []
    elif sid == 'summary':
        updated['summary'] = str(prev or '')
    elif sid == 'review_questions':
        updated['review_questions'] = copy.deepcopy(prev) if isinstance(prev, list) else []
    elif sid == 'examples:append':
        examples = list(notes.get('examples') or [])
        idx = prev.get('appended_index') if isinstance(prev, dict) else None
        if isinstance(idx, int) and 0 <= idx < len(examples):
            examples.pop(idx)
        elif examples:
            examples.pop()
        updated['examples'] = examples
    else:
        sec_m = SECTION_SLOT_RE.match(sid)
        if sec_m:
            idx = int(sec_m.group(1))
            sections = list(notes.get('sections') or [])
            if 0 <= idx < len(sections) and isinstance(prev, dict):
                sections[idx] = copy.deepcopy(prev)
                updated['sections'] = sections
        else:
            ex_m = EXAMPLE_SLOT_RE.match(sid)
            if ex_m:
                idx = int(ex_m.group(1))
                examples = list(notes.get('examples') or [])
                if 0 <= idx < len(examples):
                    examples[idx] = str(prev or '')
                    updated['examples'] = examples

    return updated


def compile_slot_markdown(slot_id: str, raw_markdown: str, current_value: Any = None) -> Any:
    """
    Compile streamed raw Markdown for a single slot into the exact canonical
    ``study_notes`` value expected by ``apply_slot_patch`` and ``studyNotesAdapter.js``.
    """
    sid = str(slot_id or '').strip().lower()
    body = _collapse_blank_lines(str(raw_markdown or ''))
    if not body:
        raise ValueError('Empty patch content returned by model.')

    if sid in ('overview', 'activity', 'summary'):
        return body

    if sid == 'keywords':
        parsed = _parse_keywords(body)
        if not parsed:
            raise ValueError('Could not parse any key words from patch.')
        return parsed

    if sid == 'examples:append' or EXAMPLE_SLOT_RE.match(sid):
        norm = _normalize_worked_example(body)
        if not norm:
            raise ValueError('Could not parse worked example from patch.')
        return norm

    if SECTION_SLOT_RE.match(sid):
        fallback_heading = (
            str(current_value.get('heading') or '').strip()
            if isinstance(current_value, dict)
            else 'Core Concept'
        )
        lines = body.split('\n')
        heading = fallback_heading or 'Core Concept'
        point_lines = lines
        first_line = lines[0].strip() if lines else ''
        h_match = HEADING_LINE_RE.match(first_line)
        if h_match:
            extracted = h_match.group(1).strip().strip('*_').strip()
            if extracted:
                heading = extracted
            point_lines = lines[1:]

        is_misconceptions = 'misconception' in heading.lower() or 'mix' in heading.lower()
        remainder = '\n'.join(point_lines)
        points = (
            _parse_bullet_lines(remainder)
            if is_misconceptions
            else _parse_concept_points(remainder)
        )
        if not points:
            raise ValueError('Section patch produced no bullet points.')
        return {'heading': heading, 'points': points}

    raise ValueError(f"Unsupported slot_id '{slot_id}' for Markdown compilation.")


def compile_board_summary_markdown(raw_markdown: str, fallback_topic: str = '') -> dict:
    """
    Compile a streamed 15-minute Chalkboard Summary (using ``<!-- block:... -->``
    or ``## Heading`` markers) into a compact board-copy dictionary.
    """
    from .notes_stream_parser import StudyNotesStreamParser

    parser = StudyNotesStreamParser()
    parser.feed(str(raw_markdown or ''))
    parser.finish()
    compiled = parser.to_canonical_study_notes(fallback_topic=fallback_topic)

    topic = str(compiled.get('topic') or fallback_topic or 'Study Notes').strip()
    intro = str(compiled.get('introduction') or '').strip()
    sections = []
    for idx, sec in enumerate(compiled.get('sections') or []):
        if not isinstance(sec, dict):
            continue
        heading = str(sec.get('heading') or f'Point {idx + 1}').strip()
        points = [str(p).strip() for p in (sec.get('points') or []) if str(p).strip()][:4]
        if points:
            sections.append({'id': f'board-sec-{idx}', 'heading': heading, 'kind': 'concept', 'points': points})

    examples = [
        {'raw': str(ex).strip()}
        for ex in (compiled.get('examples') or [])[:2]
        if str(ex).strip()
    ]
    key_words = [
        {
            'term': str(kw.get('term') or '').strip(),
            'meaning': str(kw.get('meaning') or '').strip(),
            **(({'l1': str(kw['l1']).strip()}) if kw.get('l1') else {}),
        }
        for kw in (compiled.get('key_words') or [])[:6]
        if isinstance(kw, dict) and str(kw.get('term') or '').strip()
    ]

    plain_parts = []
    if topic:
        plain_parts.append(topic.upper())
    if intro:
        plain_parts.append(f'\n{intro}')
    for idx, sec in enumerate(sections, start=1):
        plain_parts.append(f"\n{idx}. {sec['heading']}")
        for pt in sec['points']:
            plain_parts.append(f'- {pt}')
    if examples:
        plain_parts.append('\nEXAMPLE')
        for idx, ex in enumerate(examples, start=1):
            plain_parts.append(f"{idx}. {ex['raw']}")
    if key_words:
        plain_parts.append('\nKEY WORDS')
        for kw in key_words:
            gloss = f" ({kw['l1']})" if kw.get('l1') else ''
            plain_parts.append(f"- {kw['term']}{gloss}: {kw['meaning']}")

    plain_text = '\n'.join(plain_parts).strip()
    plain_text = re.sub(r'\*\*([^*\n]+)\*\*', r'\1', plain_text)
    plain_text = re.sub(r'__([^_\n]+)__', r'\1', plain_text)
    word_count = len([w for w in plain_text.split() if w])
    copy_minutes = max(3, round(word_count / 14)) if word_count else 0

    return {
        'topic': topic,
        'intro': intro,
        'sections': sections,
        'examples': examples,
        'keyWords': key_words,
        'wordCount': word_count,
        'copyMinutes': copy_minutes,
        'plainText': plain_text,
    }


def build_compact_ledger(recent_turns: list | None, max_turns: int = MAX_LEDGER_TURNS) -> list[dict]:
    """Return a tiny intent ledger of the most recent turns for context continuity."""
    if not isinstance(recent_turns, list):
        return []
    ledger = []
    for turn in recent_turns[-max_turns:]:
        if not isinstance(turn, dict):
            continue
        role = str(turn.get('role') or '').strip().lower()
        if role not in ('user', 'assistant'):
            continue
        entry = {
            'role': role,
            'text': _preview(turn.get('text') or '', 180),
        }
        if turn.get('intent'):
            entry['intent'] = str(turn['intent'])
        if turn.get('slot_id'):
            entry['slot_id'] = str(turn['slot_id'])
        ledger.append(entry)
    return ledger


def normalize_study_chat_state(raw: Any) -> dict:
    """Clamp stored ``_study_chat`` payload to bounded limits."""
    state = raw if isinstance(raw, dict) else {}
    raw_turns = state.get('turns') if isinstance(state.get('turns'), list) else []
    raw_undo = state.get('undo_stack') if isinstance(state.get('undo_stack'), list) else []
    board_summary = state.get('board_summary') if isinstance(state.get('board_summary'), dict) else None

    turns = [t for t in raw_turns if isinstance(t, dict)][-MAX_STORED_CHAT_TURNS:]
    undo_stack = [u for u in raw_undo if isinstance(u, dict) and u.get('id') and u.get('slot_id')][-MAX_STORED_UNDO_ENTRIES:]

    return {
        'turns': turns,
        'undo_stack': undo_stack,
        'board_summary': board_summary,
    }


def append_chat_state(
    existing_state: Any,
    *,
    new_turns: list[dict] | None = None,
    undo_entry: dict | None = None,
    board_summary: dict | None = None,
) -> dict:
    """Immutably append turns / undo entry / board summary within caps."""
    state = normalize_study_chat_state(existing_state)
    turns = list(state['turns'])
    if new_turns:
        turns.extend([t for t in new_turns if isinstance(t, dict)])
    undo_stack = list(state['undo_stack'])
    if undo_entry and isinstance(undo_entry, dict):
        undo_stack.append(undo_entry)

    return {
        'turns': turns[-MAX_STORED_CHAT_TURNS:],
        'undo_stack': undo_stack[-MAX_STORED_UNDO_ENTRIES:],
        'board_summary': board_summary if board_summary is not None else state['board_summary'],
    }


class SlotPatchStreamParser:
    """
    Incremental parser for two-block slot patch streams:
      ``<!-- block:reply -->`` ... ``<!-- block:patch -->`` ...

    Enforces strict ``<!--`` prefix lookback and 120-char / newline anti-deadlock
    flushing so math ``<`` expressions (``$x < 5$``) never stall live streaming.
    """

    def __init__(self) -> None:
        self._buf = ''
        self._active: str | None = None
        self.reply_parts: list[str] = []
        self.patch_parts: list[str] = []
        self._raw_parts: list[str] = []
        self.saw_marker = False

    def _emit_delta(self, text: str, events: list[dict]) -> None:
        if not text:
            return
        if self._active == 'reply':
            self.reply_parts.append(text)
            events.append({'event': 'reply_delta', 'text': text})
        elif self._active == 'patch':
            self.patch_parts.append(text)
            events.append({'event': 'patch_delta', 'text': text})

    def feed(self, chunk: str) -> list[dict]:
        if not chunk:
            return []
        self._raw_parts.append(chunk)
        self._buf += chunk
        events: list[dict] = []

        while self._buf:
            lt_idx = self._buf.find('<')
            if lt_idx == -1:
                self._emit_delta(self._buf, events)
                self._buf = ''
                break

            if lt_idx > 0:
                self._emit_delta(self._buf[:lt_idx], events)
                self._buf = self._buf[lt_idx:]

            # Check if buffer still matches prefix of '<!--'
            buf_len = len(self._buf)
            if buf_len < len(MARKER_PREFIX):
                if MARKER_PREFIX.startswith(self._buf):
                    break  # wait for more bytes
                self._emit_delta(self._buf[0], events)
                self._buf = self._buf[1:]
                continue

            if not self._buf.startswith(MARKER_PREFIX):
                # Not a comment (e.g. '< 5' or '<b>'): flush '<' immediately
                self._emit_delta(self._buf[0], events)
                self._buf = self._buf[1:]
                continue

            close_idx = self._buf.find('-->', len(MARKER_PREFIX))
            nl_idx = self._buf.find('\n', len(MARKER_PREFIX))
            if close_idx == -1:
                if (nl_idx != -1) or (buf_len > MAX_MARKER_LOOKAHEAD):
                    # Anti-deadlock flush
                    self._emit_delta(self._buf[:len(MARKER_PREFIX)], events)
                    self._buf = self._buf[len(MARKER_PREFIX):]
                    continue
                break

            candidate = self._buf[:close_idx + 3]
            m = PATCH_BLOCK_MARKER_RE.match(candidate.strip())
            if m:
                self.saw_marker = True
                self._active = m.group(1).lower()
                rest = self._buf[close_idx + 3:]
                if rest.startswith('\r\n'):
                    rest = rest[2:]
                elif rest.startswith('\n'):
                    rest = rest[1:]
                self._buf = rest
                continue

            # Regular HTML comment, flush verbatim
            self._emit_delta(candidate, events)
            self._buf = self._buf[close_idx + 3:]

        return events

    def finish(self) -> list[dict]:
        events: list[dict] = []
        if self._buf:
            self._emit_delta(self._buf, events)
            self._buf = ''
        return events

    @property
    def reply_text(self) -> str:
        return _collapse_blank_lines(''.join(self.reply_parts))

    @property
    def patch_text(self) -> str:
        if self.saw_marker:
            return _collapse_blank_lines(''.join(self.patch_parts))
        return _collapse_blank_lines(''.join(self._raw_parts))
