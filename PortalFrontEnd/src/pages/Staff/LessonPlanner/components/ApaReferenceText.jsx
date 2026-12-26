import React from 'react';
import { buildClientApaReference } from './apaReferenceUtils';

export default function ApaReferenceText({ referenceApa = null, fallbackText = '', meta = {} }) {
  if (
    referenceApa
    && typeof referenceApa === 'object'
    && referenceApa.author
    && referenceApa.year
    && referenceApa.title
    && referenceApa.publisher
  ) {
    const parenthetical = referenceApa.parenthetical || referenceApa.level_label || '';
    return (
      <span>
        {referenceApa.author}. ({referenceApa.year}). <em>{referenceApa.title}</em>
        {parenthetical ? ` (${parenthetical})` : ''}. {referenceApa.publisher}.
      </span>
    );
  }

  if (typeof fallbackText === 'string' && fallbackText.trim()) {
    return <span>{fallbackText.trim().replace(/\u2014/g, '-')}</span>;
  }

  const built = buildClientApaReference(meta);
  return (
    <span>
      {built.author}. ({built.year}). <em>{built.title}</em> ({built.parenthetical}). {built.publisher}.
    </span>
  );
}
