/**
 * Short, plain-language topic titles for Basic 1-6 and JHS 1-3 learners.
 *
 * NEEDS TEACHER REVIEW: All entries in KID_TOPIC_OVERRIDES below were condensed
 * from raw NaCCA curriculum indicator descriptions for young learners and should
 * be reviewed by a subject teacher. The full original indicator text is always
 * preserved on the indicator object and sent unchanged to the backend/AI provider.
 */

const KID_TOPIC_OVERRIDES = [
  // NEEDS TEACHER REVIEW
  {
    match: 'identify networking devices',
    title: 'Networking devices',
  },
  // NEEDS TEACHER REVIEW
  {
    match: 'investigate and select local and recycled materials',
    title: 'Making things from recycled materials',
  },
  // NEEDS TEACHER REVIEW
  {
    match: 'relate the central messages in songs to personal experiences',
    title: 'Songs and what they mean to us',
  },
  // NEEDS TEACHER REVIEW
  {
    match: 'examine how family histories contribute to national unity',
    title: 'Family histories and national unity',
  },
  // NEEDS TEACHER REVIEW
  {
    match: 'model numbers up to 1,000,000',
    title: 'Big numbers up to 1,000,000',
  },
  // NEEDS TEACHER REVIEW
  {
    match: "explain the role of humans as stewards of god's creation",
    title: "Caring for God's creation",
  },
  // NEEDS TEACHER REVIEW
  {
    match: 'explain the role of humans as stewards of god’s creation',
    title: "Caring for God's creation",
  },
  // NEEDS TEACHER REVIEW
  {
    match: 'know the life processes of living things',
    title: 'Life processes of living things',
  },
  // NEEDS TEACHER REVIEW
  {
    match: 'compare the differences among things that are living',
    title: 'Living, dead, and non-living things',
  },
  // NEEDS TEACHER REVIEW
  {
    match: 'identify parts of a computer and technology tools',
    title: 'Parts of a computer',
  },
  // NEEDS TEACHER REVIEW
  {
    match: 'identify and describe internal components of the system unit',
    title: 'Inside the system unit',
  },
  // NEEDS TEACHER REVIEW
  {
    match: 'create, rename, copy, move, and delete folders and files',
    title: 'Working with files and folders',
  },
  // NEEDS TEACHER REVIEW
  {
    match: 'practice mouse skills',
    title: 'Mouse skills: clicking and dragging',
  },
  // NEEDS TEACHER REVIEW
  {
    match: 'use word processing tools to insert tables',
    title: 'Tables and pictures in documents',
  },
];

function truncateWords(text, maxWords = 6) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const words = clean.split(' ');
  if (words.length <= maxWords) return clean;
  const sliced = words.slice(0, maxWords).join(' ').replace(/[,:;(-]+$/, '');
  return `${sliced}…`;
}

/**
 * Returns a short kid-friendly title for a curriculum indicator.
 * Priority:
 * 1. Explicit short field from data (`kidTitle`, `title`, `topic_name`)
 * 2. Teacher-review-flagged short title map (`KID_TOPIC_OVERRIDES`)
 * 3. First 6 words of `description` with an ellipsis
 */
export function getKidTopicTitle(indicator) {
  if (!indicator || typeof indicator !== 'object') return '';

  const explicit = [indicator.kidTitle, indicator.title, indicator.topic_name]
    .find((value) => typeof value === 'string' && value.trim().length > 0);
  if (explicit) return explicit.trim();

  const description = String(indicator.description || '').trim();
  if (!description) return '';

  const normalized = description.toLowerCase().replace(/\s+/g, ' ');
  const override = KID_TOPIC_OVERRIDES.find((entry) => normalized.includes(entry.match));
  if (override) return override.title;

  return truncateWords(description, 6);
}

export { KID_TOPIC_OVERRIDES };
