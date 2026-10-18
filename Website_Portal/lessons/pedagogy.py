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
    DOMAIN_MATHEMATICS: """
1. Teach through the Concrete-Pictorial-Abstract (CPA) progression: start from
   real objects and manipulatives, move to drawings or diagrams, and only then
   use symbols and numbers.
2. Every concept MUST carry at least one fully worked example with explicit,
   numbered calculation steps and the final answer stated on its own line.
3. State plainly the formulas, mathematical rules, definitions and operational
   algorithms the learner needs, then show exactly how each one is applied.
4. Exercises MUST combine direct computational practice with applied word
   problems drawn from everyday Ghanaian contexts (market, farm, school,
   transport, household).
5. Always show units and check the answer, and name the common computational
   errors a learner at this level is likely to make.
""",
    DOMAIN_LANGUAGES: """
1. Structure the content around the four core skills: Listening, Speaking,
   Reading and Writing.
2. Provide an explicit VOCABULARY REGISTER. Each entry has three parts:
   Word/Term | Meaning or Translation | Sample model sentence.
3. Teach grammar rules, syntax, conjugations and literary devices through
   explicit model sentences, then state the common mistakes to avoid.
4. Grammar and usage explanations MUST be followed by practice in sentence
   construction, grammar drills or dialogue completion.
5. Where the level's language policy is L1-first, give the English gloss beside
   the local-language term so the learner can carry both.
""",
    DOMAIN_SCIENCES: """
1. Teach through scientific inquiry: observation, hypothesis, procedure,
   evidence and conclusion.
2. List the apparatus, tools or digital system components required, then give
   the procedure as numbered, step-by-step actions.
3. State the safety precautions that apply before any practical, hands-on or
   equipment-based step.
4. Describe the observable principles involved and how each system, process or
   component functions.
5. Connect the concept to real-world Ghanaian applications and to the learner's
   own environment.
""",
    DOMAIN_HUMANITIES: """
1. Break the topic into structured thematic points and define each one plainly
   before elaborating.
2. Anchor every concept in moral values, civic responsibility, historical
   context or cultural relevance.
3. Present real-world case scenarios and ask the learner to reason about them
   rather than only recalling facts.
4. Include reflective discussion prompts or creative expression tasks so the
   learner connects the idea to their own community.
""",
    DOMAIN_GENERAL: """
1. State definitions, facts and key terms explicitly before elaborating on them.
2. Where the subject has procedures, present them as numbered steps; where it
   has rules, state them; where it has examples, give them.
3. Keep every statement grounded in the authoritative NaCCA context provided.
""",
}

# Applies to every domain: the NaCCA exemplars are classroom activities, so they
# may be built upon but must never be pasted in as the finished content.
SHARED_DIRECTIVE_RULES = """
Whatever the domain, transform the Official Exemplars into structured, teachable
content of your own. Do NOT copy exemplar bullet points verbatim into the output.

TEACHING AND LEARNING MATERIALS - GHANAIAN BASIC-SCHOOL REALITY:
- Recommend materials that a typical Ghanaian basic school can reasonably access,
  such as a chalkboard and chalk, learners' exercise books and pencils, teacher-made
  drawings, locally available natural objects, and clean reusable household packaging.
  Do not assume the school has sticky notes, magnifying glasses, specialist kits,
  reliable internet, a projector, or enough devices for every learner.
- Before naming a specialist or costly item as required, consider whether the learning
  goal can be met with a safe, low-cost local substitute. Examples: draw a large
  magnified view on the board instead of requiring a magnifying glass; use reusable
  cardboard or scrap paper cards instead of sticky notes; use clean bottle tops,
  seeds, stones, sticks, or locally available objects as counters or manipulatives.
- When a specialist item would add real value, list it as optional and name a specific
  DIY or locally sourced substitute. Make clear which materials the teacher actually
  needs to prepare; do not make learners buy or bring supplies.
- Use substitutes only when they fit the subject and learning objective. Keep all
  reused materials clean and age-appropriate, and avoid sharp, toxic, contaminated, or
  otherwise unsafe materials. Do not claim a resource is locally available unless it
  is a common classroom item or described as an option to check locally.
- Ensure every material named in the lesson's activities appears in the materials
  list, and ensure the activities still work with the stated low-cost substitute.
"""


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
