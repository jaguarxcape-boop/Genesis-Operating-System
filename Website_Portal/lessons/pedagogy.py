"""
Subject-domain pedagogy directives for the lesson-planning engine.

GenesisOS plans lessons from Kindergarten to JHS across every subject, so no
single pedagogy can be baked into the generators. A Mathematics document with
no worked example, or a Language document with no vocabulary register, is not
usable in the classroom however faithful it is to the NaCCA indicator.

The engine therefore routes the requested subject to one of four pedagogy
domains and appends that domain's directive to the system prompt, which is what
makes one engine able to serve Mathematics, Languages, the Sciences and the
Humanities without any of them being served badly.

Like ``curriculum.py`` this module is deliberately data-only plus pure
functions: adding a subject must never require editing the generators.
"""

import re

from ai_coach_questions.ghanaian_language import (
    GHANAIAN_LANGUAGE_DIALECTS,
    is_ghanaian_language_subject,
)
from .prompting import read_prompt_text
from .richtext import note_to_text

DOMAIN_MATHEMATICS = 'mathematics'
DOMAIN_LANGUAGES = 'languages'
DOMAIN_SCIENCES = 'sciences'
DOMAIN_HUMANITIES = 'humanities'
DOMAIN_GENERAL = 'general'

DOMAIN_LABELS = {
    DOMAIN_MATHEMATICS: 'Mathematics & Numerical Studies',
    DOMAIN_LANGUAGES: 'Languages',
    DOMAIN_SCIENCES: 'Sciences, Computing & Technical Studies',
    DOMAIN_HUMANITIES: 'Humanities, Social Studies, RME & Creative Arts',
    DOMAIN_GENERAL: 'General',
}

# Router keywords, most specific domain first so the first hit wins. A keyword
# matches at a WORD boundary in the lowercased subject name, so a short language
# code cannot match inside an unrelated word ("ewe" in "weaving", "ga" inside a
# longer word) while a prefix still covers related names ("math" ->
# "Mathematics", "ict" -> "ICT").
SUBJECT_DOMAIN_KEYWORDS = (
    (DOMAIN_MATHEMATICS, (
        'mathematic', 'maths', 'math', 'numeracy', 'numerical',
        'statistic', 'algebra', 'geometry', 'trigonometry', 'calculus',
    )),
    (DOMAIN_LANGUAGES, (
        'language', 'english', 'literacy', 'literature', 'french',
        'twi', 'fante', 'fantse', 'ewe', 'dagbani', 'gonja', 'kasem', 'ga',
    )),
    (DOMAIN_SCIENCES, (
        'science', 'computing', 'computational thinking', 'ict',
        'information technology', 'technology', 'technical', 'vocational',
        'pre-tech', 'biology', 'chemistry', 'physics', 'agriculture',
        'home economics',
    )),
    (DOMAIN_HUMANITIES, (
        'social studies', 'history', 'geography', 'religious', 'rme', 'moral',
        'civic', 'citizenship', 'creative arts', 'creative art', 'music',
        'dance', 'drama', 'physical education', 'our world our people',
    )),
)

DOMAIN_DIRECTIVES = {
    DOMAIN_MATHEMATICS: read_prompt_text('pedagogy/subject/mathematics.txt'),
    DOMAIN_LANGUAGES: read_prompt_text('pedagogy/subject/languages.txt'),
    DOMAIN_SCIENCES: read_prompt_text('pedagogy/subject/sciences.txt'),
    DOMAIN_HUMANITIES: read_prompt_text('pedagogy/subject/humanities.txt'),
    DOMAIN_GENERAL: read_prompt_text('pedagogy/subject/general.txt'),
}

# Applies to every domain: the NaCCA exemplars are classroom activities, so they
# may be built upon but must never be pasted in as the finished content.
SHARED_DIRECTIVE_RULES = read_prompt_text('pedagogy/shared_rules.txt')


def _matches(name, keyword):
    """
    True when ``keyword`` starts a word inside the already-lowercased ``name``.

    A word-boundary prefix test (rather than a plain substring test) is what
    keeps the two-letter language codes safe: "ga" must match the Ga language
    but not sit inside another word, and "ewe" must not match "weaving".
    """
    return re.search(r'\b' + re.escape(keyword), name) is not None


def resolve_subject_domain(subject_name):
    """
    Returns the pedagogy domain constant for a subject name.

    Unknown or blank subjects route to ``DOMAIN_GENERAL`` so a subject that has
    not been classified yet still receives coherent guidance instead of none.
    """
    name = str(subject_name or '').strip().lower()
    if not name:
        return DOMAIN_GENERAL

    for domain, keywords in SUBJECT_DOMAIN_KEYWORDS:
        if any(_matches(name, keyword) for keyword in keywords):
            return domain

    return DOMAIN_GENERAL


def build_pedagogy_directive(subject_name):
    """
    Returns the pedagogy directive block appended to a generation system prompt.

    The subject name is echoed into the block so the model can see which subject
    triggered the directive, which keeps a mis-routed subject visible in the
    prompt rather than silent.
    """
    domain = resolve_subject_domain(subject_name)
    display_name = str(subject_name or '').strip() or 'unspecified'

    return (
        f'SUBJECT PEDAGOGY DIRECTIVE - {DOMAIN_LABELS[domain]}\n'
        f"(this document is for the subject '{display_name}', so apply the "
        f'following in addition to every rule above):\n'
        f'{DOMAIN_DIRECTIVES[domain].strip()}\n'
        f'{SHARED_DIRECTIVE_RULES.strip()}'
    )


_GHANAIAN_LANGUAGE_VARIANTS = {
    'asante twi': 'Asante Twi',
    'asante': 'Asante Twi',
    'ashanti twi': 'Asante Twi',
    'akuapem twi': 'Akuapem Twi',
    'akuapem': 'Akuapem Twi',
    'akwapem twi': 'Akuapem Twi',
    'fante': 'Fante',
    'fante twi': 'Fante',
    'mfantse': 'Fante',
    'ewe': 'Ewe',
    'eʋegbe': 'Ewe',
    'evegbe': 'Ewe',
    'ga': 'Ga',
    'dangme': 'Dangme',
    'dagbani': 'Dagbani',
    'gonja': 'Gonja',
    'kasem': 'Kasem',
    'nzema': 'Nzema',
    'dagaare': 'Dagaare',
    'kusaal': 'Kusaal',
}

_VARIANT_TO_DIALECT_SLUG = {
    'Asante Twi': 'asante_twi',
    'Akuapem Twi': 'akuapem_twi',
    'Fante': 'fante',
    'Ewe': 'ewe',
    'Ga': 'ga',
}

# High-confidence English-only function and pedagogy words (length >= 3, no overlap
# with common Twi/Fante/Ewe/Ga words; short 1-2 letter words and "were" omitted).
_ENGLISH_PHASE_MARKERS = frozenset({
    'the', 'and', 'with', 'from', 'that', 'this', 'these', 'those', 'their',
    'there', 'where', 'which', 'while', 'when', 'what', 'about', 'into',
    'through', 'during', 'before', 'after', 'between', 'under', 'above',
    'should', 'would', 'could', 'will', 'have', 'been', 'being', 'does', 'did',
    'learners', 'learner', 'students', 'student', 'pupils', 'pupil',
    'teacher', 'teachers', 'lesson', 'class', 'classroom', 'activity',
    'activities', 'exercise', 'exercises', 'homework', 'question', 'questions',
    'answer', 'answers', 'explain', 'explains', 'describe', 'describes',
    'identify', 'discuss', 'write', 'read', 'listen', 'speak', 'share',
    'group', 'groups', 'pairs', 'partner', 'partners', 'board', 'chalkboard',
    'notebook', 'notebooks', 'sentence', 'sentences', 'example', 'examples',
    'vocabulary', 'meaning', 'summary', 'plenary', 'review', 'introduce',
    'introduces', 'demonstrate', 'demonstrates', 'guide', 'guides',
    'encourage', 'encourages', 'complete', 'practice', 'practise', 'feedback',
    'correct', 'using', 'each', 'every', 'other', 'another', 'some', 'many',
    'more', 'most', 'very', 'also', 'then', 'first', 'second', 'finally',
    'today', 'previous', 'prior', 'knowledge', 'understanding', 'asks',
})

_WORD_TOKEN_RE = re.compile(r"[^\W\d_]+", re.UNICODE)


def normalize_ghanaian_language_variant(language_variant):
    """Return the canonical Ghanaian language variety label, or None if unset/unknown."""
    key = re.sub(r'\s+', ' ', str(language_variant or '').strip()).casefold()
    if not key:
        return None
    return _GHANAIAN_LANGUAGE_VARIANTS.get(key)


def _bgl_orthography_hint(normalized_variant):
    """Return BGL Unicode character guidance for a canonical Ghanaian language variant."""
    slug = _VARIANT_TO_DIALECT_SLUG.get(normalized_variant)
    spec = GHANAIAN_LANGUAGE_DIALECTS.get(slug) if slug else None
    if spec:
        return (
            f"Use standard {normalized_variant} Bureau of Ghana Languages (BGL) Unicode "
            f"orthography ({spec['bgl_display']}). {spec['guidance']} Never substitute "
            f"digits or ASCII lookalikes ('3' for 'ɛ', 'c' for 'ɔ', plain Latin letters "
            f"for special BGL letters)."
        )
    return (
        f"Use standard {normalized_variant} Bureau of Ghana Languages (BGL) Unicode "
        f"orthography consistently. Never substitute digits or ASCII lookalikes for "
        f"special BGL letters."
    )


def build_ghanaian_language_variant_directive(
    subject_name,
    language_variant,
    *,
    require_phases_in_target_language=False,
):
    """Adds a strict Ghanaian language-variety guardrail to the lesson prompt."""
    if not is_ghanaian_language_subject(subject_name):
        return ''

    normalized = normalize_ghanaian_language_variant(language_variant)
    if not normalized:
        return (
            'GHANAIAN LANGUAGE VARIANT REQUIREMENT:\n'
            'The teacher did not select a language variety. Do not silently substitute '
            'Asante, Akuapem or Fante dialect features. Clearly leave the language-specific '
            'terms blank or ask the teacher to select the taught variety.'
        )

    bgl_guidance = _bgl_orthography_hint(normalized)
    base_directive = (
        'GHANAIAN LANGUAGE VARIANT REQUIREMENT:\n'
        f"Generate all Ghanaian-language terms, names, examples, vocabulary and culturally specific "
        f"wording in authentic {normalized}. Do not silently mix in a different Akan/Twi or "
        f"Ghanaian language variety or translate every item into English. {bgl_guidance}"
    )

    if not require_phases_in_target_language:
        return (
            f'{base_directive} Preserve NaCCA\'s official meaning while expressing it '
            f'naturally in {normalized}, and give an English gloss only where it helps a learner.'
        )

    return (
        f'{base_directive}\n\n'
        f'PHASE 1, PHASE 2, AND PHASE 3 FULL-LANGUAGE MANDATE (CRITICAL OVERRIDE):\n'
        f'- The ENTIRE content of Phase 1, Phase 2, and Phase 3 MUST be written 100% in '
        f'authentic {normalized} — NOT in English.\n'
        f'- This STRICTLY OVERRIDES any general Languages pedagogy rule about adding English '
        f'glosses or translations beside local-language terms.\n'
        f'- Every prose string inside these phase fields MUST be exclusively in {normalized}:\n'
        f'  * Phase 1 (phase_1_starter): teacher_activities, learner_activities.\n'
        f'  * Phase 2 (phase_2_main_activities, detailed_student_notes, class_exercises): '
        f'every activity title, teacher_activities, learner_activities; '
        f'detailed_student_notes.title, every section heading, every point in sections[*].points; '
        f'every item in class_exercises.\n'
        f'  * Phase 3 (phase_3_reflection): summary_plenary, every item in '
        f'formative_assessment_questions, and every item in homework_or_project.\n'
        f'- Do NOT write English sentences, English teacher/learner instructions, English '
        f'questions, English board notes, English homework, or parenthetical English '
        f'glosses/translations anywhere inside Phase 1, Phase 2, or Phase 3.\n'
        f'- Keep ONLY the following schema values unchanged so validation succeeds: '
        f'JSON property keys, numeric or "X mins" durations, indicator_codes, and '
        f'core_competencies_applied (official NaCCA allowlist names).'
    )


def build_ghanaian_language_phase_reminder(subject_name, language_variant):
    """Return a concise user-prompt reminder enforcing 100% target-language phases."""
    if not is_ghanaian_language_subject(subject_name):
        return ''
    normalized = normalize_ghanaian_language_variant(language_variant)
    if not normalized:
        return ''
    slug = _VARIANT_TO_DIALECT_SLUG.get(normalized)
    spec = GHANAIAN_LANGUAGE_DIALECTS.get(slug) if slug else None
    bgl_display = spec['bgl_display'] if spec else 'genuine BGL Unicode letters'
    return (
        f'MANDATORY LANGUAGE RULE FOR ALL PHASES (100% {normalized.upper()}):\n'
        f'Write the ENTIRE content of Phase 1 (starter), Phase 2 (every main activity title, '
        f'teacher_activities, learner_activities, detailed_student_notes, and class_exercises), '
        f'and Phase 3 (summary_plenary, formative_assessment_questions, and homework_or_project) '
        f'100% in authentic {normalized} using proper Unicode orthography ({bgl_display}). '
        f'Write ZERO English prose, ZERO English instructions, and ZERO parenthetical English '
        f'translations inside Phase 1, Phase 2, or Phase 3. Keep only JSON keys, durations '
        f'("X mins"/integers), indicator_codes, and official core_competencies_applied names '
        f'in schema format.\n'
    )


def _text_leaks_english(text):
    """Return True when a prose string contains strong English-language leakage."""
    if not isinstance(text, str):
        return False
    words = [token.casefold() for token in _WORD_TOKEN_RE.findall(text)]
    if len(words) < 6:
        return False
    hits = sum(1 for word in words if word in _ENGLISH_PHASE_MARKERS)
    ratio = hits / len(words)
    return (hits >= 4 and ratio >= 0.12) or ratio >= 0.20


def find_english_leaks_in_phases(phases, subject_name, language_variant):
    """
    Detect Phase 1, 2, or 3 sections that still contain English prose in a
    Ghanaian Language lesson plan.

    Returns an ordered list of leaking phase names (subset of
    ``['phase_1_starter', 'phase_2_main_activities', 'phase_3_reflection']``).
    """
    if (
        not is_ghanaian_language_subject(subject_name)
        or not normalize_ghanaian_language_variant(language_variant)
        or not isinstance(phases, dict)
    ):
        return []

    leaking = []

    # Phase 1: Starter
    starter = phases.get('phase_1_starter')
    if isinstance(starter, dict):
        p1_fields = [
            str(starter.get('teacher_activities') or ''),
            str(starter.get('learner_activities') or ''),
        ]
        if any(_text_leaks_english(part) for part in p1_fields) or _text_leaks_english(' '.join(p1_fields)):
            leaking.append('phase_1_starter')

    # Phase 2: Main activities, board notes, and class exercises
    p2_leaks = False
    steps = phases.get('phase_2_main_activities')
    if isinstance(steps, list):
        step_parts = []
        for step in steps:
            if not isinstance(step, dict):
                continue
            title = str(step.get('title') or '')
            teacher = str(step.get('teacher_activities') or '')
            learner = str(step.get('learner_activities') or '')
            step_parts.extend([title, teacher, learner])
            if any(_text_leaks_english(part) for part in (title, teacher, learner)):
                p2_leaks = True
                break
        if not p2_leaks and _text_leaks_english(' '.join(step_parts)):
            p2_leaks = True

    if not p2_leaks:
        notes_text = note_to_text(phases.get('detailed_student_notes'))
        if _text_leaks_english(notes_text):
            p2_leaks = True

    if not p2_leaks:
        exercises = phases.get('class_exercises')
        if isinstance(exercises, list):
            exercise_strings = [str(item) for item in exercises if isinstance(item, str) and item.strip()]
            if any(_text_leaks_english(item) for item in exercise_strings) or _text_leaks_english(' '.join(exercise_strings)):
                p2_leaks = True

    if p2_leaks:
        leaking.append('phase_2_main_activities')

    # Phase 3: Reflection, formative questions, and homework
    reflection = phases.get('phase_3_reflection')
    if isinstance(reflection, dict):
        p3_parts = []
        plenary = str(reflection.get('summary_plenary') or '')
        if plenary.strip():
            p3_parts.append(plenary)
        formative = reflection.get('formative_assessment_questions')
        if isinstance(formative, list):
            for item in formative:
                text = item.get('question', item.get('prompt', '')) if isinstance(item, dict) else item
                if isinstance(text, str) and text.strip():
                    p3_parts.append(text)
        homework = reflection.get('homework_or_project')
        if isinstance(homework, list):
            for item in homework:
                if isinstance(item, str) and item.strip():
                    p3_parts.append(item)
        if any(_text_leaks_english(part) for part in p3_parts) or _text_leaks_english(' '.join(p3_parts)):
            leaking.append('phase_3_reflection')

    return leaking
