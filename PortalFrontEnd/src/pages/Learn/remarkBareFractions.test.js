import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import remarkBareFractions from './remarkBareFractions.js';

function render(value) {
  return renderToStaticMarkup(React.createElement(ReactMarkdown, {
    remarkPlugins: [remarkMath, remarkBareFractions],
    rehypePlugins: [[rehypeKatex, { throwOnError: false }]],
  }, value));
}

test('renders undelimited fractions in options and prose, including JSON-escaped backslashes', () => {
  for (const value of [String.raw`\frac{1}{2}`, String.raw`\\frac{3}{4}`, String.raw`Choose \frac{1}{4} or \frac{1}{3}.`]) {
    const output = render(value);
    assert.ok(output.includes('class="katex"'), output);
    assert.ok(output.includes('<mfrac>'), output);
  }
});

test('renders nested fractions and their exponents without changing ordinary text', () => {
  const output = render(String.raw`Value: \frac{\frac{1}{2}}{3}^{2}.`);
  assert.equal((output.match(/<mfrac>/g) || []).length, 2);
  assert.ok(output.includes('<msup>'));
  assert.ok(output.startsWith('<p>Value: '));
  assert.ok(output.endsWith('.</p>'));
});

test('preserves existing delimited math, code, malformed fractions and currency', () => {
  const math = render(String.raw`$\frac{1}{2}$`);
  assert.equal((math.match(/class="katex"/g) || []).length, 1);
  assert.match(render('`\\frac{1}{2}`'), /<code>\\frac\{1\}\{2\}<\/code>/);
  assert.equal(render(String.raw`Incomplete \frac{1}{2`), String.raw`<p>Incomplete \frac{1}{2</p>`);
  assert.equal(render('The cost is $5.'), '<p>The cost is $5.</p>');
});
