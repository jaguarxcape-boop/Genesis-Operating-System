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
    if (children.length) {
      if (depth !== 0 || (layout === SUBJECTIVE_PART_LAYOUTS.lettered && children.length)) return null;
      return children.every((child) => validateNode(child, depth + 1)) ? true : null;
    }

    if (layout === SUBJECTIVE_PART_LAYOUTS.nested && depth === 0) return null;
    const steps = node.marking_guidance?.steps;
    if (!node.model_answer?.trim()
      || (node.requires_diagram && !node.diagram_spec?.trim())
      || !Array.isArray(steps)
      || !steps.length
      || steps.some((step) => !step || typeof step.description !== 'string' || !step.description.trim())) return null;
    return true;
  };

  const rootMarks = question.sub_questions.map((node) => validateNode(node, 0));
  return rootMarks.every((value) => value !== null);
}

export function updateSubjectivePart(nodes, path, updater) {
  const [index, ...rest] = path;
  return nodes.map((node, nodeIndex) => {
    if (nodeIndex !== index) return node;
    if (!rest.length) {
      const updated = updater(node);
      return updated;
    }
    const children = updateSubjectivePart(node.sub_questions || [], rest, updater);
    return { ...node, sub_questions: children };
  });
}

export function cloneSubjectiveParts(nodes = []) {
  return nodes.map((node) => ({
    ...node,
    sub_questions: cloneSubjectiveParts(node.sub_questions || []),
    marking_guidance: node.marking_guidance
      ? { ...node.marking_guidance, steps: (node.marking_guidance.steps || []).map((step) => ({ ...step })) }
      : node.marking_guidance,
  }));
}
