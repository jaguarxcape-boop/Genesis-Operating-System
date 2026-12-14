const MATERIAL_TYPES = {
  poem: { value: 'poem', label: 'Poem' },
  passage: { value: 'passage', label: 'Passage or article' },
  story: { value: 'story', label: 'Story' },
  song: { value: 'song', label: 'Song' },
  play: { value: 'play', label: 'Play or drama' },
  image: { value: 'image', label: 'Image or picture' },
  video: { value: 'video', label: 'Video or recording' },
  diagram: { value: 'diagram', label: 'Diagram' },
  data_chart: { value: 'data_chart', label: 'Data, table, or chart' },
  manipulatives: { value: 'manipulatives', label: 'Manipulatives or counters' },
  model: { value: 'model', label: 'Model or specimen' },
  apparatus: { value: 'apparatus', label: 'Practical apparatus or materials' },
  map: { value: 'map', label: 'Map or globe' },
  document: { value: 'document', label: 'Historical or community document' },
  artefact: { value: 'artefact', label: 'Artefact or cultural object' },
  other: { value: 'other', label: 'Other material' },
};

const ALL_MATERIAL_TYPES = Object.values(MATERIAL_TYPES);

const SUBJECT_TYPE_GROUPS = [
  {
    pattern: /\b(?:mathematics|maths?|numeracy|numerical|statistics?|algebra|geometry|trigonometry|calculus)\b/i,
    types: ['diagram', 'data_chart', 'manipulatives', 'model', 'image', 'other'],
  },
  {
    pattern: /\b(?:language|english|literacy|literature|french|twi|fante|fantse|ewe|dagbani|gonja|kasem|ga)\b/i,
    types: ['poem', 'passage', 'story', 'song', 'play', 'image', 'video', 'other'],
  },
  {
    pattern: /\b(?:science|computing|computational thinking|ict|information technology|technology|technical|vocational|pre-tech|biology|chemistry|physics|agriculture|home economics)\b/i,
    types: ['diagram', 'image', 'video', 'model', 'apparatus', 'data_chart', 'passage', 'other'],
  },
  {
    pattern: /\b(?:social studies|history|geography|religious|rme|moral|civic|citizenship|creative arts?|music|dance|drama|physical education|our world our people)\b/i,
    types: ['map', 'image', 'video', 'document', 'passage', 'artefact', 'song', 'other'],
  },
];

export function getSourceMaterialTypes(subjectName, { poetryContext = false } = {}) {
  if (poetryContext) return [MATERIAL_TYPES.poem];

  const subject = String(subjectName || '').trim();
  const group = SUBJECT_TYPE_GROUPS.find(({ pattern }) => pattern.test(subject));
  if (!group) return ALL_MATERIAL_TYPES;

  return group.types.map((type) => MATERIAL_TYPES[type]);
}
