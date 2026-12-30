"""Incremental NDJSON / multi-object JSON stream parser for AI question streams.

Parses complete top-level JSON objects (``{...}``) as tokens arrive over an
OpenRouter text stream using brace-depth tracking and a JSON string/escape
state machine. Resilient to:
- Chunk boundaries splitting anywhere (including mid-escape or mid-UTF-8 token)
- Pretty-printed / multiline JSON objects
- Nested objects (``visual``, ``options``, ``sub_questions``, ``marking_guidance``)
- Markdown code fences (````json ... ````) and leading/trailing prose chatter
- Stray quotes in chatter outside JSON objects
- Trailing commas before ``}`` or ``]``
- Unescaped LaTeX backslashes inside JSON string literals (e.g. ``\\circ``, ``\\sqrt``)
- Accidental ``{"questions": [...]}`` envelope wrapping by the model
"""

from __future__ import annotations

import json
import logging
from typing import Any

logger = logging.getLogger(__name__)

_HEX_DIGITS = frozenset('0123456789abcdefABCDEF')
_VALID_JSON_ESCAPES = frozenset('"\\/bfnrt')


def _strip_trailing_commas(text: str) -> str:
    """Remove trailing commas immediately preceding ``}`` or ``]`` outside strings."""
    out: list[str] = []
    in_string = False
    escape = False
    length = len(text)
    i = 0

    while i < length:
        ch = text[i]
        if in_string:
            out.append(ch)
            if escape:
                escape = False
            elif ch == '\\':
                escape = True
            elif ch == '"':
                in_string = False
            i += 1
            continue

        if ch == '"':
            in_string = True
            out.append(ch)
            i += 1
            continue

        if ch == ',':
            j = i + 1
            while j < length and text[j] in ' \t\r\n':
                j += 1
            if j < length and text[j] in '}]':
                # Drop this trailing comma
                i += 1
                continue

        out.append(ch)
        i += 1

    return ''.join(out)


def _repair_invalid_string_escapes(text: str) -> str:
    """Double invalid single-backslash escapes (such as LaTeX ``\\sqrt``) inside JSON strings."""
    out: list[str] = []
    in_string = False
    length = len(text)
    i = 0

    while i < length:
        ch = text[i]
        if not in_string:
            if ch == '"':
                in_string = True
            out.append(ch)
            i += 1
            continue

        if ch == '"':
            in_string = False
            out.append(ch)
            i += 1
            continue

        if ch == '\\':
            if i + 1 >= length:
                out.append('\\\\')
                i += 1
                continue
            nxt = text[i + 1]
            if nxt in _VALID_JSON_ESCAPES:
                out.append(ch)
                out.append(nxt)
                i += 2
                continue
            if (
                nxt == 'u'
                and i + 5 < length
                and all(c in _HEX_DIGITS for c in text[i + 2 : i + 6])
            ):
                out.append(text[i : i + 6])
                i += 6
                continue
            # Invalid escape sequence inside a string (e.g. \sqrt, \circ, \underline, \{)
            out.append('\\\\')
            out.append(nxt)
            i += 2
            continue

        # Escape raw control characters inside strings (raw newline/tab in multiline LLM output)
        if ch == '\n':
            out.append('\\n')
        elif ch == '\r':
            out.append('\\r')
        elif ch == '\t':
            out.append('\\t')
        else:
            out.append(ch)
        i += 1

    return ''.join(out)


def _parse_json_object(raw: str) -> dict[str, Any] | None:
    """Parse a JSON object string with targeted recovery for common LLM JSON slips."""
    candidates = [raw]
    no_trailing = _strip_trailing_commas(raw)
    if no_trailing != raw:
        candidates.append(no_trailing)
    repaired = _repair_invalid_string_escapes(no_trailing)
    if repaired != no_trailing:
        candidates.append(repaired)

    for candidate in candidates:
        try:
            parsed = json.loads(candidate)
            if isinstance(parsed, dict):
                return parsed
            return None
        except json.JSONDecodeError:
            continue
    return None


class NdjsonQuestionStreamParser:
    """Incrementally extracts top-level JSON objects from a streamed LLM response."""

    def __init__(self, *, unwrap_envelope: bool = True) -> None:
        self._depth = 0
        self._in_string = False
        self._escape = False
        self._buf: list[str] = []
        self._unwrap_envelope = unwrap_envelope
        self.parse_errors = 0
        self.envelope_instructions: str | None = None

    def _emit_object(self, obj: dict[str, Any], out: list[dict[str, Any]]) -> None:
        if (
            self._unwrap_envelope
            and isinstance(obj.get('questions'), list)
            and 'question_text' not in obj
            and 'sub_questions' not in obj
        ):
            raw_instructions = obj.get('instructions')
            if isinstance(raw_instructions, str) and raw_instructions.strip():
                self.envelope_instructions = raw_instructions.strip()
            for item in obj['questions']:
                if isinstance(item, dict):
                    out.append(item)
            return
        out.append(obj)

    def feed(self, chunk: str) -> list[dict[str, Any]]:
        """Feed a streaming text chunk and return any complete JSON objects parsed."""
        if not chunk:
            return []

        completed: list[dict[str, Any]] = []
        for ch in chunk:
            if self._depth == 0:
                # Ignore leading chatter, markdown fences, array brackets, commas,
                # and stray quotes outside top-level objects.
                if ch == '{':
                    self._depth = 1
                    self._in_string = False
                    self._escape = False
                    self._buf = ['{']
                continue

            self._buf.append(ch)

            if self._in_string:
                if self._escape:
                    self._escape = False
                elif ch == '\\':
                    self._escape = True
                elif ch == '"':
                    self._in_string = False
                continue

            if ch == '"':
                self._in_string = True
            elif ch == '{':
                self._depth += 1
            elif ch == '}':
                self._depth -= 1
                if self._depth == 0:
                    raw = ''.join(self._buf)
                    self._buf = []
                    self._in_string = False
                    self._escape = False
                    parsed = _parse_json_object(raw)
                    if parsed is not None:
                        self._emit_object(parsed, completed)
                    else:
                        self.parse_errors += 1
                        logger.debug(
                            'NdjsonQuestionStreamParser skipped unparseable object fragment (len=%d).',
                            len(raw),
                        )

        return completed

    def finish(self) -> list[dict[str, Any]]:
        """Flush parser state at EOF. Incomplete trailing objects are discarded cleanly."""
        completed: list[dict[str, Any]] = []
        if self._buf:
            if self._depth == 0:
                raw = ''.join(self._buf)
                parsed = _parse_json_object(raw)
                if parsed is not None:
                    self._emit_object(parsed, completed)
                else:
                    self.parse_errors += 1
            else:
                self.parse_errors += 1
                logger.debug(
                    'NdjsonQuestionStreamParser discarded incomplete trailing JSON fragment (depth=%d, len=%d).',
                    self._depth,
                    len(self._buf),
                )
        self._depth = 0
        self._in_string = False
        self._escape = False
        self._buf = []
        return completed
