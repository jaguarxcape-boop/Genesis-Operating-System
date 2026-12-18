function groupEnd(text, start) {
  if (text[start] !== '{') return -1;
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    if (text[index] === '\\' && (text[index + 1] === '{' || text[index + 1] === '}')) {
      index += 1;
    } else if (text[index] === '{') {
      depth += 1;
    } else if (text[index] === '}' && --depth === 0) {
      return index + 1;
    }
  }
  return -1;
}

function splitFractions(value) {
  const command = /\\(?:dfrac|tfrac|frac)\s*(?=\{)/g;
  const nodes = [];
  let cursor = 0;
  let match;
  while ((match = command.exec(value))) {
    const numeratorEnd = groupEnd(value, command.lastIndex);
    if (numeratorEnd < 0) break;
    let denominatorStart = numeratorEnd;
    while (/\s/.test(value[denominatorStart] || '')) denominatorStart += 1;
    let end = groupEnd(value, denominatorStart);
    if (end < 0) break;
    while (value[end] === '^' || value[end] === '_') {
      const next = end + 1;
      const control = value.slice(next).match(/^\\(?:[a-zA-Z]+|[^a-zA-Z])/);
      const scriptEnd = value[next] === '{'
        ? groupEnd(value, next)
        : control ? next + control[0].length : next + 1;
      if (next >= value.length || scriptEnd < 0) break;
      end = scriptEnd;
    }
    if (match.index > cursor) nodes.push({ type: 'text', value: value.slice(cursor, match.index) });
    const expression = value.slice(match.index, end);
    nodes.push({
      type: 'inlineMath',
      value: expression,
      data: {
        hName: 'code',
        hProperties: { className: ['language-math', 'math-inline'] },
        hChildren: [{ type: 'text', value: expression }],
      },
    });
    cursor = end;
    command.lastIndex = end;
  }
  if (!nodes.length) return null;
  if (cursor < value.length) nodes.push({ type: 'text', value: value.slice(cursor) });
  return nodes;
}

export default function remarkBareFractions() {
  return function transform(node) {
    if (!Array.isArray(node.children)) return;
    node.children = node.children.flatMap((child) => {
      if (child.type === 'text') return splitFractions(child.value) || [child];
      transform(child);
      return [child];
    });
  };
}
