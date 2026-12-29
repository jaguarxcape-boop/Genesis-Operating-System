"""Formatting and validation for lesson-sized, observable learner outcomes."""

import re
from difflib import SequenceMatcher


OBSERVABLE_ACTION_VERBS = {
    'act', 'add', 'advocate', 'analyse', 'analyze', 'apply', 'appraise', 'arrange',
    'assemble', 'assess', 'build', 'calculate', 'categorise', 'categorize', 'check',
    'choose', 'cite', 'classify', 'collect', 'communicate', 'compare', 'complete',
    'compose', 'compute', 'conduct', 'construct', 'contrast', 'convert', 'create',
    'critique', 'debate', 'define', 'demonstrate', 'derive', 'describe', 'design',
    'determine', 'develop', 'differentiate', 'discuss', 'distinguish', 'divide',
    'draft', 'dramatise', 'dramatize', 'draw', 'educate', 'estimate', 'evaluate',
    'examine', 'execute', 'exemplify', 'explain', 'explore', 'extract', 'factor',
    'formulate', 'generate', 'graph', 'group', 'identify', 'illustrate', 'infer',
    'inform', 'interpret', 'investigate', 'judge', 'justify', 'label', 'list',
    'locate', 'make', 'map', 'match', 'measure', 'mix', 'model', 'modify',
    'multiply', 'name', 'observe', 'operate', 'order', 'organise', 'organize',
    'outline', 'paint', 'paraphrase', 'participate', 'perform', 'plan', 'plant',
    'plot', 'practice', 'practise', 'predict', 'prepare', 'present', 'produce',
    'pronounce', 'propose', 'prove', 'read', 'recall', 'recite', 'recognise',
    'recognize', 'recommend', 'record', 'relate', 'report', 'represent', 'research',
    'respond', 'review', 'select', 'sequence', 'share', 'show', 'sing', 'sketch',
    'solve', 'sort', 'speak', 'state', 'subtract', 'summarise', 'summarize',
    'support', 'survey', 'test', 'trace', 'transcribe', 'translate', 'use',
    'verify', 'weave', 'write',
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


class PerformanceIndicatorValidationError(ValueError):
    """Structured ``ValueError`` carrying item location and an optional teacher-approvable fix."""

    def __init__(
        self,
        message,
        *,
        item_index=None,
        item_text='',
        invalid_verb='',
        suggested_replacement='',
    ):
        super().__init__(message)
        self.item_index = item_index
        self.item_text = item_text
        self.invalid_verb = invalid_verb
        self.suggested_replacement = suggested_replacement


def suggest_performance_indicator_fix(value):
    """Return a valid, observable rewrite of a teacher's outcome for explicit approval, or ''."""
    if not isinstance(value, str) or not value.strip():
        return ''

    candidate = re.sub(r'\s+', ' ', value.strip()).strip(' "\'')
    candidate = re.sub(r'^(?:[-*•]\s*|\d+[.)]\s*)', '', candidate)
    candidate = re.sub(
        r'^(?:By the end of (?:this|the) lesson,?\s*)',
        '',
        candidate,
        flags=re.IGNORECASE,
    )
    # Common phrasing errors teachers write:
    # "Learners can be able to identify...", "Learners should be able to...",
    # "Students/Pupils will/can/should..."
    candidate = re.sub(
        r'^(?:learners?|students?|pupils?)\s+(?:(?:will|should|must|can|may|are)\s+)*be\s+able\s+to\s+',
        'Learners can ',
        candidate,
        flags=re.IGNORECASE,
    )
    candidate = re.sub(
        r'^(?:learners?|students?|pupils?)\s+(?:should|must|will|can)\s+',
        'Learners can ',
        candidate,
        flags=re.IGNORECASE,
    )
    # Collapse multi-sentence input into one concise sentence joined with "; "
    candidate = candidate.rstrip(' .!?')
    if re.search(r'[.!?]\s+\S', candidate):
        candidate = re.sub(r'[.!?]+\s+', '; ', candidate)

    # First try without replacing the verb (e.g. "Learners can be able to identify..." -> "Learners can identify...")
    try:
        fixed = normalize_lesson_performance_indicator(
            candidate, repair_generated_verb=False, _suggest_fix=False,
        )
        if fixed.casefold() != value.strip().casefold():
            return fixed
    except ValueError:
        pass

    # Next try canonical replacement for known abstract verbs (understand -> explain, know -> state, etc.)
    try:
        action = re.match(r'^Learners can\s+([A-Za-z]+)\b', candidate, re.IGNORECASE)
        if action and action.group(1).lower() in GENERATED_VERB_REPLACEMENTS:
            fixed = normalize_lesson_performance_indicator(
                candidate, repair_generated_verb=True, _suggest_fix=False,
            )
            if fixed.casefold() != value.strip().casefold():
                return fixed
    except ValueError:
        pass

    return ''

_OUTCOME_COMPARISON_STOP_WORDS = {
    'a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'into', 'of', 'on',
    'or', 'the', 'their', 'this', 'to', 'using', 'with', 'learners', 'can',
}


def deduplicate_performance_indicators(values, *, existing=None, threshold=0.82):
    """Drop exact and very close repeated outcomes while preserving their first wording.

    This is a conservative guard for repeated AI drafts. It catches duplicate wording
    even when punctuation or the opening action verb changes; the prompt remains
    responsible for broader pedagogical overlap that text similarity cannot prove.
    """
    if not isinstance(values, list):
        return values, []

    kept = []
    comparison_set = [value for value in (existing or []) if isinstance(value, str)]
    removed = []
    for value in values:
        if not isinstance(value, str):
            kept.append(value)
            continue
        normalized = re.sub(r'[^a-z0-9]+', ' ', value.casefold()).strip()
        body = re.sub(r'^learners can\s+', '', normalized)
        body_tokens = [
            token for token in body.split()
            if token not in _OUTCOME_COMPARISON_STOP_WORDS
        ]
        duplicate_of = None
        for candidate in [*comparison_set, *kept]:
            if not isinstance(candidate, str):
                continue
            candidate_normalized = re.sub(r'[^a-z0-9]+', ' ', candidate.casefold()).strip()
            candidate_body = re.sub(r'^learners can\s+', '', candidate_normalized)
            candidate_tokens = [
                token for token in candidate_body.split()
                if token not in _OUTCOME_COMPARISON_STOP_WORDS
            ]
            if normalized == candidate_normalized:
                duplicate_of = candidate
                break
            left, right = set(body_tokens), set(candidate_tokens)
            token_similarity = (
                len(left & right) / len(left | right)
                if left or right else 1.0
            )
            sequence_similarity = SequenceMatcher(
                None, ' '.join(body_tokens), ' '.join(candidate_tokens),
            ).ratio()
            if max(token_similarity, sequence_similarity) >= threshold:
                duplicate_of = candidate
                break
        if duplicate_of is None:
            kept.append(value)
            comparison_set.append(value)
        else:
            removed.append({'indicator': value, 'kept_indicator': duplicate_of})
    return kept, removed


def normalize_lesson_performance_indicator(
    value, *, repair_generated_verb=False, _suggest_fix=True,
):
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
            suggested = suggest_performance_indicator_fix(value) if _suggest_fix else ''
            if verb in ABSTRACT_ACTION_VERBS:
                raise PerformanceIndicatorValidationError(
                    f'“{verb}” is not observable; choose a measurable action verb.',
                    item_text=value.strip(),
                    invalid_verb=verb,
                    suggested_replacement=suggested,
                )
            raise PerformanceIndicatorValidationError(
                f'“{verb}” is not an approved observable action verb for a lesson outcome.',
                item_text=value.strip(),
                invalid_verb=verb,
                suggested_replacement=suggested,
            )
        replacement = GENERATED_VERB_REPLACEMENTS.get(verb, 'identify')
        text = f'{text[:action.start(1)]}{replacement}{text[action.end(1):]}'
        verb = replacement

    text = text.rstrip(' .!?')
    if re.search(r'[.!?]\s+\S', text):
        raise PerformanceIndicatorValidationError(
            'Each lesson performance indicator must be exactly one sentence.',
            item_text=value.strip(),
            suggested_replacement=suggest_performance_indicator_fix(value) if _suggest_fix else '',
        )
    if len(text) <= len('Learners can ') + len(verb):
        raise PerformanceIndicatorValidationError(
            'Add specific lesson content to the performance indicator.',
            item_text=value.strip(),
        )
    return f'{text}.'


def normalize_lesson_performance_indicators(
    values, *, minimum=1, maximum=5, repair_generated_verbs=False,
):
    """Normalize and validate a bounded list of lesson outcomes."""
    if not isinstance(values, list) or not minimum <= len(values) <= maximum:
        raise PerformanceIndicatorValidationError(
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
            invalid_verb = getattr(exc, 'invalid_verb', '')
            suggested = getattr(exc, 'suggested_replacement', '') or (
                suggest_performance_indicator_fix(item) if isinstance(item, str) else ''
            )
            raise PerformanceIndicatorValidationError(
                f'{location}: {exc}',
                item_index=index,
                item_text=item.strip() if isinstance(item, str) else '',
                invalid_verb=invalid_verb,
                suggested_replacement=suggested,
            ) from exc
    return normalized


def validate_performance_indicators_against_context(
    values,
    context,
    *,
    approved_names=None,
):
    """Reject factual additions that are not named anywhere in approved context."""
    if not isinstance(context, str):
        return values, []

    context_normalized = context.casefold()
    approved_names_normalized = {
        str(name).strip().casefold()
        for name in (approved_names or [])
        if str(name).strip()
    }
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
            if (
                phrase.casefold() not in approved_names_normalized
                and phrase.casefold() not in context_normalized
            ):
                unsupported.append(phrase)

        if unsupported:
            rejected.append({
                'indicator': value,
                'unsupported_names': sorted(set(unsupported)),
            })
        else:
            accepted.append(value)
    return accepted, rejected
