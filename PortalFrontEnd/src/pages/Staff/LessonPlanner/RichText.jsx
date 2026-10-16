import React from 'react';
import { richBlocks } from './richText';

const ACTION_VERB_PHRASES = [
  'call on',
  'take turns',
  'peer-check',
  'point to',
  'write down',
  'follow along',
  'pair up',
  'check for',
  'listen to',
  'think-pair-share',
  'work in pairs',
  'work in groups',
  'sing along',
];

const ACTION_VERBS = new Set([
  'select', 'write', 'point', 'model', 'sing', 'clap', 'invite', 'divide',
  'assign', 'circulate', 'call', 'demonstrate', 'guide', 'ask', 'lead',
  'read', 'observe', 'listen', 'repeat', 'practice', 'follow', 'check',
  'review', 'explain', 'discuss', 'prompt', 'distribute', 'display',
  'introduce', 'encourage', 'assist', 'note', 'imitate', 'track',
  'provide', 'facilitate', 'organize', 'show', 'elicit', 'summarize',
  'conclude', 'assess', 'engage', 'brainstorm', 'draw', 'solve', 'recite',
  'record', 'compare', 'reflect', 'identify', 'respond', 'answer', 'share',
  'work', 'copy', 'present', 'match', 'list', 'highlight', 'clarify',
  'monitor', 'reinforce', 'praise', 'emphasize'
]);

function splitActivityIntoSteps(text) {
  if (!text || typeof text !== 'string') return [];
  const clean = text.trim();
  if (!clean) return [];

  // 1. Explicit line breaks
  if (clean.includes('\n')) {
    const lines = clean.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (lines.length > 1) return lines;
  }

  // 2. Numbered markers: "1. ... 2. ..."
  if (/\b[1-9]\.\s+/.test(clean)) {
    const parts = clean.split(/(?:^|\s+)(?=[1-9]\.\s+)/).map((s) => s.trim()).filter(Boolean);
    if (parts.length > 1) return parts;
  }

  // 3. Semicolons (NaCCA / GES standard separator for sequential steps)
  if (clean.includes(';')) {
    const parts = clean.split(';').map((s) => s.trim()).filter(Boolean);
    if (parts.length > 1) return parts;
  }

  // 4. Comma-separated clauses where subsequent clauses start with action verbs
  if (clean.includes(',')) {
    const rawParts = clean.split(',').map((s) => s.trim()).filter(Boolean);
    if (rawParts.length >= 2) {
      const hasVerbStarters = rawParts.slice(1).some((p) => {
        const lower = p.toLowerCase().trim();
        for (const phrase of ACTION_VERB_PHRASES) {
          if (lower.startsWith(phrase)) return true;
        }
        const first = lower.split(/\s+/)[0];
        return ACTION_VERBS.has(first);
      });
      if (hasVerbStarters) {
        return rawParts;
      }
    }
  }

  // 5. Multiple sentences ending in periods, where at least 2 start with verbs
  const sentenceParts = clean.split(/(?<=\.)\s+(?=[A-Z])/).map((s) => s.trim()).filter(Boolean);
  if (sentenceParts.length > 1) {
    const hasVerbStarters = sentenceParts.some((p) => {
      const lower = p.toLowerCase().trim();
      for (const phrase of ACTION_VERB_PHRASES) {
        if (lower.startsWith(phrase)) return true;
      }
      const first = lower.split(/\s+/)[0];
      return ACTION_VERBS.has(first);
    });
    if (hasVerbStarters) {
      return sentenceParts;
    }
  }

  return [clean];
}

function formatActionItem(stepText) {
  if (!stepText) return { leadVerb: null, text: '' };
  let cleaned = stepText.replace(/^[•\-\*\d\.\)\s]+/, '').trim();
  if (!cleaned) return { leadVerb: null, text: '' };

  cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  if (!/[.!?]$/.test(cleaned)) {
    cleaned += '.';
  }

  // Colon match, e.g. "Model: ...", "Teacher: ..."
  const colonMatch = cleaned.match(/^([A-Za-z\s]{2,15}:)\s*(.*)$/);
  if (colonMatch) {
    return {
      leadVerb: colonMatch[1],
      text: ' ' + colonMatch[2],
    };
  }

  const lower = cleaned.toLowerCase();

  // Multi-word phrase match
  for (const phrase of ACTION_VERB_PHRASES) {
    if (lower.startsWith(phrase + ' ') || lower === phrase) {
      const leadVerb = cleaned.slice(0, phrase.length);
      const rest = cleaned.slice(phrase.length);
      return { leadVerb, text: rest };
    }
  }

  // Single word verb match
  const firstWordMatch = cleaned.match(/^([A-Za-z]+)\b(.*)$/);
  if (firstWordMatch) {
    const firstWord = firstWordMatch[1];
    if (ACTION_VERBS.has(firstWord.toLowerCase())) {
      return {
        leadVerb: firstWord,
        text: firstWordMatch[2],
      };
    }
  }

  return { leadVerb: null, text: cleaned };
}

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
 * When formatActionList is enabled (or paragraphClass is 'activity-text'),
 * sequential clauses separated by semicolons, numbered items, or imperative
 * verbs are elevated into a structured action list with bold lead verbs.
 */
export default function RichText({
  value,
  paragraphClass = 'learner-note-line',
  listClass = 'learner-note-points',
  formatActionList = false,
}) {
  const blocks = richBlocks(value);
  if (!blocks.length) return null;

  const shouldFormatActions = formatActionList || paragraphClass === 'activity-text';

  return blocks.map((block, index) => {
    if (block.type === 'list') {
      const ListTag = block.ordered ? 'ol' : 'ul';
      const effectiveListClass = shouldFormatActions
        ? (listClass === 'learner-note-points' ? 'activity-action-list' : listClass)
        : listClass;

      return (
        <ListTag key={index} className={effectiveListClass}>
          {block.items.map((runs, itemIndex) => {
            if (shouldFormatActions) {
              const itemText = runs.map((r) => r.text || '').join('');
              const hasExistingFormatting = runs.some((r) => r.bold || r.italic || r.underline);
              if (!hasExistingFormatting) {
                const { leadVerb, text } = formatActionItem(itemText);
                return (
                  <li key={itemIndex} className="activity-action-item">
                    {leadVerb && <strong className="activity-action-verb">{leadVerb}</strong>}
                    {text}
                  </li>
                );
              }
              return (
                <li key={itemIndex} className="activity-action-item">
                  <Runs runs={runs} />
                </li>
              );
            }
            return (
              <li key={itemIndex}>
                <Runs runs={runs} />
              </li>
            );
          })}
        </ListTag>
      );
    }

    // Paragraph block
    if (shouldFormatActions) {
      const plainText = block.runs.map((r) => r.text || '').join('');
      const hasExistingFormatting = block.runs.some((r) => r.bold || r.italic || r.underline);

      if (!hasExistingFormatting) {
        const steps = splitActivityIntoSteps(plainText);
        if (steps.length > 1) {
          return (
            <ul key={index} className="activity-action-list">
              {steps.map((step, sIdx) => {
                const { leadVerb, text } = formatActionItem(step);
                return (
                  <li key={sIdx} className="activity-action-item">
                    {leadVerb && <strong className="activity-action-verb">{leadVerb}</strong>}
                    {text}
                  </li>
                );
              })}
            </ul>
          );
        } else if (steps.length === 1) {
          const { leadVerb, text } = formatActionItem(steps[0]);
          if (leadVerb) {
            return (
              <p key={index} className={paragraphClass}>
                <strong className="activity-action-verb">{leadVerb}</strong>
                {text}
              </p>
            );
          }
        }
      }
    }

    return (
      <p key={index} className={paragraphClass}>
        <Runs runs={block.runs} />
      </p>
    );
  });
}
