import React from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import remarkBareFractions from './remarkBareFractions';
import { sanitizeMathContent } from './sanitizeMathContent';
import './MathContent.css';
import 'katex/dist/katex.min.css';

export default function MathContent({ children, className = '' }) {
  const content = typeof children === 'string' || typeof children === 'number'
    ? sanitizeMathContent(String(children))
    : '';

  return (
    <span className={`math-content ${className}`.trim()}>
      <ReactMarkdown
        remarkPlugins={[remarkMath, remarkBareFractions]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false }]]}
        components={{
          p: ({ children: paragraphChildren }) => <>{paragraphChildren}</>,
          div: ({ className: blockClassName, children: blockChildren }) => (
            <span className={blockClassName}>{blockChildren}</span>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </span>
  );
}
