"""
Incremental parsers and canonical JSON compilers for Delimiter-Framed Streaming
Lesson Plans and Weekly Outlines (``<!-- block:<kind> [attr="..."] -->``).

Zero Django/network dependencies so both parsers can be unit-tested in isolation
and reused across authenticated and public SSE endpoints.

Key guarantees (matching ``notes_stream_parser.py``):
1. Strict ``<!--`` prefix lookback buffering so math expressions (``$x < 5$``)
   and inline HTML flush immediately without stalling the stream.
2. Anti-deadlock cap: any unclosed ``<!--`` exceeding 240 characters or hitting
   a newline flushes immediately as plain text.
3. Discards conversational preamble before the first valid ``<!-- block:... -->``.
4. Compiles finished streams into the exact canonical dictionaries expected by
   ``WeeklyPlanMixin._validate_partial_weekly_lesson()`` and
   ``WeeklyPlanMixin._validate_weekly_outline()``.
"""

from __future__ import annotations

import re

MARKER_PREFIX = '<!--'
MAX_MARKER_LOOKAHEAD = 240

BLOCK_MARKER_RE = re.compile(
    r'^<!--\s*block:([a-z0-9_]+)((?:\s+[a-z_]+="[^"]*")*)\s*-->$',
    re.IGNORECASE,
)
ATTR_RE = re.compile(r'([a-z_]+)="([^"]*)"', re.IGNORECASE)
BULLET_OR_NUM_RE = re.compile(r'^\s*(?:[-*•]|\d+[.)])\s+')
SUBHEADING_RE = re.compile(r'^#{2,4}\s+(.+?)\s*$')

LESSON_BLOCK_KINDS = frozenset({
    'materials',
    'keywords',
    'competencies',
    'starter_teacher',
    'starter_learner',
    'activity_teacher',
    'activity_learner',
    'board_notes',
    'exercises',
    'reflection_plenary',
    'reflection_questions',
    'reflection_homework',
    'differentiation',
})

OUTLINE_BLOCK_KINDS = frozenset({
    'outline_title',
    'outline_rationale',
    'outline_lesson',
})


def _collapse_blank_lines(text: str) -> str:
    lines = [line.rstrip() for line in text.replace('\r\n', '\n').replace('\r', '\n').split('\n')]
    while lines and not lines[0].strip():
        lines.pop(0)
    while lines and not lines[-1].strip():
        lines.pop()
    collapsed: list[str] = []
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


def _parse_list_items(text: str) -> list[str]:
    items: list[str] = []
    for raw_line in text.replace('\r\n', '\n').replace('\r', '\n').split('\n'):
        line = raw_line.strip()
        if not line:
            continue
        cleaned = BULLET_OR_NUM_RE.sub('', line).strip()
        if cleaned:
            items.append(cleaned)
    return items


def _parse_int_attr(attrs: dict[str, str], key: str, default: int | None = None) -> int | None:
    raw = str(attrs.get(key) or '').strip()
    if not raw:
        return default
    match = re.search(r'\d+', raw)
    if not match:
        return default
    val = int(match.group())
    return val if val >= 1 else default


def _parse_board_notes(text: str, title: str = '') -> dict:
    cleaned = _collapse_blank_lines(text)
    if not cleaned:
        return {'title': title.strip(), 'sections': []}
    sections: list[dict] = []
    current_heading = ''
    current_points: list[str] = []

    def flush():
        if current_points:
            sections.append({
                'heading': current_heading,
                'kind': 'bullets',
                'points': list(current_points),
            })

    for raw_line in cleaned.split('\n'):
        line = raw_line.strip()
        if not line:
            continue
        heading_match = SUBHEADING_RE.match(line)
        if heading_match:
            flush()
            current_heading = heading_match.group(1).strip()
            current_points = []
            continue
        if line.startswith('|') and line.endswith('|'):
            current_points.append(line)
            continue
        point = BULLET_OR_NUM_RE.sub('', line).strip()
        if point:
            current_points.append(point)
    flush()

    if not sections:
        sections = [{'heading': '', 'kind': 'paragraph', 'points': [cleaned]}]
    return {
        'title': title.strip() or 'Key Notes for Learners',
        'sections': sections,
    }


class _BaseDelimiterStreamParser:
    """Shared strict-lookback HTML comment delimiter stream parser."""

    valid_kinds: frozenset[str] = frozenset()

    def __init__(self) -> None:
        self._buf = ''
        self._preamble = ''
        self._raw_parts: list[str] = []
        self.saw_marker = False
        self.blocks: list[dict] = []
        self._active_block: dict | None = None

    def _allocate_slot_id(self, kind: str, attrs: dict[str, str]) -> str:
        return kind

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

    def _open_block(self, kind: str, attrs: dict[str, str], events: list[dict]) -> None:
        if self._active_block is not None:
            events.append({
                'event': 'block_end',
                'slot_id': self._active_block['slot_id'],
            })
        self.saw_marker = True
        slot_id = self._allocate_slot_id(kind, attrs)
        title = str(attrs.get('title') or '').strip()
        block = {
            'slot_id': slot_id,
            'kind': kind,
            'title': title,
            'attrs': dict(attrs),
            'parts': [],
        }
        self.blocks.append(block)
        self._active_block = block
        events.append({
            'event': 'block_start',
            'slot_id': slot_id,
            'kind': kind,
            'title': title,
            'attrs': dict(attrs),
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

            if len(remaining) < len(MARKER_PREFIX):
                if MARKER_PREFIX.startswith(remaining):
                    if final:
                        self._emit_text(remaining, events)
                        pos = length
                    break
                self._emit_text('<', events)
                pos += 1
                continue

            if not remaining.startswith(MARKER_PREFIX):
                self._emit_text('<', events)
                pos += 1
                continue

            after_open = remaining[len(MARKER_PREFIX):]
            close_idx = after_open.find('-->')
            nl_idx = after_open.find('\n')

            if close_idx != -1 and (nl_idx == -1 or close_idx < nl_idx) and close_idx <= MAX_MARKER_LOOKAHEAD:
                full_comment = remaining[:len(MARKER_PREFIX) + close_idx + 3]
                match = BLOCK_MARKER_RE.match(full_comment)
                if match and match.group(1).lower() in self.valid_kinds:
                    kind = match.group(1).lower()
                    attr_str = match.group(2) or ''
                    attrs = {k.lower(): v for k, v in ATTR_RE.findall(attr_str)}
                    self._open_block(kind, attrs, events)
                else:
                    self._emit_text(full_comment, events)
                pos += len(full_comment)
                continue

            if nl_idx != -1 or len(after_open) > MAX_MARKER_LOOKAHEAD or final:
                self._emit_text(MARKER_PREFIX, events)
                pos += len(MARKER_PREFIX)
                continue

            break

        self._buf = buf[pos:]

    def feed(self, chunk: str) -> list[dict]:
        """Consume a streamed text chunk and return ordered SSE block events."""
        if not chunk:
            return []
        self._raw_parts.append(chunk)
        self._buf += chunk
        events: list[dict] = []
        self._drain(events, final=False)
        return events

    def finish(self) -> list[dict]:
        """Flush buffered bytes and close the final open block."""
        events: list[dict] = []
        self._drain(events, final=True)
        if self._active_block is not None:
            events.append({
                'event': 'block_end',
                'slot_id': self._active_block['slot_id'],
            })
            self._active_block = None
        return events

    @property
    def raw_text(self) -> str:
        return ''.join(self._raw_parts)


class LessonPlanStreamParser(_BaseDelimiterStreamParser):
    """Incremental parser for a single weekly/indicator lesson (or phase retry)."""

    valid_kinds = LESSON_BLOCK_KINDS

    def __init__(self) -> None:
        super().__init__()
        self._activity_teacher_seq = 0
        self._activity_learner_seq = 0

    def _allocate_slot_id(self, kind: str, attrs: dict[str, str]) -> str:
        if kind == 'activity_teacher':
            idx = _parse_int_attr(attrs, 'index')
            if idx is None:
                self._activity_teacher_seq += 1
                idx = self._activity_teacher_seq
            else:
                self._activity_teacher_seq = max(self._activity_teacher_seq, idx)
            return f'activity_teacher:{idx}'
        if kind == 'activity_learner':
            idx = _parse_int_attr(attrs, 'index')
            if idx is None:
                self._activity_learner_seq += 1
                idx = self._activity_learner_seq
            else:
                self._activity_learner_seq = max(self._activity_learner_seq, idx)
            return f'activity_learner:{idx}'
        return kind

    def _compile_phases(self, duration_minutes: int = 60) -> tuple[dict, list[str], list[str], list[str], dict]:
        materials: list[str] = []
        keywords: list[str] = []
        competencies: list[str] = []

        starter_teacher = ''
        starter_learner = ''
        starter_duration: int | None = None

        activities_by_idx: dict[int, dict] = {}
        activity_order: list[int] = []

        board_notes_text = ''
        board_notes_title = ''
        exercises: list[str] = []

        reflection_plenary = ''
        reflection_duration: int | None = None
        reflection_questions: list[str] = []
        reflection_homework: list[str] = []
        differentiation: dict[str, str] = {}

        def _ensure_activity(idx: int) -> dict:
            if idx not in activities_by_idx:
                activity_order.append(idx)
                activities_by_idx[idx] = {
                    'title': f'Activity {idx}',
                    'duration_minutes': None,
                    'teacher_activities': '',
                    'learner_activities': '',
                    'core_competencies_applied': [],
                }
            return activities_by_idx[idx]

        for block in self.blocks:
            kind = block['kind']
            attrs = block.get('attrs') or {}
            text = _collapse_blank_lines(''.join(block.get('parts') or []))

            if kind == 'materials':
                materials.extend(_parse_list_items(text))
            elif kind == 'keywords':
                keywords.extend(_parse_list_items(text))
            elif kind == 'competencies':
                competencies.extend(_parse_list_items(text))
            elif kind == 'starter_teacher':
                starter_teacher = f'{starter_teacher}\n{text}'.strip() if starter_teacher else text
                starter_duration = _parse_int_attr(attrs, 'duration', starter_duration)
            elif kind == 'starter_learner':
                starter_learner = f'{starter_learner}\n{text}'.strip() if starter_learner else text
                if starter_duration is None:
                    starter_duration = _parse_int_attr(attrs, 'duration')
            elif kind == 'activity_teacher':
                slot_idx = int(block['slot_id'].split(':')[-1]) if ':' in block['slot_id'] else 1
                entry = _ensure_activity(slot_idx)
                if attrs.get('title', '').strip():
                    entry['title'] = attrs['title'].strip()
                dur = _parse_int_attr(attrs, 'duration')
                if dur is not None:
                    entry['duration_minutes'] = dur
                comp_raw = str(attrs.get('competencies') or '').strip()
                if comp_raw:
                    entry['core_competencies_applied'] = [
                        c.strip() for c in re.split(r'[;,]', comp_raw) if c.strip()
                    ][:8]
                entry['teacher_activities'] = (
                    f"{entry['teacher_activities']}\n{text}".strip()
                    if entry['teacher_activities'] else text
                )
            elif kind == 'activity_learner':
                slot_idx = int(block['slot_id'].split(':')[-1]) if ':' in block['slot_id'] else 1
                entry = _ensure_activity(slot_idx)
                entry['learner_activities'] = (
                    f"{entry['learner_activities']}\n{text}".strip()
                    if entry['learner_activities'] else text
                )
            elif kind == 'board_notes':
                if attrs.get('title', '').strip():
                    board_notes_title = attrs['title'].strip()
                board_notes_text = f'{board_notes_text}\n\n{text}'.strip() if board_notes_text else text
            elif kind == 'exercises':
                exercises.extend(_parse_list_items(text))
            elif kind == 'reflection_plenary':
                reflection_plenary = f'{reflection_plenary}\n{text}'.strip() if reflection_plenary else text
                reflection_duration = _parse_int_attr(attrs, 'duration', reflection_duration)
            elif kind == 'reflection_questions':
                reflection_questions.extend(_parse_list_items(text))
            elif kind == 'reflection_homework':
                reflection_homework.extend(_parse_list_items(text))
            elif kind == 'differentiation':
                for line in _parse_list_items(text):
                    low = line.lower()
                    if low.startswith('support:'):
                        differentiation['support'] = line.split(':', 1)[1].strip()
                    elif low.startswith('extension:') or low.startswith('challenge:'):
                        differentiation['extension'] = line.split(':', 1)[1].strip()
                    elif 'support' not in differentiation:
                        differentiation['support'] = line
                    else:
                        differentiation['extension'] = line

        default_edge = max(5, min(10, round(duration_minutes * 0.15)))
        phases: dict = {}

        if starter_teacher or starter_learner:
            phases['phase_1_starter'] = {
                'duration_minutes': starter_duration or default_edge,
                'teacher_activities': starter_teacher,
                'learner_activities': starter_learner,
            }

        ordered_activities = [activities_by_idx[i] for i in activity_order]
        if ordered_activities:
            remaining_for_main = max(
                len(ordered_activities) * 5,
                duration_minutes - (starter_duration or default_edge) - (reflection_duration or default_edge),
            )
            missing_dur = [a for a in ordered_activities if not a.get('duration_minutes')]
            if missing_dur:
                allocated = sum(a['duration_minutes'] for a in ordered_activities if a.get('duration_minutes'))
                per_missing = max(5, round(max(5, remaining_for_main - allocated) / len(missing_dur)))
                for a in missing_dur:
                    a['duration_minutes'] = per_missing
            phases['phase_2_main_activities'] = ordered_activities[:5]

        if board_notes_text:
            phases['detailed_student_notes'] = _parse_board_notes(board_notes_text, title=board_notes_title)
        if exercises:
            phases['class_exercises'] = exercises[:6]

        if reflection_plenary or reflection_questions or reflection_homework:
            phases['phase_3_reflection'] = {
                'duration_minutes': reflection_duration or default_edge,
                'summary_plenary': reflection_plenary,
                'formative_assessment_questions': reflection_questions[:6],
                'homework_or_project': reflection_homework[:4],
            }

        return phases, materials[:12], keywords[:12], competencies[:4], differentiation

    def to_canonical_lesson(
        self,
        selected_lesson: dict,
        *,
        duration_minutes: int = 60,
    ) -> dict:
        """Compile streamed blocks into a canonical weekly lesson dict."""
        phases, materials, keywords, competencies, differentiation = self._compile_phases(
            duration_minutes=duration_minutes,
        )
        main_steps = phases.get('phase_2_main_activities') or []
        exercises = phases.get('class_exercises') or []
        reflection_qs = (phases.get('phase_3_reflection') or {}).get('formative_assessment_questions') or []

        approved_coverage = selected_lesson.get('indicator_coverage') or []
        indicator_coverage = []
        for idx, approved in enumerate(approved_coverage):
            if not isinstance(approved, dict):
                continue
            activity_index = min(idx + 1, max(1, len(main_steps)))
            if exercises:
                assessment_type = 'class_exercise'
                assessment_index = min(idx + 1, len(exercises))
                assessment_evidence = exercises[assessment_index - 1]
            elif reflection_qs:
                assessment_type = 'formative_question'
                assessment_index = min(idx + 1, len(reflection_qs))
                assessment_evidence = reflection_qs[assessment_index - 1]
            else:
                assessment_type = 'class_exercise'
                assessment_index = 1
                assessment_evidence = approved.get('assessment_evidence', '')

            included_sources = [
                {
                    **({'source_id': src['source_id']} if src.get('source_id') else {}),
                    'source_file': src.get('source_file', ''),
                    'excerpt': src.get('excerpt', ''),
                    'planned_use': src.get('planned_use', 'explain'),
                    'included': True,
                }
                for src in (approved.get('source_evidence') or [])
                if isinstance(src, dict) and src.get('included') is True
            ]
            source_app = ''
            if included_sources:
                teaching_ev = str(approved.get('teaching_evidence') or '').strip()
                source_app = (
                    teaching_ev[:500]
                    if len(teaching_ev) >= 12
                    else 'Use the approved uploaded source excerpt to guide learner explanation and practice.'
                )
            indicator_coverage.append({
                'indicator_code': approved.get('indicator_code', ''),
                'performance_indicator': approved.get('performance_indicator', ''),
                'teaching_activity_index': activity_index,
                'assessment_type': assessment_type,
                'assessment_index': assessment_index,
                'assessment_evidence': assessment_evidence,
                'source_evidence': included_sources,
                'source_application': source_app,
                'source_note': '' if included_sources else str(approved.get('source_note') or '').strip(),
            })

        return {
            'title': selected_lesson.get('title', 'Lesson'),
            'focus': selected_lesson.get('focus', ''),
            'indicator_codes': list(selected_lesson.get('indicator_codes') or []),
            'performance_indicators': list(selected_lesson.get('performance_indicators') or []),
            'indicator_coverage': indicator_coverage,
            'teaching_learning_materials': materials or ['Chalkboard and chalk', 'Learners\' exercise books'],
            'key_words': keywords,
            'core_competencies': competencies,
            'phases': phases,
            'differentiation': differentiation,
        }

    def to_phase_bundle(self, phase_name: str, *, duration_minutes: int = 60) -> dict:
        """Compile streamed blocks into a single phase-retry payload dict."""
        phases, _, _, _, _ = self._compile_phases(duration_minutes=duration_minutes)
        if phase_name == 'phase_1_starter':
            return {'phase_1_starter': phases['phase_1_starter']} if 'phase_1_starter' in phases else {}
        if phase_name == 'phase_3_reflection':
            return {'phase_3_reflection': phases['phase_3_reflection']} if 'phase_3_reflection' in phases else {}
        if phase_name == 'phase_2_main_activities':
            bundle = {}
            for key in ('phase_2_main_activities', 'detailed_student_notes', 'class_exercises'):
                if key in phases:
                    bundle[key] = phases[key]
            return bundle
        return {}


class OutlineStreamParser(_BaseDelimiterStreamParser):
    """Incremental parser for a weekly lesson sequence outline."""

    valid_kinds = OUTLINE_BLOCK_KINDS

    def __init__(self) -> None:
        super().__init__()
        self._lesson_seq = 0

    def _allocate_slot_id(self, kind: str, attrs: dict[str, str]) -> str:
        if kind == 'outline_lesson':
            day = _parse_int_attr(attrs, 'day')
            if day is None:
                self._lesson_seq += 1
                day = self._lesson_seq
            else:
                self._lesson_seq = max(self._lesson_seq, day)
            return f'outline_lesson:{day}'
        return kind

    def to_canonical_outline(self, selected_codes: list[str]) -> dict:
        title = ''
        rationale = ''
        lessons: list[dict] = []
        valid_code_set = set(selected_codes)
        default_code = selected_codes[0] if selected_codes else ''

        for block in self.blocks:
            kind = block['kind']
            attrs = block.get('attrs') or {}
            text = _collapse_blank_lines(''.join(block.get('parts') or []))

            if kind == 'outline_title':
                title = text.splitlines()[0].strip() if text else ''
            elif kind == 'outline_rationale':
                rationale = f'{rationale} {text}'.strip() if rationale else text
            elif kind == 'outline_lesson':
                lesson_title = str(attrs.get('title') or '').strip() or f'Lesson {len(lessons) + 1}'
                raw_codes = [
                    c.strip() for c in re.split(r'[,;\s]+', str(attrs.get('codes') or ''))
                    if c.strip()
                ]
                lesson_codes = [c for c in raw_codes if c in valid_code_set] or ([default_code] if default_code else [])
                focus = ''
                outcomes: list[str] = []
                coverage: list[dict] = []
                current_cov: dict | None = None

                for raw_line in text.split('\n'):
                    line = raw_line.strip()
                    if not line:
                        continue
                    stripped = BULLET_OR_NUM_RE.sub('', line).strip()
                    low = stripped.lower()
                    if low.startswith('focus:'):
                        focus = stripped.split(':', 1)[1].strip()
                        continue
                    # Match "Outcome [PI1] (CODE): text" or "Outcome (CODE): text" or "Outcome: text"
                    outcome_match = re.match(
                        r'^outcome(?:\s*\[([^\]]+)\])?(?:\s*\(([^)]+)\))?\s*:\s*(.+)$',
                        stripped,
                        re.IGNORECASE,
                    )
                    if outcome_match:
                        oid = (outcome_match.group(1) or '').strip()
                        ocode = (outcome_match.group(2) or '').strip()
                        otext = outcome_match.group(3).strip()
                        resolved_code = ocode if ocode in valid_code_set else (lesson_codes[0] if lesson_codes else default_code)
                        if resolved_code and resolved_code not in lesson_codes:
                            lesson_codes.append(resolved_code)
                        outcomes.append(otext)
                        current_cov = {
                            'indicator_code': resolved_code,
                            'performance_indicator': otext,
                            'teaching_evidence': 'Learners perform guided practice tasks aligned to this outcome.',
                            'assessment_evidence': 'Learners answer written or oral assessment questions checking this outcome.',
                            'source_evidence': [],
                            'source_note': '',
                            **({'outcome_id': oid} if oid else {}),
                        }
                        coverage.append(current_cov)
                        continue
                    if current_cov is not None:
                        if low.startswith('practice:') or low.startswith('teaching:'):
                            val = stripped.split(':', 1)[1].strip()
                            if val:
                                current_cov['teaching_evidence'] = val
                            continue
                        if low.startswith('assessment:'):
                            val = stripped.split(':', 1)[1].strip()
                            if val:
                                current_cov['assessment_evidence'] = val
                            continue
                        if low.startswith('source:'):
                            parts = [p.strip() for p in stripped.split(':', 1)[1].split('|')]
                            if parts and parts[0]:
                                current_cov['source_evidence'].append({
                                    'source_id': parts[0],
                                    'planned_use': parts[1] if len(parts) > 1 and parts[1] else 'explain',
                                })
                            continue
                        if low.startswith('sourcenote:') or low.startswith('source note:'):
                            current_cov['source_note'] = stripped.split(':', 1)[1].strip()
                            continue

                lessons.append({
                    'title': lesson_title[:160],
                    'focus': focus[:500],
                    'indicator_codes': list(dict.fromkeys(lesson_codes)),
                    'performance_indicators': outcomes,
                    'indicator_coverage': coverage,
                })

        return {
            'title': (title or 'Weekly Lesson Plan')[:160],
            'sequence_rationale': rationale,
            'lessons': lessons,
        }
