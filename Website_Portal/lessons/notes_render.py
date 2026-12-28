"""
Renders one reviewed learner content block into the two documents the engine ships.

One source of content, two consumers, so a correction to a content block reaches
both the GES lesson plan's "DETAILED LEARNER NOTES" section and the standalone
Learner Notes sheet:

* ``build_note_lines``  - plain text lines for the lesson plan (what the teacher
  writes on the board or dictates, and what prints in the PDF).
* ``build_study_notes`` - the structured payload the Learner Notes sheet renders.

``notes_mode`` changes the shape, not the content. An ``oral`` note (KG to B3) is
a sequence of things to say and do, because those learners do not copy prose yet.
A ``written`` note is prose to copy. An ``exam`` note (JHS) keeps the answers
reachable so learners can mark themselves.
"""

from .curriculum import (
    DEFAULT_NOTES_MODE,
    NOTES_MODE_EXAM,
    NOTES_MODE_ORAL,
    NOTES_MODE_WRITTEN,
)


def _text(value):
    return str(value or '').strip()


def _clean_list(values):
    """Drops blanks so an empty field can never print as an empty bullet."""
    return [_text(value) for value in (values or []) if _text(value)]


_LABELS = {
    NOTES_MODE_ORAL: {
        'outcomes': 'By the end of the lesson, learners can:',
        'definitions': None,
        'content': None,
        'examples': 'Do this with the class:',
        'practice': 'Ask the class:',
        'summary': 'Close the lesson by reminding them:',
        'answers': 'What you are looking for:',
    },
    NOTES_MODE_WRITTEN: {
        'outcomes': 'What you will learn:',
        'definitions': 'Words and what they mean:',
        'content': 'Learn this:',
        'examples': 'Examples:',
        'practice': 'Check yourself:',
        'summary': 'Remember:',
        'answers': 'Answers:',
    },
    NOTES_MODE_EXAM: {
        'outcomes': 'What you will learn:',
        'definitions': 'Definitions to know:',
        'content': 'Learn this:',
        'examples': 'Examples:',
        'practice': 'Practice questions:',
        'summary': 'Remember:',
        'answers': 'Answers:',
    },
}


def _labels(notes_mode):
    return _LABELS.get(notes_mode or DEFAULT_NOTES_MODE, _LABELS[DEFAULT_NOTES_MODE])


def _table_lines(table):
    """Flattens a comparison table into printable rows, whatever the subject."""
    table = table or {}
    columns = _clean_list(table.get('columns'))
    rows = [row for row in (table.get('rows') or []) if row]
    if not columns or not rows:
        return []
    lines = [' | '.join(columns)]
    for row in rows:
        lines.append(' | '.join(_text(cell) for cell in row))
    return lines


def build_note_lines(block, notes_mode=DEFAULT_NOTES_MODE):
    """
    Returns the lesson plan's learner-notes block as printable text lines.

    Plain text on purpose: it prints, photocopies and dictates correctly at every
    level without depending on front-end markup.
    """
    block = block or {}
    labels = _labels(notes_mode)
    lines = []

    topic = _text(block.get('topic'))
    if topic:
        lines.append(topic)

    introduction = _text(block.get('introduction'))
    if introduction:
        lines.append(introduction)

    outcomes = _clean_list(block.get('you_will_know'))
    if outcomes:
        lines.append(labels['outcomes'])
        lines.extend(f'- {item}' for item in outcomes)

    definitions = [item for item in (block.get('definitions') or []) if _text(item.get('term'))]
    if definitions and labels['definitions']:
        lines.append(labels['definitions'])
        for item in definitions:
            lines.append(f"- {_text(item.get('term'))}: {_text(item.get('meaning'))}")

    rule = _text(block.get('decision_rule'))
    if rule:
        lines.append(f'Rule to remember: {rule}')

    table = block.get('table') or {}
    table_lines = _table_lines(table)
    if table_lines:
        lines.append(f"{_text(table.get('caption')) or 'Compare them'}:")
        lines.extend(table_lines)

    worked = block.get('worked_example') or {}
    worked_question = _text(worked.get('question'))
    if worked_question:
        lines.append('Worked example:')
        lines.append(worked_question)
        lines.extend(f'  - {step}' for step in _clean_list(worked.get('steps')))
        worked_answer = _text(worked.get('answer'))
        if worked_answer:
            lines.append(f'Answer: {worked_answer}')

    examples = _clean_list(block.get('examples'))
    if examples and labels['examples']:
        lines.append(labels['examples'])
        lines.extend(f'- {item}' for item in examples)

    misconceptions = [
        item for item in (block.get('misconceptions') or [])
        if _text(item.get('wrong')) or _text(item.get('right'))
    ]
    if misconceptions:
        lines.append('Do not mix these up:')
        for item in misconceptions:
            lines.append(
                f"- Wrong: {_text(item.get('wrong'))} - Right: {_text(item.get('right'))}"
            )

    key_words = [item for item in (block.get('key_words') or []) if _text(item.get('term'))]
    if key_words:
        lines.append('Key words:')
        for item in key_words:
            gloss = _text(item.get('l1'))
            suffix = f' (L1: {gloss})' if gloss else ''
            lines.append(f"- {_text(item.get('term'))}: {_text(item.get('meaning'))}{suffix}")

    self_test = [item for item in (block.get('self_test') or []) if _text(item.get('question'))]
    if self_test:
        lines.append(labels['practice'])
        for index, item in enumerate(self_test, start=1):
            lines.append(f"{index}. {_text(item.get('question'))}")
        answers = [_text(item.get('answer')) for item in self_test if _text(item.get('answer'))]
        if answers:
            lines.append(labels['answers'])
            lines.extend(f'{index}. {answer}' for index, answer in enumerate(answers, start=1))

    summary = _clean_list(block.get('summary'))
    if summary:
        lines.append(labels['summary'])
        lines.extend(f'- {item}' for item in summary)

    return lines


def build_study_notes(block, meta=None, notes_mode=None):
    """
    Builds the payload for the standalone Learner Notes sheet.

    The shape matches what ``LearnerNotesDocument`` already renders
    (introduction / sections / key_words / examples / summary / review_questions),
    so richer content ships without a front-end change.
    """
    block = block or {}
    meta = dict(meta or {})
    mode = notes_mode or meta.get('notes_mode') or DEFAULT_NOTES_MODE
    labels = _labels(mode)
    sections = []

    definitions = [item for item in (block.get('definitions') or []) if _text(item.get('term'))]
    if definitions:
        sections.append({
            'heading': labels['definitions'] or 'Words and what they mean',
            'points': [
                f"{_text(item.get('term'))}: {_text(item.get('meaning'))}"
                for item in definitions
            ],
        })

    rule = _text(block.get('decision_rule'))
    if rule:
        sections.append({'heading': 'The rule to use', 'points': [rule]})

    table = block.get('table') or {}
    table_lines = _table_lines(table)
    if table_lines:
        sections.append({
            'heading': _text(table.get('caption')) or 'Compare them',
            'points': table_lines,
        })

    worked = block.get('worked_example') or {}
    worked_question = _text(worked.get('question'))
    if worked_question:
        points = [worked_question] + _clean_list(worked.get('steps'))
        worked_answer = _text(worked.get('answer'))
        if worked_answer:
            points.append(f'Answer: {worked_answer}')
        sections.append({'heading': 'Worked example', 'points': points})

    misconceptions = [
        item for item in (block.get('misconceptions') or [])
        if _text(item.get('wrong')) or _text(item.get('right'))
    ]
    if misconceptions:
        sections.append({
            'heading': 'Do not mix these up',
            'points': [
                f"Wrong: {_text(item.get('wrong'))} - Right: {_text(item.get('right'))}"
                for item in misconceptions
            ],
        })

    self_test = [item for item in (block.get('self_test') or []) if _text(item.get('question'))]
    answers = [f"{index}. {_text(item.get('answer'))}"
               for index, item in enumerate(self_test, start=1) if _text(item.get('answer'))]
    if answers:
        sections.append({'heading': labels['answers'], 'points': answers})

    key_words = []
    for item in (block.get('key_words') or []):
        term = _text(item.get('term'))
        if not term:
            continue
        meaning = _text(item.get('meaning'))
        gloss = _text(item.get('l1'))
        key_words.append({
            'term': term,
            'meaning': f'{meaning} (L1: {gloss})' if gloss else meaning,
        })

    return {
        'topic': _text(block.get('topic')),
        'week': meta.get('week'),
        'introduction': _text(block.get('introduction')),
        'sections': sections,
        'key_words': key_words,
        'examples': _clean_list(block.get('examples')),
        'summary': ' '.join(_clean_list(block.get('summary'))),
        'review_questions': [_text(item.get('question')) for item in self_test],
        'notes_mode': mode,
        'content_status': _text(meta.get('content_status') or block.get('status')),
        'structured_blocks': {
            'rule': rule,
            'table': (
                {
                    'caption': _text(table.get('caption')),
                    'columns': _clean_list(table.get('columns')),
                    'rows': [
                        [_text(cell) for cell in row]
                        for row in (table.get('rows') or [])
                        if row
                    ],
                }
                if table_lines
                else None
            ),
            'worked_example': (
                {
                    'question': worked_question,
                    'steps': _clean_list(worked.get('steps')),
                    'answer': _text(worked.get('answer')),
                }
                if worked_question
                else None
            ),
            'misconceptions': [
                {
                    'wrong': _text(item.get('wrong')),
                    'right': _text(item.get('right')),
                }
                for item in misconceptions
            ],
            'self_test': [
                {
                    'question': _text(item.get('question')),
                    'answer': _text(item.get('answer')),
                }
                for item in self_test
            ],
        },
    }
