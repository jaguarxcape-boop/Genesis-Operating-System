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

from .prompting import read_prompt_text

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


def build_ghanaian_language_variant_directive(subject_name, language_variant):
    """Adds a strict Ghanaian language-variety guardrail to the lesson prompt."""
    if str(subject_name or '').strip().casefold() != 'ghanaian language':
        return ''

    allowed = {
        'asante twi': 'Asante Twi',
        'akuapem twi': 'Akuapem Twi',
        'fante': 'Fante',
        'fante twi': 'Fante',
    }
    key = str(language_variant or '').strip().casefold()
    normalized = allowed.get(key)
    if not normalized:
        return (
            'GHANAIAN LANGUAGE VARIANT REQUIREMENT:\n'
            'The teacher did not select a language variety. Do not silently substitute '
            'Asante, Akuapem or Fante dialect features. Clearly leave the language-specific '
            'terms blank or ask the teacher to select the taught variety.'
        )

    return (
        'GHANAIAN LANGUAGE VARIANT REQUIREMENT:\n'
        f"Generate all Ghanaian-language terms, names, examples, vocabulary and culturally specific "
        f"wording in authentic {normalized}. Do not silently mix in a different Akan/Twi variety or "
        f"translate every item into English. Preserve NaCCA's official meaning while expressing it "
        f"naturally in {normalized}, and give an English gloss only where it helps a learner."
    )
