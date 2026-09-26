import React from 'react';
import { richBlocks } from './richText';

/**
 * Renders a stored value's runs as React elements.
 *
 * Runs — not `dangerouslySetInnerHTML`: a stored edit reaches the sheet as data,
 * so no allowlist mistake here can turn into executed markup.
 */
function Runs({ runs }) {
  return runs.map((run, index) => {
    if (run.break) return <br key={index} />;
    let node = run.text;
    if (run.underline) node = <u>{node}</u>;
    if (run.italic) node = <em>{node}</em>;
    if (run.bold) node = <strong>{node}</strong>;
    return <React.Fragment key={index}>{node}</React.Fragment>;
  });
}

/**
 * Renders restricted rich text as document blocks.
 *
 * Paragraphs and lists carry the document's own class names, so the printed sheet
 * keeps the typography it had while bullets and emphasis stop being flattened
 * into identical lines of text.
 */
export default function RichText({
  value,
  paragraphClass = 'learner-note-line',
  listClass = 'learner-note-points',
}) {
  const blocks = richBlocks(value);
  if (!blocks.length) return null;

  return blocks.map((block, index) => {
    if (block.type === 'list') {
      const ListTag = block.ordered ? 'ol' : 'ul';
      return (
        <ListTag key={index} className={listClass}>
          {block.items.map((runs, itemIndex) => (
            <li key={itemIndex}>
              <Runs runs={runs} />
            </li>
          ))}
        </ListTag>
      );
    }

    return (
      <p key={index} className={paragraphClass}>
        <Runs runs={block.runs} />
      </p>
    );
  });
}
