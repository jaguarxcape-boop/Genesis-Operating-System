import React from 'react';
import { Plus, X } from 'lucide-react';
import { richValueToPlainText } from './richText';
import QuickHelpPopover from './QuickHelpPopover';

/** Plain text field used by the plan editor. Quick Assist remains available. */
export default function RichTextEditor({
  value,
  onChange,
  label,
  multiline = true,
  placeholder = '',
  className = '',
  enableQuickHelp = true,
  sectionLabel,
  subject = '',
  languageVariant = '',
}) {
  const plainValue = richValueToPlainText(value || '');
  const handleQuickHelpApply = (suggestion) => {
    onChange(richValueToPlainText(suggestion));
  };

  return (
    <div className={`rt-editor-wrap${className ? ` ${className}` : ''}`}>
      {enableQuickHelp && (
        <div className="plain-editor-tools no-print">
          <QuickHelpPopover
            currentValue={plainValue}
            onApply={handleQuickHelpApply}
            sectionLabel={sectionLabel || label || 'Field'}
            subject={subject}
            languageVariant={languageVariant}
          />
        </div>
      )}
      {multiline ? (
        <textarea
          className="rt-editor"
          value={plainValue}
          placeholder={placeholder}
          aria-label={label}
          rows={4}
          spellCheck
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          className="rt-editor"
          type="text"
          value={plainValue}
          placeholder={placeholder}
          aria-label={label}
          spellCheck
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
}

/** Editable plain-text items with the existing add/remove controls. */
export function RichListField({
  items,
  onChange,
  label,
  addLabel = 'Add item',
  ordered = true,
  subject = '',
  languageVariant = '',
}) {
  const update = (index, next) => {
    const copy = items.slice();
    copy[index] = next;
    onChange(copy);
  };

  const remove = (index) => onChange(items.filter((_item, itemIndex) => itemIndex !== index));

  return (
    <div className="rt-list-field">
      {items.map((item, index) => (
        <div className="rt-list-row" key={index}>
          <span className="rt-list-marker" aria-hidden="true">
            {ordered ? `${index + 1}.` : '•'}
          </span>
          <RichTextEditor
            value={item}
            onChange={(next) => update(index, next)}
            label={`${label} item ${index + 1}`}
            sectionLabel={`${label} ${index + 1}`}
            multiline={false}
            className="rt-editor-wrap--inline"
            subject={subject}
            languageVariant={languageVariant}
          />
          <button
            type="button"
            className="rt-list-remove no-print"
            title={`Remove item ${index + 1}`}
            aria-label={`Remove item ${index + 1}`}
            data-editor-chrome="true"
            onClick={() => remove(index)}
          >
            <X size={14} />
          </button>
        </div>
      ))}

      <button
        type="button"
        className="rt-list-add no-print"
        data-editor-chrome="true"
        onClick={() => onChange([...items, ''])}
      >
        <Plus size={14} />
        <span>{addLabel}</span>
      </button>
    </div>
  );
}
