"""Formatting and validation for lesson-sized, observable learner outcomes."""

import re


OBSERVABLE_ACTION_VERBS = {
    'act', 'add', 'analyse', 'analyze', 'apply', 'arrange', 'assemble', 'build',
    'calculate', 'categorise', 'categorize', 'check', 'choose', 'cite', 'classify',
    'collect', 'compare', 'complete', 'compose', 'compute', 'conduct', 'construct',
    'contrast', 'convert', 'create', 'demonstrate', 'derive', 'describe', 'design',
    'determine', 'differentiate', 'discuss', 'divide', 'draw', 'estimate', 'evaluate', 'examine',
    'execute', 'exemplify', 'explain', 'extract', 'factor', 'generate', 'graph',
    'group', 'identify', 'illustrate', 'infer', 'interpret', 'investigate', 'judge',
    'justify', 'label', 'list', 'map', 'measure', 'mix',
    'match', 'model', 'multiply', 'name', 'observe', 'operate', 'order', 'organise',
    'organize', 'outline', 'paint', 'paraphrase', 'perform', 'plan', 'plant',
    'plot', 'predict', 'prepare', 'present', 'produce', 'pronounce', 'prove',
    'read', 'recall', 'recite', 'recognise', 'recognize', 'record', 'relate', 'represent',
    'select', 'sequence', 'show', 'sing', 'sketch', 'solve', 'sort', 'speak',
    'state', 'subtract', 'summarise', 'summarize', 'support', 'test', 'trace',
    'transcribe', 'translate', 'use', 'verify', 'weave', 'write',
}

ABSTRACT_ACTION_VERBS = {
    'appreciate', 'comprehend', 'know', 'learn', 'understand',
}

GENERATED_VERB_REPLACEMENTS = {
    'appreciate': 'describe',
    'comprehend': 'explain',
    'know': 'state',
    'learn': 'demonstrate',
    'understand': 'explain',
}


def normalize_lesson_performance_indicator(value, *, repair_generated_verb=False):
    """Return one sentence using ``Learners can + observable verb + context``."""
    if not isinstance(value, str) or not value.strip():
        raise ValueError('A lesson performance indicator must be non-empty text.')

    text = re.sub(r'\s+', ' ', value.strip()).strip(' "\'')
    text = re.sub(r'^(?:[-*•]\s*|\d+[.)]\s*)', '', text)
    text = re.sub(
        r'^(?:By the end of (?:this|the) lesson,?\s*)',
        '',
        text,
        flags=re.IGNORECASE,
    )

    text = re.sub(
        r'^learners?\s+will\s+be\s+able\s+to\s+',
        'Learners can ',
        text,
        flags=re.IGNORECASE,
    )
    text = re.sub(
        r'^learners?\s+can\s+',
        'Learners can ',
        text,
        flags=re.IGNORECASE,
    )
    if not text.startswith('Learners can '):
        learner_action = re.match(r'^learners?\s+([A-Za-z]+)\s+', text, re.IGNORECASE)
        if learner_action:
            text = f'Learners can {text[learner_action.start(1):]}'
        else:
            text = f'Learners can {text[0].lower()}{text[1:]}'

    action = re.match(r'^Learners can\s+([A-Za-z]+)\b', text)
    if not action:
        raise ValueError('Use “Learners can” followed by one observable action verb.')
    verb = action.group(1).lower()
    if verb in ABSTRACT_ACTION_VERBS or verb not in OBSERVABLE_ACTION_VERBS:
        if not repair_generated_verb:
            if verb in ABSTRACT_ACTION_VERBS:
                raise ValueError(
                    f'“{verb}” is not observable; choose a measurable action verb.'
                )
            raise ValueError(
                f'“{verb}” is not an approved observable action verb for a lesson outcome.'
            )
        replacement = GENERATED_VERB_REPLACEMENTS.get(verb, 'identify')
        text = f'{text[:action.start(1)]}{replacement}{text[action.end(1):]}'
        verb = replacement

    text = text.rstrip(' .!?')
    if re.search(r'[.!?]\s+\S', text):
        raise ValueError('Each lesson performance indicator must be exactly one sentence.')
    if len(text) <= len('Learners can ') + len(verb):
        raise ValueError('Add specific lesson content to the performance indicator.')
    return f'{text}.'


def normalize_lesson_performance_indicators(
    values, *, minimum=1, maximum=5, repair_generated_verbs=False,
):
    """Normalize and validate a bounded list of lesson outcomes."""
    if not isinstance(values, list) or not minimum <= len(values) <= maximum:
        raise ValueError(
            f'Provide between {minimum} and {maximum} lesson performance indicators.'
        )
    normalized = []
    for index, item in enumerate(values, start=1):
        try:
            normalized.append(normalize_lesson_performance_indicator(
                item,
                repair_generated_verb=repair_generated_verbs,
            ))
        except ValueError as exc:
            if isinstance(item, str) and item.strip():
                source = re.sub(r'\s+', ' ', item.strip())
                if len(source) > 90:
                    source = f'{source[:87].rstrip()}...'
                location = f'Performance indicator {index} ("{source}")'
            else:
                location = f'Performance indicator {index}'
            raise ValueError(f'{location}: {exc}') from exc
    return normalized


def validate_performance_indicators_against_context(values, context):
    """Reject factual additions that are not named anywhere in approved context."""
    if not isinstance(context, str):
        return values, []

    context_normalized = context.casefold()
    rejected = []
    accepted = []
    sentence_prefix = re.compile(r'^Learners can\b(?:\s+\w+\b)?', re.IGNORECASE)

    for value in values:
        text_without_prefix = sentence_prefix.sub('', value, count=1).strip()
        proper_nouns = re.findall(
            r"\b[A-Z][A-Za-z]*(?:[\u2019-][A-Za-z]+)*(?:\s+[A-Z][A-Za-z]*)*",
            text_without_prefix,
        )
        unsupported = []
        for phrase in proper_nouns:
            if phrase.casefold() not in context_normalized:
                unsupported.append(phrase)

        if unsupported:
            rejected.append({
                'indicator': value,
                'unsupported_names': sorted(set(unsupported)),
            })
        else:
            accepted.append(value)
    return accepted, rejected
