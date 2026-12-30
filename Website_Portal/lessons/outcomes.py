"""Formatting and validation for lesson-sized, observable learner outcomes."""

import re
from difflib import SequenceMatcher

from ai_coach_questions.ghanaian_language import (
    _ASCII_THREE_SUB_RE,
    _CLASS_CODE_RE,
    is_ghanaian_language_subject,
)
from .pedagogy import (
    GHANAIAN_LANGUAGE_OUTCOME_STOP_WORDS,
    GHANAIAN_LANGUAGE_STARTER_PREFIX_RE,
    _has_ascii_bgl_substitution,
    get_ghanaian_language_outcome_spec,
    normalize_ghanaian_language_variant,
)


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


_PLACEHOLDER_OUTCOME_VALUES = frozenset({
    'n/a', 'na', 'none', 'nil', 'tbd', 'todo', 'placeholder', '...', '-',
})

_UNICODE_WORD_RE = re.compile(r'[^\W\d_]+', re.UNICODE)
_UNICODE_TOKEN_RE = re.compile(r'[^\W_]+', re.UNICODE)
_ENGLISH_LEARNER_OPENING_RE = re.compile(
    r'^(?:learners?|students?|pupils?)\s+(?:(?:will|should|must|can|may|are)\s+)*'
    r'(?:be\s+able\s+to\s+|can\s+|will\s+|should\s+|must\s+)',
    re.IGNORECASE,
)


def _resolve_ghanaian_language_variant(subject_name='', language_variant=''):
    """Return canonical Ghanaian language variant when subject/variant is Ghanaian Language."""
    if not is_ghanaian_language_subject(subject_name):
        return None
    return (
        normalize_ghanaian_language_variant(language_variant)
        or normalize_ghanaian_language_variant(subject_name)
    )


def _replace_ascii_three_with_epsilon(text):
    """Suggest replacing ASCII '3' inside Twi/BGL alphabetic tokens with 'ɛ'."""
    def _sub(match):
        token = match.group(0)
        if _CLASS_CODE_RE.match(token):
            return token
        if re.fullmatch(
            r'\d+(?:cm|mm|km|kg|mg|ml|hr|hrs|min|mins|sec|secs|m|g|l|s)',
            token,
            re.IGNORECASE,
        ):
            return token
        return token.replace('3', 'ɛ')

    return _ASCII_THREE_SUB_RE.sub(_sub, text)


def suggest_performance_indicator_fix(value, *, subject_name='', language_variant=''):
    """Return a valid, observable rewrite of a teacher's outcome for explicit approval, or ''."""
    if not isinstance(value, str) or not value.strip():
        return ''

    target_variant = _resolve_ghanaian_language_variant(subject_name, language_variant)

    candidate = re.sub(r'\s+', ' ', value.strip()).strip(' "\'')
    candidate = re.sub(r'^(?:[-*•]\s*|\d+[.)]\s*)', '', candidate)
    candidate = re.sub(
        r'^(?:By the end of (?:this|the) lesson,?\s*)',
        '',
        candidate,
        flags=re.IGNORECASE,
    )

    if target_variant and not _ENGLISH_LEARNER_OPENING_RE.match(candidate):
        repaired = _replace_ascii_three_with_epsilon(candidate)
        repaired = repaired.rstrip(' .!?')
        if re.search(r'[.!?]\s+\S', repaired):
            repaired = re.sub(r'[.!?]+\s+', '; ', repaired)
        try:
            fixed = normalize_lesson_performance_indicator(
                repaired,
                repair_generated_verb=False,
                _suggest_fix=False,
                subject_name=subject_name,
                language_variant=language_variant,
            )
            if fixed.casefold() != value.strip().casefold():
                return fixed
        except ValueError:
            pass
        return ''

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
            candidate,
            repair_generated_verb=False,
            _suggest_fix=False,
            subject_name=subject_name,
            language_variant=language_variant,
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
                candidate,
                repair_generated_verb=True,
                _suggest_fix=False,
                subject_name=subject_name,
                language_variant=language_variant,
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


def _outcome_comparison_parts(value, *, include_ghanaian_stop_words=False):
    """Tokenize an outcome preserving BGL Unicode letters (ɛ, ɔ, ɖ, ƒ, ɣ, ŋ, ʋ)."""
    normalized = ' '.join(_UNICODE_TOKEN_RE.findall(str(value or '').casefold()))
    body = re.sub(r'^learners can\s+', '', normalized)
    body = GHANAIAN_LANGUAGE_STARTER_PREFIX_RE.sub('', body)
    stop_words = (
        _OUTCOME_COMPARISON_STOP_WORDS | GHANAIAN_LANGUAGE_OUTCOME_STOP_WORDS
        if include_ghanaian_stop_words
        else _OUTCOME_COMPARISON_STOP_WORDS
    )
    tokens = [token for token in body.split() if token not in stop_words]
    return normalized, tokens


def deduplicate_performance_indicators(
    values, *, existing=None, threshold=0.82, subject_name='', language_variant='',
):
    """Drop exact and very close repeated outcomes while preserving their first wording.

    This is a conservative guard for repeated AI drafts. It catches duplicate wording
    even when punctuation or the opening action verb changes; the prompt remains
    responsible for broader pedagogical overlap that text similarity cannot prove.
    """
    if not isinstance(values, list):
        return values, []

    use_ghanaian_stop_words = bool(
        _resolve_ghanaian_language_variant(subject_name, language_variant)
        or any(
            isinstance(item, str) and GHANAIAN_LANGUAGE_STARTER_PREFIX_RE.match(item.strip())
            for item in [*values, *(existing or [])]
        )
    )

    kept = []
    comparison_set = [value for value in (existing or []) if isinstance(value, str)]
    removed = []
    for value in values:
        if not isinstance(value, str):
            kept.append(value)
            continue
        normalized, body_tokens = _outcome_comparison_parts(
            value, include_ghanaian_stop_words=use_ghanaian_stop_words,
        )
        duplicate_of = None
        for candidate in [*comparison_set, *kept]:
            if not isinstance(candidate, str):
                continue
            candidate_normalized, candidate_tokens = _outcome_comparison_parts(
                candidate, include_ghanaian_stop_words=use_ghanaian_stop_words,
            )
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
            is_duplicate = token_similarity >= threshold
            if not is_duplicate and sequence_similarity >= threshold:
                if not use_ghanaian_stop_words:
                    is_duplicate = True
                else:
                    left_only = sorted(left - right)
                    right_only = sorted(right - left)
                    if not left_only or not right_only:
                        is_duplicate = True
                    else:
                        diff_ratio = SequenceMatcher(
                            None, ' '.join(left_only), ' '.join(right_only),
                        ).ratio()
                        is_duplicate = diff_ratio >= 0.6
            if is_duplicate:
                duplicate_of = candidate
                break
        if duplicate_of is None:
            kept.append(value)
            comparison_set.append(value)
        else:
            removed.append({'indicator': value, 'kept_indicator': duplicate_of})
    return kept, removed


def _normalize_ghanaian_language_outcome(
    text, *, raw_value, target_variant, _suggest_fix=True,
    subject_name='', language_variant='',
):
    """Validate and normalize a target-language (e.g. Twi/Fante/Ewe/Ga) outcome sentence.

    Accepts any natural dialect learner opening (e.g. "Asuafo no betumi ...",
    "Asuafoɔ no bɛtumi ...", "Adesuafoɔ no bɛtumi ...", "Esuafo no botum ...")
    without forcing English framing or an English verb allowlist.
    """
    if text.casefold().rstrip(' .!?') in _PLACEHOLDER_OUTCOME_VALUES:
        raise PerformanceIndicatorValidationError(
            f'Write a specific, measurable {target_variant} performance indicator.',
            item_text=raw_value,
        )

    if _has_ascii_bgl_substitution(text):
        suggested = (
            suggest_performance_indicator_fix(
                raw_value, subject_name=subject_name, language_variant=language_variant,
            )
            if _suggest_fix else ''
        )
        raise PerformanceIndicatorValidationError(
            f'Use proper {target_variant} BGL Unicode spelling (for example “ɛ” instead of “3”).',
            item_text=raw_value,
            suggested_replacement=suggested,
        )

    cleaned = text.rstrip(' .!?')
    if re.search(r'[.!?]\s+\S', cleaned):
        raise PerformanceIndicatorValidationError(
            'Each lesson performance indicator must be exactly one sentence.',
            item_text=raw_value,
            suggested_replacement=(
                suggest_performance_indicator_fix(
                    raw_value, subject_name=subject_name, language_variant=language_variant,
                )
                if _suggest_fix else ''
            ),
        )

    words = _UNICODE_WORD_RE.findall(cleaned)
    if len(words) < 3 or len(cleaned) < 12:
        raise PerformanceIndicatorValidationError(
            f'Add specific lesson content to this {target_variant} performance indicator.',
            item_text=raw_value,
        )
    return f'{cleaned}.'


def normalize_lesson_performance_indicator(
    value,
    *,
    repair_generated_verb=False,
    _suggest_fix=True,
    subject_name='',
    language_variant='',
):
    """Return one measurable outcome sentence.

    For non-Ghanaian-Language subjects this enforces ``Learners can + observable verb + context``.
    For Ghanaian Language subjects with a selected language variety, authentic target-language
    outcomes (with any natural dialect learner opening such as "Asuafo no betumi...",
    "Asuafoɔ no bɛtumi...", "Adesuafoɔ no bɛtumi...", "Esuafo no botum...") are accepted and
    preserved, valid pure-English outcomes remain accepted for backward compatibility, and
    mixed English+target-language hybrids (e.g. "Learners can kyerɛ...") are rejected clearly.
    """
    if not isinstance(value, str) or not value.strip():
        raise ValueError('A lesson performance indicator must be non-empty text.')

    raw_value = value.strip()
    text = re.sub(r'\s+', ' ', raw_value).strip(' "\'')
    text = re.sub(r'^(?:[-*•]\s*|\d+[.)]\s*)', '', text)
    text = re.sub(
        r'^(?:By the end of (?:this|the) lesson,?\s*)',
        '',
        text,
        flags=re.IGNORECASE,
    )

    target_variant = _resolve_ghanaian_language_variant(subject_name, language_variant)
    if target_variant:
        if not _ENGLISH_LEARNER_OPENING_RE.match(text):
            return _normalize_ghanaian_language_outcome(
                text,
                raw_value=raw_value,
                target_variant=target_variant,
                _suggest_fix=_suggest_fix,
                subject_name=subject_name,
                language_variant=language_variant,
            )

        # Starts with an English learner prefix ("Learners can ..."): detect English+Twi hybrids
        normalized_prefix = re.sub(
            r'^(?:learners?|students?|pupils?)\s+(?:(?:will|should|must|can|may|are)\s+)*be\s+able\s+to\s+',
            'Learners can ',
            text,
            flags=re.IGNORECASE,
        )
        normalized_prefix = re.sub(
            r'^(?:learners?|students?|pupils?)\s+(?:should|must|will|can)\s+',
            'Learners can ',
            normalized_prefix,
            flags=re.IGNORECASE,
        )
        first_token_match = re.match(r'^Learners can\s+([^\W\d_]+)', normalized_prefix, re.UNICODE)
        if first_token_match:
            first_word = first_token_match.group(1)
            first_lower = first_word.lower()
            is_known_english_verb = (
                first_word.isascii()
                and (first_lower in OBSERVABLE_ACTION_VERBS or first_lower in ABSTRACT_ACTION_VERBS)
            )
            if not is_known_english_verb:
                spec = get_ghanaian_language_outcome_spec(target_variant)
                starter_hint = (
                    f' (for example, “{spec["starter_frame"]} ...”)'
                    if spec and spec.get('starter_frame') else ''
                )
                raise PerformanceIndicatorValidationError(
                    f'Do not mix “Learners can” with {target_variant}. '
                    f'Write the complete performance indicator in {target_variant}{starter_hint} '
                    f'or in complete English.',
                    item_text=raw_value,
                    invalid_verb=first_word,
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
            suggested = (
                suggest_performance_indicator_fix(
                    value, subject_name=subject_name, language_variant=language_variant,
                )
                if _suggest_fix else ''
            )
            if verb in ABSTRACT_ACTION_VERBS:
                raise PerformanceIndicatorValidationError(
                    f'“{verb}” is not observable; choose a measurable action verb.',
                    item_text=raw_value,
                    invalid_verb=verb,
                    suggested_replacement=suggested,
                )
            raise PerformanceIndicatorValidationError(
                f'“{verb}” is not an approved observable action verb for a lesson outcome.',
                item_text=raw_value,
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
            item_text=raw_value,
            suggested_replacement=(
                suggest_performance_indicator_fix(
                    value, subject_name=subject_name, language_variant=language_variant,
                )
                if _suggest_fix else ''
            ),
        )
    if len(text) <= len('Learners can ') + len(verb):
        raise PerformanceIndicatorValidationError(
            'Add specific lesson content to the performance indicator.',
            item_text=raw_value,
        )
    return f'{text}.'


def normalize_lesson_performance_indicators(
    values,
    *,
    minimum=1,
    maximum=5,
    repair_generated_verbs=False,
    subject_name='',
    language_variant='',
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
                subject_name=subject_name,
                language_variant=language_variant,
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
                suggest_performance_indicator_fix(
                    item, subject_name=subject_name, language_variant=language_variant,
                )
                if isinstance(item, str) else ''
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
    subject_name='',
    language_variant='',
):
    """Reject factual additions that are not named anywhere in approved context."""
    if not isinstance(context, str):
        return values, []

    target_variant = _resolve_ghanaian_language_variant(subject_name, language_variant)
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
        if target_variant and not sentence_prefix.match(value):
            stripped = GHANAIAN_LANGUAGE_STARTER_PREFIX_RE.sub('', value, count=1).strip()
            if stripped == value.strip():
                # Strip sentence-initial capitalized word so normal sentence capitalization
                # in any dialect is never mistaken for an unsupported proper noun.
                stripped = re.sub(r'^\S+\s+', '', stripped, count=1).strip()
            text_without_prefix = stripped
        else:
            text_without_prefix = sentence_prefix.sub('', value, count=1).strip()

        proper_nouns = re.findall(
            r"(?<!\w)[A-Z][A-Za-z]*(?:[\u2019-][A-Za-z]+)*(?:\s+[A-Z][A-Za-z]*)*(?!\w)",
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
