export const BLOOM_ACTION_VERB_GROUPS = Object.freeze([
  {
    id: 'remember',
    label: 'Remember',
    description: 'Retrieve facts and recognize information',
    verbs: 'cite define identify label list locate name observe read recall recite recognise recognize state'.split(' '),
  },
  {
    id: 'understand',
    label: 'Understand',
    description: 'Explain meaning and show comprehension',
    verbs: 'categorise categorize classify communicate describe discuss exemplify explain illustrate inform interpret match order paraphrase relate report represent sequence share summarise summarize translate'.split(' '),
  },
  {
    id: 'apply',
    label: 'Apply',
    description: 'Use knowledge, methods, or skills',
    verbs: 'act add apply calculate collect complete compute conduct convert demonstrate dramatise dramatize draw educate execute graph map measure mix multiply operate participate perform plant plot practice practise pronounce record respond show sing solve speak subtract survey transcribe use'.split(' '),
  },
  {
    id: 'analyze',
    label: 'Analyze',
    description: 'Examine parts, patterns, and relationships',
    verbs: 'analyse analyze compare contrast derive determine differentiate distinguish divide examine explore extract factor group infer investigate organise organize outline predict research sort trace'.split(' '),
  },
  {
    id: 'evaluate',
    label: 'Evaluate',
    description: 'Judge ideas using evidence or criteria',
    verbs: 'advocate appraise assess check choose critique debate estimate evaluate judge justify prove recommend review select support test verify'.split(' '),
  },
  {
    id: 'create',
    label: 'Create',
    description: 'Produce or plan something new',
    verbs: 'arrange assemble build compose construct create design develop draft formulate generate make model modify paint plan prepare present produce propose sketch weave write'.split(' '),
  },
].map((group) => Object.freeze({
  ...group,
  verbs: Object.freeze(group.verbs),
})));

export const ACTION_VERBS = Object.freeze(
  BLOOM_ACTION_VERB_GROUPS.flatMap(({ verbs }) => verbs),
);

const ACTION_VERB_SET = new Set(ACTION_VERBS);

const GHANAIAN_SUBJECT_RE = /\b(ghanaian\s+languages?(?:\s+and\s+culture)?|asante\s+twi|akuapem\s+twi|mfantse|fante|akan|twi|ewe|eʋegbe|ga|dangme|dagbani|gonja|kasem|nzema|dagaare|kusaal)\b/i;

const VARIANT_ALIASES = Object.freeze({
  'asante twi': 'Asante Twi',
  asante: 'Asante Twi',
  'ashanti twi': 'Asante Twi',
  'akuapem twi': 'Akuapem Twi',
  akuapem: 'Akuapem Twi',
  'akwapem twi': 'Akuapem Twi',
  fante: 'Fante',
  'fante twi': 'Fante',
  mfantse: 'Fante',
  ewe: 'Ewe',
  'eʋegbe': 'Ewe',
  ga: 'Ga',
});

export const GHANAIAN_OUTCOME_CONFIGS = Object.freeze({
  'Asante Twi': Object.freeze({
    variant: 'Asante Twi',
    starterFrame: 'Asuafoɔ no bɛtumi',
    placeholder: 'e.g. Asuafoɔ no bɛtumi akyerɛkyerɛ... (or Asuafo no betumi...)',
    exampleSentence: 'Asuafoɔ no bɛtumi abɔ nkyea ahorow a wɔde di dwuma anɔpa, awia ne anwummere din.',
    bglChars: Object.freeze(['ɛ', 'Ɛ', 'ɔ', 'Ɔ']),
    verbGroups: Object.freeze([
      {
        id: 'remember',
        label: 'Remember · Nkae',
        description: 'Bɔ din, kae, anaa kenkan nsɛm',
        verbs: [
          { value: 'abɔ din', gloss: 'name / list' },
          { value: 'akae', gloss: 'recall' },
          { value: 'aka', gloss: 'state / say' },
          { value: 'akenkan', gloss: 'read' },
          { value: 'ahu', gloss: 'identify' },
        ],
      },
      {
        id: 'understand',
        label: 'Understand · Nteaseɛ',
        description: 'Kyerɛkyerɛ mu, kyerɛ ase, anaa kyekyɛ mu',
        verbs: [
          { value: 'akyerɛkyerɛ mu', gloss: 'explain' },
          { value: 'akyerɛ ase', gloss: 'describe / interpret' },
          { value: 'akyekyɛ mu', gloss: 'classify' },
          { value: 'abɔ nkɔmmɔ afa', gloss: 'discuss' },
          { value: 'abɔ mu mua', gloss: 'summarise' },
        ],
      },
      {
        id: 'apply',
        label: 'Apply · Dwumadie',
        description: 'Fa nimdeɛ no di dwuma wɔ dwumadi mu',
        verbs: [
          { value: 'ato', gloss: 'sing' },
          { value: 'atwerɛ', gloss: 'write' },
          { value: 'akyerɛw', gloss: 'write' },
          { value: 'ayɛ', gloss: 'demonstrate' },
          { value: 'adi agorɔ', gloss: 'dramatise' },
          { value: 'ade adi dwuma', gloss: 'use / apply' },
        ],
      },
      {
        id: 'analyze',
        label: 'Analyze · Mpɛnsɛmpɛnsɛmu',
        description: 'Toto nneɛma ho na kyerɛ nsonsonoe',
        verbs: [
          { value: 'atoto ho', gloss: 'compare' },
          { value: 'akyerɛ nsonsonoe', gloss: 'contrast / distinguish' },
          { value: 'apɛnsɛmpɛnsɛm mu', gloss: 'analyse' },
          { value: 'ahyehyɛ', gloss: 'organise / sequence' },
        ],
      },
      {
        id: 'evaluate',
        label: 'Evaluate · Ntotoeɛ',
        description: 'Bu atɛn, yi, anaa gye akyinnye',
        verbs: [
          { value: 'abu atɛn', gloss: 'evaluate / judge' },
          { value: 'ayi', gloss: 'select / choose' },
          { value: 'agye akyinnye', gloss: 'debate' },
        ],
      },
      {
        id: 'create',
        label: 'Create · Abɔdeɛ foforɔ',
        description: 'Hyehyɛ, bɔ, anaa twerɛ ade foforɔ',
        verbs: [
          { value: 'ahyehyɛ', gloss: 'compose / arrange' },
          { value: 'abɔ', gloss: 'create' },
          { value: 'ayɛ nhyehyɛe', gloss: 'plan / design' },
        ],
      },
    ]),
  }),
  'Akuapem Twi': Object.freeze({
    variant: 'Akuapem Twi',
    starterFrame: 'Asuafo no betumi',
    placeholder: 'e.g. Asuafo no betumi akyerɛkyerɛ...',
    exampleSentence: 'Asuafo no betumi abɔ nkyea ahorow a wɔde di dwuma anɔpa, awia ne anwummere din.',
    bglChars: Object.freeze(['ɛ', 'Ɛ', 'ɔ', 'Ɔ']),
    verbGroups: Object.freeze([
      {
        id: 'remember',
        label: 'Remember · Nkae',
        description: 'Bɔ din, kae, anaa kenkan nsɛm',
        verbs: [
          { value: 'abɔ din', gloss: 'name / list' },
          { value: 'akae', gloss: 'recall' },
          { value: 'aka', gloss: 'state / say' },
          { value: 'akenkan', gloss: 'read' },
          { value: 'ahu', gloss: 'identify' },
        ],
      },
      {
        id: 'understand',
        label: 'Understand · Ntease',
        description: 'Kyerɛkyerɛ mu, kyerɛ ase, anaa kyekyɛ mu',
        verbs: [
          { value: 'akyerɛkyerɛ mu', gloss: 'explain' },
          { value: 'akyerɛ ase', gloss: 'describe / interpret' },
          { value: 'akyekyɛ mu', gloss: 'classify' },
          { value: 'abɔ nkɔmmɔ afa', gloss: 'discuss' },
          { value: 'abɔ tɔfa', gloss: 'summarise' },
        ],
      },
      {
        id: 'apply',
        label: 'Apply · Dwumadi',
        description: 'Fa nimdeɛ no di dwuma wɔ dwumadi mu',
        verbs: [
          { value: 'ato', gloss: 'sing' },
          { value: 'akyerɛw', gloss: 'write' },
          { value: 'ayɛ', gloss: 'demonstrate' },
          { value: 'adi agoru', gloss: 'dramatise' },
          { value: 'ade adi dwuma', gloss: 'use / apply' },
        ],
      },
      {
        id: 'analyze',
        label: 'Analyze · Nhwehwɛmu',
        description: 'Toto nneɛma ho na kyerɛ nsonsonoe',
        verbs: [
          { value: 'atoto ho', gloss: 'compare' },
          { value: 'akyerɛ nsonsonoe', gloss: 'contrast / distinguish' },
          { value: 'asusuw ho', gloss: 'analyse' },
          { value: 'ahyehyɛ', gloss: 'organise / sequence' },
        ],
      },
      {
        id: 'evaluate',
        label: 'Evaluate · Ntotoe',
        description: 'Bu atɛn, yi, anaa gye akyinnye',
        verbs: [
          { value: 'abu atɛn', gloss: 'evaluate / judge' },
          { value: 'ayi', gloss: 'select / choose' },
          { value: 'agye akyinnye', gloss: 'debate' },
        ],
      },
      {
        id: 'create',
        label: 'Create · Abɔde foforo',
        description: 'Hyehyɛ, bɔ, anaa kyerɛw ade foforo',
        verbs: [
          { value: 'ahyehyɛ', gloss: 'compose / arrange' },
          { value: 'abɔ', gloss: 'create' },
          { value: 'ayɛ nhyehyɛe', gloss: 'plan / design' },
        ],
      },
    ]),
  }),
  Fante: Object.freeze({
    variant: 'Fante',
    starterFrame: 'Esuafo no botum',
    placeholder: 'e.g. Esuafo no botum akyerɛkyerɛ...',
    exampleSentence: 'Esuafo no botum abɔ nkyia ahorow a wɔdze dzi dwuma anɔpa, ewia na ewimbir dzin.',
    bglChars: Object.freeze(['ɛ', 'Ɛ', 'ɔ', 'Ɔ']),
    verbGroups: Object.freeze([
      {
        id: 'remember',
        label: 'Remember · Nkaa',
        description: 'Bɔ dzin, kaa, anaa kenkan nsɛm',
        verbs: [
          { value: 'abɔ dzin', gloss: 'name / list' },
          { value: 'akaa', gloss: 'recall' },
          { value: 'aka', gloss: 'state / say' },
          { value: 'akenkan', gloss: 'read' },
          { value: 'ehu', gloss: 'identify' },
        ],
      },
      {
        id: 'understand',
        label: 'Understand · Ntsease',
        description: 'Kyerɛkyerɛ mu, kyerɛ ase, anaa kyekyɛ mu',
        verbs: [
          { value: 'akyerɛkyerɛ mu', gloss: 'explain' },
          { value: 'akyerɛ ase', gloss: 'describe / interpret' },
          { value: 'akyekyɛ mu', gloss: 'classify' },
          { value: 'abɔ nkɔmbɔ afa', gloss: 'discuss' },
          { value: 'abɔ mu mua', gloss: 'summarise' },
        ],
      },
      {
        id: 'apply',
        label: 'Apply · Dwumadzi',
        description: 'Fa nyimdzee no dzi dwuma wɔ dwumadzi mu',
        verbs: [
          { value: 'atow', gloss: 'sing' },
          { value: 'akyerɛw', gloss: 'write' },
          { value: 'ayɛ', gloss: 'demonstrate' },
          { value: 'edzi agor', gloss: 'dramatise' },
          { value: 'edze edzi dwuma', gloss: 'use / apply' },
        ],
      },
      {
        id: 'analyze',
        label: 'Analyze · Nhwehwɛmu',
        description: 'Toto ndzɛmba ho na kyerɛ nsonsonoe',
        verbs: [
          { value: 'atoto ho', gloss: 'compare' },
          { value: 'akyerɛ nsonsonoe', gloss: 'contrast / distinguish' },
          { value: 'adwendwen ho', gloss: 'analyse' },
          { value: 'ahyehyɛ', gloss: 'organise / sequence' },
        ],
      },
      {
        id: 'evaluate',
        label: 'Evaluate · Ntotoe',
        description: 'Bu atsɛn, yi, anaa gye ekyinnye',
        verbs: [
          { value: 'ebu atsɛn', gloss: 'evaluate / judge' },
          { value: 'eyi', gloss: 'select / choose' },
          { value: 'agye ekyinnye', gloss: 'debate' },
        ],
      },
      {
        id: 'create',
        label: 'Create · Abɔdze fofor',
        description: 'Hyehyɛ, bɔ, anaa kyerɛw adze fofor',
        verbs: [
          { value: 'ahyehyɛ', gloss: 'compose / arrange' },
          { value: 'abɔ', gloss: 'create' },
          { value: 'ayɛ nhyehyɛe', gloss: 'plan / design' },
        ],
      },
    ]),
  }),
});

export function normalizeGhanaianLanguageVariantClient(languageVariant = '', subject = '') {
  const raw = String(languageVariant || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (raw && VARIANT_ALIASES[raw]) return VARIANT_ALIASES[raw];
  const subj = String(subject || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (subj && VARIANT_ALIASES[subj]) return VARIANT_ALIASES[subj];
  return '';
}

export function isGhanaianLanguageContext(subject = '', languageVariant = '') {
  if (!GHANAIAN_SUBJECT_RE.test(String(subject || ''))) return false;
  return Boolean(normalizeGhanaianLanguageVariantClient(languageVariant, subject));
}

export function getOutcomeLanguageConfig(subject = '', languageVariant = '') {
  if (!GHANAIAN_SUBJECT_RE.test(String(subject || ''))) return null;
  const variant = normalizeGhanaianLanguageVariantClient(languageVariant, subject);
  if (!variant) return null;
  return GHANAIAN_OUTCOME_CONFIGS[variant] || {
    variant,
    starterFrame: '',
    placeholder: `Write one measurable ${variant} performance indicator...`,
    exampleSentence: '',
    bglChars: ['ɛ', 'Ɛ', 'ɔ', 'Ɔ'],
    verbGroups: null,
  };
}

export function getOutcomePlaceholder(subject = '', languageVariant = '', fallback = 'Learners can...') {
  const config = getOutcomeLanguageConfig(subject, languageVariant);
  return config?.placeholder || fallback;
}

const GHANAIAN_STARTER_RE = /^(\s*(?:(?:a|e|ade|adze)?suafoɔ?|sukuufoɔ?|kasasuafoɔ?)\s+(?:no\s+)?(?:b[eɛo]tumi|botum|tumi)\s+)/iu;

export function insertActionVerb(value, verb, { subject = '', languageVariant = '' } = {}) {
  const text = typeof value === 'string' ? value : '';
  const ghConfig = getOutcomeLanguageConfig(subject, languageVariant);

  if (ghConfig && ghConfig.verbGroups) {
    const cleanVerb = typeof verb === 'string' ? verb.trim() : '';
    if (!cleanVerb) return { value: text, caret: text.length };

    const starterMatch = GHANAIAN_STARTER_RE.exec(text);
    const prefix = starterMatch ? starterMatch[1] : `${ghConfig.starterFrame} `;
    const remaining = starterMatch ? text.slice(starterMatch[0].length).trimStart() : text.trimStart();
    const allDialectVerbs = ghConfig.verbGroups
      .flatMap((g) => g.verbs.map((item) => item.value))
      .sort((a, b) => b.length - a.length);
    const existingDialectVerb = allDialectVerbs.find((candidate) => (
      remaining.toLocaleLowerCase().startsWith(`${candidate.toLocaleLowerCase()} `)
      || remaining.toLocaleLowerCase() === candidate.toLocaleLowerCase()
    ));
    const content = existingDialectVerb
      ? remaining.slice(existingDialectVerb.length).trimStart()
      : remaining;
    const nextValue = `${prefix}${cleanVerb} ${content}`;
    return {
      value: nextValue,
      caret: prefix.length + cleanVerb.length + 1,
    };
  }

  const normalizedVerb = typeof verb === 'string' && ACTION_VERB_SET.has(verb.toLowerCase())
    ? verb.toLowerCase()
    : '';
  if (!normalizedVerb) return { value: text, caret: text.length };

  const learnerPrefix = /^(\s*(?:learners|students|pupils)\s+can\b\s*)/i.exec(text);
  const prefixLength = learnerPrefix?.[0].length || 0;
  const remaining = text.slice(prefixLength);
  const existingVerb = /^([a-z]+)\b/i.exec(remaining);
  const content = existingVerb && ACTION_VERB_SET.has(existingVerb[1].toLowerCase())
    ? remaining.slice(existingVerb[0].length).trimStart()
    : remaining.trimStart();
  const prefix = learnerPrefix?.[1] || 'Learners can ';
  const nextValue = `${prefix}${normalizedVerb} ${content}`;

  return {
    value: nextValue,
    caret: prefix.length + normalizedVerb.length + 1,
  };
}
