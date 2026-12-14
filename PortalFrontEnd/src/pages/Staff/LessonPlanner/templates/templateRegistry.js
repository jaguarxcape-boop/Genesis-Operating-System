/**
 * Lesson Plan Template Registry
 *
 * Central registry for lesson plan document templates derived from
 * `PortalFrontEnd/src/pages/Learn/Template/*.docx`.
 *
 * To add a new template (e.g. Template_2.docx):
 * 1. Register its metadata in `LESSON_PLAN_TEMPLATES` below.
 * 2. Create its sheet renderer component (e.g. `Template2Sheet.jsx`).
 * 3. Wire it into `LessonPlanTemplateRenderer` in `TemplateRenderer.jsx`.
 */

export const TEMPLATE_STORAGE_KEY = 'genesis_lesson_plan_template';
export const DEFAULT_TEMPLATE_ID = 'template_1';

export const LESSON_PLAN_TEMPLATES = [
  {
    id: 'template_1',
    name: 'Template 1 — Weekly Lesson Plan (NaCCA)',
    shortName: 'Template 1 (NaCCA)',
    description: '8-column portrait layout from Template_1.docx with #FBE4D5 metadata grid and 3-phase columns.',
    sourceFile: 'Template_1.docx',
    pageOrientation: 'portrait',
  },
  {
    id: 'classic',
    name: 'Genesis Standard (Classic)',
    shortName: 'Classic',
    description: 'Standard GES / NaCCA layout with 3-column phase breakdown.',
    sourceFile: null,
    pageOrientation: 'auto',
  },
];

const VALID_TEMPLATE_IDS = new Set(LESSON_PLAN_TEMPLATES.map((t) => t.id));

export function getTemplateById(id) {
  return LESSON_PLAN_TEMPLATES.find((t) => t.id === id) || LESSON_PLAN_TEMPLATES[0];
}

export function getStoredTemplateId() {
  try {
    const saved = localStorage.getItem(TEMPLATE_STORAGE_KEY);
    if (saved && VALID_TEMPLATE_IDS.has(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return DEFAULT_TEMPLATE_ID;
}

export function setStoredTemplateId(templateId) {
  if (!VALID_TEMPLATE_IDS.has(templateId)) return;
  try {
    localStorage.setItem(TEMPLATE_STORAGE_KEY, templateId);
  } catch {
    // Ignore storage access errors
  }
}
