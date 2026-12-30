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
    _ASCII_THREE_SUB_RE,
    _CLASS_CODE_RE,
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

_ENGLISH_OUTCOME_STARTER_RE = re.compile(
    r'^(?:learners?|students?|pupils?)\s+(?:(?:will|should|must|can|may|are)\s+)*'
    r'(?:be\s+able\s+to\s+|can\b|will\b|should\b|must\b)',
    re.IGNORECASE,
)

# Parenthetical English glosses like "(landmarks)", "(cradle songs)", "(post office)"
_PARENTHETICAL_GLOSS_RE = re.compile(r'\(([A-Za-z][A-Za-z\s/\'-]{2,})\)')

# Extra English-only outcome verbs/words (no overlap with Twi/Fante/Ewe/Ga words)
_ENGLISH_OUTCOME_MARKERS = _ENGLISH_PHASE_MARKERS | frozenset({
    'can', 'able', 'define', 'state', 'name', 'list', 'compare', 'contrast',
    'classify', 'construct', 'present', 'recite', 'sing', 'compose', 'create',
    'design', 'evaluate', 'analyse', 'analyze', 'recognise', 'recognize',
    'common', 'specific', 'local', 'community', 'provided', 'essential',
    'elements', 'story', 'stories', 'short', 'original', 'clear', 'expressive',
    'location', 'directions', 'home', 'navigation', 'significant', 'places',
    'used', 'such', 'sketch', 'beginning', 'middle', 'end', 'draft', 'rhythm',
    'rhythms', 'importance', 'songs', 'cradle', 'lullaby', 'landmarks',
    'church', 'school', 'palace', 'office', 'post', 'words', 'word', 'guide',
    'match', 'label', 'determine', 'select', 'justify', 'predict', 'recall',
    'summarise', 'summarize', 'translate', 'pronounce', 'perform', 'dramatise',
    'dramatize', 'collaborate', 'their', 'within', 'using', 'how',
})

# Dialect-aware performance indicator specifications for Ghanaian Languages.
# Teachers may use any natural dialect learner opening (e.g. "Asuafo no betumi",
# "Asuafoɔ no bɛtumi", "Adesuafoɔ no bɛtumi", "Esuafo no botum", etc.).
GHANAIAN_LANGUAGE_OUTCOME_SPECS = {
    'Asante Twi': {
        'starter_frame': 'Asuafoɔ no bɛtumi',
        'accepted_openings': (
            'Asuafoɔ no bɛtumi',
            'Adesuafoɔ no bɛtumi',
            'Asuafo no betumi',
            'Adesuafo no betumi',
        ),
        'bloom_verbs_guide': (
            'Remember: abɔ din (name/list), akae (recall), aka (state), akenkan (read); '
            'Understand: akyerɛkyerɛ mu (explain), akyerɛ ase (describe/interpret), akyekyɛ mu (classify), abɔ mu mua (summarise); '
            'Apply: ato (sing), atwerɛ/akyerɛw (write), ayɛ (demonstrate), adi agorɔ (dramatise), ade adi dwuma (apply/use); '
            'Analyse: atoto ho (compare), akyerɛ nsonsonoe (contrast/distinguish), apɛnsɛmpɛnsɛm mu (analyse); '
            'Evaluate: abu atɛn (evaluate/judge), ayi (select), agye akyinnye (debate); '
            'Create: ahyehyɛ (compose/arrange), abɔ (create), atwerɛ (draft/write).'
        ),
        'vague_verbs_to_avoid': 'ate ase (understand alone), asua (learn), anya nimdeɛ (know)',
        'good_examples': (
            'Asuafoɔ no bɛtumi abɔ nkyea ahorow a wɔde di dwuma anɔpa, awia ne anwummere din.',
            'Asuafoɔ no bɛtumi akyerɛ mmuae a ɛfata ma anɔpa, awia ne anwummere nkyea biara.',
        ),
        'bad_examples': (
            'Asuafoɔ no bɛtumi abɔ maakye din.',
            'Asuafoɔ no bɛtumi abɔ maaha din.',
            'Asuafoɔ no bɛtumi abɔ maadwo din.',
        ),
        'json_placeholder': 'Asuafoɔ no bɛtumi [adeyɛ asɛm a yɛtumi hu] [adesua no mu nsɛm pɔtee].',
    },
    'Akuapem Twi': {
        'starter_frame': 'Asuafo no betumi',
        'accepted_openings': (
            'Asuafo no betumi',
            'Adesuafo no betumi',
            'Asuafoɔ no bɛtumi',
        ),
        'bloom_verbs_guide': (
            'Remember: abɔ din (name/list), akae (recall), aka (state), akenkan (read); '
            'Understand: akyerɛkyerɛ mu (explain), akyerɛ ase (describe/interpret), akyekyɛ mu (classify), abɔ tɔfa (summarise); '
            'Apply: ato (sing), akyerɛw (write), ayɛ (demonstrate), adi agoru (dramatise), ade adi dwuma (apply/use); '
            'Analyse: atoto ho (compare), akyerɛ nsonsonoe (contrast/distinguish), asusuw ho (analyse); '
            'Evaluate: abu atɛn (evaluate/judge), ayi (select), agye akyinnye (debate); '
            'Create: ahyehyɛ (compose/arrange), abɔ (create), akyerɛw (draft/write).'
        ),
        'vague_verbs_to_avoid': 'ate ase (understand alone), asua (learn), anya nimdeɛ (know)',
        'good_examples': (
            'Asuafo no betumi abɔ nkyea ahorow a wɔde di dwuma anɔpa, awia ne anwummere din.',
            'Asuafo no betumi akyerɛ mmuae a ɛfata ma anɔpa, awia ne anwummere nkyea biara.',
        ),
        'bad_examples': (
            'Asuafo no betumi abɔ maakye din.',
            'Asuafo no betumi abɔ maaha din.',
            'Asuafo no betumi abɔ maadwo din.',
        ),
        'json_placeholder': 'Asuafo no betumi [adeyɛ asɛm a yetumi hu] [adesua no mu nsɛm pɔtee].',
    },
    'Fante': {
        'starter_frame': 'Esuafo no botum',
        'accepted_openings': (
            'Esuafo no botum',
            'Adzesuafo no botum',
            'Esuafo botum',
        ),
        'bloom_verbs_guide': (
            'Remember: abɔ dzin (name/list), akaa (recall), aka (state), akenkan (read); '
            'Understand: akyerɛkyerɛ mu (explain), akyerɛ ase (describe/interpret), akyekyɛ mu (classify), abɔ mu mua (summarise); '
            'Apply: atow (sing), akyerɛw (write), ayɛ (demonstrate), edzi agor (dramatise), edze edzi dwuma (apply/use); '
            'Analyse: atoto ho (compare), akyerɛ nsonsonoe (contrast/distinguish), adwendwen ho (analyse); '
            'Evaluate: ebu atsɛn (evaluate/judge), eyi (select), agye ekyinnye (debate); '
            'Create: ahyehyɛ (compose/arrange), abɔ (create), akyerɛw (draft/write).'
        ),
        'vague_verbs_to_avoid': 'atse ase (understand alone), esua (learn), enya nyimdzee (know)',
        'good_examples': (
            'Esuafo no botum abɔ nkyia ahorow a wɔdze dzi dwuma anɔpa, ewia na ewimbir dzin.',
            'Esuafo no botum akyerɛ mbuae a ɔfata ma anɔpa, ewia na ewimbir nkyia biara.',
        ),
        'bad_examples': (
            'Esuafo no botum abɔ maakye dzin.',
            'Esuafo no botum abɔ maaha dzin.',
            'Esuafo no botum abɔ maadwo dzin.',
        ),
        'json_placeholder': 'Esuafo no botum [adeyɛ asɛm a wotum hu] [adzesua no mu nsɛm pɔtsee].',
    },
}

GHANAIAN_LANGUAGE_OUTCOME_STOP_WORDS = frozenset({
    'asuafo', 'asuafoɔ', 'adesuafo', 'adesuafoɔ', 'sukuufo', 'sukuufoɔ',
    'esuafo', 'adzesuafo', 'no', 'betumi', 'bɛtumi', 'botum', 'tumi',
    'a', 'wɔ', 'wɔde', 'wɔdze', 'ne', 'na', 'mu', 'so', 'ho', 'ma', 'ɛwɔ',
    'yɛ', 'de', 'dze', 'fa', 'afa',
})

GHANAIAN_LANGUAGE_STARTER_PREFIX_RE = re.compile(
    r'^(?:(?:a|e|ade|adze)?suafoɔ?|sukuufoɔ?|kasasuafoɔ?)\s+'
    r'(?:no\s+)?(?:b[eɛo]tumi|botum|tumi)\s+',
    re.IGNORECASE | re.UNICODE,
)


def get_ghanaian_language_outcome_spec(language_variant):
    """Return the dialect outcome spec for a canonical Ghanaian language variant."""
    normalized = normalize_ghanaian_language_variant(language_variant)
    if not normalized:
        return None
    if normalized in GHANAIAN_LANGUAGE_OUTCOME_SPECS:
        return GHANAIAN_LANGUAGE_OUTCOME_SPECS[normalized]
    return {
        'starter_frame': '',
        'accepted_openings': (),
        'bloom_verbs_guide': (
            f'Use authentic observable {normalized} action verbs matching the official '
            'NaCCA indicator thinking demand (Remember, Understand, Apply, Analyse, Evaluate, Create).'
        ),
        'vague_verbs_to_avoid': f'vague or unobservable {normalized} verbs meaning understand, know, appreciate, or learn',
        'good_examples': (),
        'bad_examples': (),
        'json_placeholder': f'[One complete measurable {normalized} learner outcome sentence.]',
    }


def build_ghanaian_language_pi_directive(subject_name, language_variant):
    """Return a strict 100% target-language mandate for Ghanaian Language performance indicators."""
    if not is_ghanaian_language_subject(subject_name):
        return ''

    normalized = normalize_ghanaian_language_variant(language_variant)
    if not normalized:
        return (
            'GHANAIAN LANGUAGE VARIANT REQUIREMENT:\n'
            'The teacher did not select a language variety. Do not silently substitute '
            'Asante, Akuapem or Fante dialect features.'
        )

    bgl_guidance = _bgl_orthography_hint(normalized)
    spec = get_ghanaian_language_outcome_spec(normalized)
    opening_rule = (
        f'- Begin each performance indicator naturally in {normalized} (for example, '
        f'"{spec["starter_frame"]} ..." or another natural {normalized} learner opening) '
        f'followed by an observable {normalized} action verb and specific lesson content.\n'
        if spec and spec.get('starter_frame') else
        f'- Write each performance indicator as one natural, measurable {normalized} sentence '
        f'describing what learners can do.\n'
    )
    return (
        f'GHANAIAN LANGUAGE PERFORMANCE INDICATOR MANDATE (100% {normalized.upper()}):\n'
        f'- Write EVERY performance indicator 100% in authentic {normalized} — NOT in English '
        f'and NOT as an English/Twi mix.\n'
        f'- NEVER start with "Learners can", "Students can", or "Pupils can".\n'
        f'- NEVER include English words, English sentences, or parenthetical English translations/glosses '
        f'such as "(landmarks)", "(cradle songs)", "(post office)", or "(school)".\n'
        f'{opening_rule}'
        f'- {bgl_guidance}\n'
        f'- Translate the official NaCCA curriculum concepts accurately into standard, '
        f'age-appropriate {normalized} without inventing unsupported facts or mistranslating terms.'
    )


def build_ghanaian_language_outcome_override(subject_name, language_variant):
    """Return a concise prompt override for lesson/outline/coverage templates."""
    if not is_ghanaian_language_subject(subject_name):
        return ''
    normalized = normalize_ghanaian_language_variant(language_variant)
    if not normalized:
        return ''
    spec = get_ghanaian_language_outcome_spec(normalized)
    starter_hint = (
        f' (e.g. "{spec["starter_frame"]} ...")'
        if spec and spec.get('starter_frame') else ''
    )
    return (
        f'PERFORMANCE INDICATOR LANGUAGE OVERRIDE (100% {normalized.upper()}): '
        f'This overrides any "Learners can" English sentence rule above. '
        f'Preserve teacher-approved {normalized} performance indicators verbatim; '
        f'for any AI-derived performance indicator, write it 100% in authentic {normalized}'
        f'{starter_hint} using proper BGL Unicode orthography, with ZERO English framing '
        f'and ZERO parenthetical English glosses.'
    )


def build_outcome_form_and_language_rules(subject_name, language_variant):
    """Return the FORM + GRAMMAR CHECK blocks for performance indicator drafting."""
    normalized = (
        normalize_ghanaian_language_variant(language_variant)
        if is_ghanaian_language_subject(subject_name) else None
    )
    if not normalized:
        return (
            'FORM\n'
            'Each indicator is exactly one sentence:\n'
            '"Learners can [one observable action verb] [specific, assessable content]."\n'
            'Use a verb that matches the thinking demand of the official NaCCA indicator.\n'
            'Prefer approved observable verbs such as identify, name, state, list, describe,\n'
            'explain, classify, compare, match, label, demonstrate, or determine. Never use\n'
            'understand, know, appreciate, learn, or comprehend.\n'
            '\n'
            'GRAMMAR CHECK (do this silently before answering)\n'
            'Reread every sentence. The verb must take its object directly and read as\n'
            'natural English. Constructions like "identify X to Y" are wrong: choose a verb\n'
            'that fits ("match X to Y", "state the group that celebrates X") or drop the\n'
            'idea. Fix or remove any sentence that is awkward or ungrammatical.'
        )

    spec = get_ghanaian_language_outcome_spec(normalized)
    bgl_guidance = _bgl_orthography_hint(normalized)
    starter_line = (
        f'"{spec["starter_frame"]} [observable {normalized} action verb] [specific, assessable content]."\n'
        f'(Use natural {normalized} learner phrasing consistently across the set.)\n'
        if spec and spec.get('starter_frame') else
        f'Write each indicator as one complete, observable {normalized} learner outcome sentence.\n'
    )
    return (
        f'FORM (100% {normalized.upper()})\n'
        f'Each indicator is exactly one complete sentence written 100% in authentic {normalized}:\n'
        f'{starter_line}'
        f'NEVER start with "Learners can" and NEVER insert English words or parenthetical English glosses.\n'
        f'Use an observable {normalized} action verb that matches the thinking demand of the official NaCCA indicator.\n'
        f'Recommended {normalized} observable verbs: {spec["bloom_verbs_guide"]}\n'
        f'Avoid vague/unobservable verbs such as {spec["vague_verbs_to_avoid"]}.\n'
        f'{bgl_guidance}\n'
        f'\n'
        f'GRAMMAR & ACCURACY CHECK (do this silently before answering)\n'
        f'Reread every sentence in {normalized}. Ensure every word is natural, idiomatic {normalized} '
        f'with correct BGL Unicode spelling (never ASCII substitutes like "3" for "ɛ"), '
        f'accurate {normalized} vocabulary for the curriculum concept, and ZERO English words or glosses.'
    )


def build_outcome_structure_example(subject_name, language_variant):
    """Return the STRUCTURE EXAMPLE block for performance indicator drafting."""
    normalized = (
        normalize_ghanaian_language_variant(language_variant)
        if is_ghanaian_language_subject(subject_name) else None
    )
    spec = get_ghanaian_language_outcome_spec(normalized) if normalized else None
    if not normalized or not spec or not spec.get('good_examples'):
        return (
            'STRUCTURE EXAMPLE (different topic, for form only)\n'
            'Good set for the indicator "Identify parts of a plant":\n'
            '- "Learners can name the main parts of a flowering plant."\n'
            '- "Learners can state the function of the root and the stem."\n'
            'Bad set (do not produce this pattern):\n'
            '- "Learners can identify the root as a part of a plant."\n'
            '- "Learners can identify the stem as a part of a plant."\n'
            '- "Learners can identify the leaf as a part of a plant."'
        )

    good_lines = '\n'.join(f'- "{item}"' for item in spec['good_examples'])
    bad_lines = '\n'.join(f'- "{item}"' for item in spec['bad_examples'])
    return (
        f'STRUCTURE EXAMPLE ({normalized}, different topic, for form only)\n'
        f'Good set for a greetings indicator:\n'
        f'{good_lines}\n'
        f'Bad set (do not produce this repetitive or mixed-English pattern):\n'
        f'{bad_lines}\n'
        f'- "Learners can kyerɛ anɔpa nkyea (morning greetings)."'
    )


def build_outcome_json_example(subject_name, language_variant):
    """Return the JSON shape example line for performance indicator drafting."""
    normalized = (
        normalize_ghanaian_language_variant(language_variant)
        if is_ghanaian_language_subject(subject_name) else None
    )
    spec = get_ghanaian_language_outcome_spec(normalized) if normalized else None
    if normalized and spec and spec.get('json_placeholder'):
        return f'{{"performance_indicators": ["{spec["json_placeholder"]}"]}}'
    return '{"performance_indicators": ["Learners can [observable verb] [specific content]."]}'


def _has_ascii_bgl_substitution(text):
    """Return True when ASCII '3' is used inside an alphabetic word (e.g. 'kyer3')."""
    if not isinstance(text, str):
        return False
    for match in _ASCII_THREE_SUB_RE.finditer(text):
        token = match.group(0)
        if _CLASS_CODE_RE.match(token):
            continue
        if re.fullmatch(
            r'\d+(?:cm|mm|km|kg|mg|ml|hr|hrs|min|mins|sec|secs|m|g|l|s)',
            token,
            re.IGNORECASE,
        ):
            continue
        return True
    return False


def _has_parenthetical_english_gloss(text):
    """Return True when text contains parenthetical English translations like '(landmarks)'."""
    if not isinstance(text, str):
        return False
    for match in _PARENTHETICAL_GLOSS_RE.finditer(text):
        inner = match.group(1).strip()
        # Ignore short uppercase abbreviations like (CC) or (GES)
        if inner.isupper() and len(inner) <= 5:
            continue
        inner_words = [token.casefold() for token in _WORD_TOKEN_RE.findall(inner)]
        if not inner_words:
            continue
        # Any English marker word or multi-word pure-ASCII lowercase phrase inside ()
        if any(word in _ENGLISH_OUTCOME_MARKERS for word in inner_words):
            return True
        if all(word.isascii() for word in inner_words) and any(
            ch.islower() for ch in inner
        ):
            return True
    return False


def _outcome_leaks_english(text):
    """Return a short reason string if an AI-drafted Ghanaian-language outcome leaks English."""
    if not isinstance(text, str) or not text.strip():
        return ''
    stripped = text.strip()
    if _ENGLISH_OUTCOME_STARTER_RE.match(stripped):
        return 'english_starter'
    if _has_parenthetical_english_gloss(stripped):
        return 'english_gloss'
    if _has_ascii_bgl_substitution(stripped):
        return 'ascii_bgl_substitution'
    words = [token.casefold() for token in _WORD_TOKEN_RE.findall(stripped)]
    if len(words) < 4:
        return ''
    hits = sum(1 for word in words if word in _ENGLISH_OUTCOME_MARKERS)
    ratio = hits / len(words)
    if hits >= 2 and ratio >= 0.18:
        return 'english_prose'
    return ''


def find_english_leaks_in_performance_indicators(indicators, subject_name, language_variant):
    """
    Detect Ghanaian Language AI-generated performance indicators that leak English
    framing ("Learners can"), English prose, parenthetical English glosses, or
    ASCII BGL substitutions.

    Returns a list of ``(index, text, reason)`` tuples (0-based index).
    """
    if (
        not is_ghanaian_language_subject(subject_name)
        or not normalize_ghanaian_language_variant(language_variant)
        or not isinstance(indicators, list)
    ):
        return []

    leaks = []
    for idx, item in enumerate(indicators):
        if not isinstance(item, str) or not item.strip():
            continue
        reason = _outcome_leaks_english(item)
        if reason:
            leaks.append((idx, item, reason))
    return leaks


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
