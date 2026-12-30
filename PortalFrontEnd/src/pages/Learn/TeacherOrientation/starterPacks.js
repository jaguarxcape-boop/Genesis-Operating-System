export const DEFAULT_STARTER_PACK_ID = 'science_b5_respiratory';

export const STARTER_PACKS = Object.freeze({
  science_b5_respiratory: Object.freeze({
    id: 'science_b5_respiratory',
    subject: 'Science',
    level: 'Basic 5',
    indicatorCode: 'B5.3.1.1.1',
    indicatorTitle: 'Know the parts of the respiratory system in humans',
    diagramTemplateId: 'respiratory_system',
    badgeTitle: 'Ready to Teach',
    badgeSubtitle: 'You built a complete Basic 5 Science starter kit',
    assessmentQuantity: 5,
    assessmentVisualMode: 'more',
    estimatedTime: '~2 min total',
    defaultPerformanceIndicators: Object.freeze([
      'Learners can identify the main organs of the human respiratory system.',
      'Learners can describe the functions of the lungs, trachea, and diaphragm during breathing.',
      'Learners can label a simple diagram of the human respiratory system.',
    ]),
    steps: Object.freeze([
      Object.freeze({
        id: 'lesson_plan',
        title: 'Create a Lesson Plan',
        description: 'Generate a full NaCCA-aligned lesson plan for Basic 5 Science in one click.',
        rewardLabel: 'Planner Pro',
        cta: 'Create Lesson Plan',
        loadingCta: 'Creating Lesson Plan…',
        doneCta: 'View Lesson Plan',
        nextCta: 'Next: Create Lesson Plan',
      }),
      Object.freeze({
        id: 'study_note',
        title: 'Create a Study Note',
        description: 'Generate clear, ready-to-share learner notes for the same Science topic.',
        rewardLabel: 'Note Maker',
        cta: 'Create Study Notes',
        loadingCta: 'Creating Study Notes…',
        doneCta: 'View Study Notes',
        nextCta: 'Next: Create Study Notes',
      }),
      Object.freeze({
        id: 'assessment',
        title: '5 Science Diagram Questions',
        description: 'Generate 5 curriculum questions with labeled diagrams using the normal generator.',
        rewardLabel: 'Visual Quizzer',
        cta: 'Create 5 Diagram Questions',
        loadingCta: 'Generating 5 Diagram Questions…',
        doneCta: 'View 5 Diagram Questions',
        nextCta: 'Next: Create 5 Diagram Questions',
      }),
    ]),
  }),
});

export function getStarterPack(packId) {
  if (packId && STARTER_PACKS[packId]) {
    return STARTER_PACKS[packId];
  }
  return STARTER_PACKS[DEFAULT_STARTER_PACK_ID];
}
