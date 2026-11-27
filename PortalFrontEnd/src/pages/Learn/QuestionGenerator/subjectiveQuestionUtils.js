export const SUBJECTIVE_PART_LAYOUTS = {
  lettered: 'lettered',
  nested: 'nested',
};

export const SUBJECTIVE_PART_LAYOUT_LABELS = {
  lettered: 'Lettered parts',
  nested: 'Letters with Roman sub-parts',
};

export function isValidSubjectiveQuestion(question, layout = SUBJECTIVE_PART_LAYOUTS.nested) {
  if (!question || !Array.isArray(question.sub_questions) || !question.sub_questions.length) return false;

  const validateNode = (node, depth) => {
    if (!node || typeof node !== 'object'
      || typeof node.label !== 'string' || !node.label.trim()
      || typeof node.prompt_text !== 'string' || !node.prompt_text.trim()) return null;
    const children = Array.isArray(node.sub_questions) ? node.sub_questions : [];
    const marks = Number(node.marks);
    if (!Number.isInteger(marks) || marks < 1) return null;

    if (children.length) {
      if (depth !== 0 || (layout === SUBJECTIVE_PART_LAYOUTS.lettered && children.length)) return null;
      const childMarks = children.map((child) => validateNode(child, depth + 1));
      if (childMarks.some((value) => value === null) || childMarks.reduce((sum, value) => sum + value, 0) !== marks) return null;
      return marks;
    }

    if (layout === SUBJECTIVE_PART_LAYOUTS.nested && depth === 0) return null;
    const steps = node.marking_scheme?.steps;
    if (!node.model_answer?.trim()
      || (node.requires_diagram && !node.diagram_spec?.trim())
      || !Array.isArray(steps)
      || !steps.length
      || steps.some((step) => !step || typeof step.description !== 'string' || !step.description.trim() || !Number.isInteger(Number(step.marks)) || Number(step.marks) < 1 || !['method', 'accuracy', 'independent'].includes(step.mark_type))
      || steps.reduce((sum, step) => sum + Number(step.marks), 0) !== marks) return null;
    return marks;
  };

  const rootMarks = question.sub_questions.map((node) => validateNode(node, 0));
  return rootMarks.every((value) => value !== null)
    && rootMarks.reduce((sum, value) => sum + value, 0) === Number(question.total_marks);
}

export function updateSubjectivePart(nodes, path, updater) {
  const [index, ...rest] = path;
  return nodes.map((node, nodeIndex) => {
    if (nodeIndex !== index) return node;
    if (!rest.length) {
      const updated = updater(node);
      if (Array.isArray(updated.sub_questions) && updated.sub_questions.length) {
        updated.marks = updated.sub_questions.reduce((sum, child) => sum + Number(child.marks || 0), 0);
      }
      return updated;
    }
    const children = updateSubjectivePart(node.sub_questions || [], rest, updater);
    return { ...node, sub_questions: children, marks: children.reduce((sum, child) => sum + Number(child.marks || 0), 0) };
  });
}

export function cloneSubjectiveParts(nodes = []) {
  return nodes.map((node) => ({
    ...node,
    sub_questions: cloneSubjectiveParts(node.sub_questions || []),
    marking_scheme: node.marking_scheme
      ? { ...node.marking_scheme, steps: (node.marking_scheme.steps || []).map((step) => ({ ...step })) }
      : node.marking_scheme,
  }));
}

export function sumQuestionMarks(questions = []) {
  return questions.reduce((total, question) => total + Number(question.total_marks || 0), 0);
}
