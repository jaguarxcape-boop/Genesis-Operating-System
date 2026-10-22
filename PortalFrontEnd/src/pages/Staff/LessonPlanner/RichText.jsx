import React from 'react';
import { richValueToPlainText } from './richText';

/** Render lesson content as ordinary text while retaining its line breaks. */
export default function RichText({ value, paragraphClass = 'learner-note-line' }) {
  const text = richValueToPlainText(value);
  if (!text) return null;

  return <p className={`${paragraphClass} plain-text-content`}>{text}</p>;
}
