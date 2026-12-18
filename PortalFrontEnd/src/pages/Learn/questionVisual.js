const visualReference = /\b(?:the\s+)?(?:figure|diagram|shape|image|picture|chart|graph|table|map|illustration|number line)\s+(?:below|above|shown|provided|illustrated)\b|\b(?:following|shown|given)\s+(?:figure|diagram|shape|image|picture|chart|graph|table|map|illustration|number line)\b|\b(?:look at|refer to|study|using|use)\s+the\s+(?:figure|diagram|shape|image|picture|chart|graph|table|map|illustration|number line)\b/i;
const text = (value) => typeof value === 'string' && value.trim().length > 0
  && value.length <= 80 && !Array.from(value).some((char) => char.charCodeAt(0) < 32);
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

export function isValidQuestionVisual(visual) {
  if (!visual || typeof visual !== 'object' || Array.isArray(visual) || visual.version !== 1) return false;
  if (visual.type === 'shaded_grid') {
    return integer(visual.rows, 1, 8) && integer(visual.columns, 1, 8)
      && integer(visual.shaded, 0, visual.rows * visual.columns);
  }
  if (visual.type === 'table') {
    return Array.isArray(visual.headers) && visual.headers.length >= 1 && visual.headers.length <= 5
      && visual.headers.every(text) && Array.isArray(visual.rows) && visual.rows.length >= 1
      && visual.rows.length <= 8 && visual.rows.every((row) => Array.isArray(row)
        && row.length === visual.headers.length && row.every(text));
  }
  if (visual.type === 'bar_chart') {
    return text(visual.title) && text(visual.value_label) && Array.isArray(visual.bars)
      && visual.bars.length >= 1 && visual.bars.length <= 8
      && visual.bars.every((bar) => bar && text(bar.label) && integer(bar.value, 0, 1000))
      && new Set(visual.bars.map((bar) => bar.label.trim().toLowerCase())).size === visual.bars.length;
  }
  if (visual.type === 'number_line') {
    const { start, end, step, points } = visual;
    return integer(start, -1000, 1000) && integer(end, -1000, 1000) && end > start
      && integer(step, 1, 2000) && (end - start) % step === 0 && (end - start) / step <= 10
      && Array.isArray(points) && points.length <= 6
      && points.every((point) => point && text(point.label) && point.label.length <= 16
        && integer(point.value, start, end) && (point.value - start) % step === 0)
      && new Set(points.map((point) => point.value)).size === points.length
      && new Set(points.map((point) => point.label.trim().toLowerCase())).size === points.length;
  }
  return visual.type === 'sequence' && Array.isArray(visual.steps)
    && visual.steps.length >= 2 && visual.steps.length <= 6 && visual.steps.every(text);
}

export function questionVisualUnavailable(question) {
  return question.visual != null
    ? !isValidQuestionVisual(question.visual)
    : visualReference.test(question.question_text);
}
