import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  RemoveFormatting,
  Plus,
  X,
} from 'lucide-react';
import { sanitizeRichHtml, isRichHtmlEmpty } from './richText';

/**
 * The toolbar a teacher expects from a word processor, and nothing else.
 *
 * `document.execCommand` is the only rich-text editing API browsers ship without
 * a dependency, so it is what these buttons use — the repo vendors no editor and
 * adding one for six commands would be a poor trade. Every command below is
 * supported in current Chromium, Firefox and Safari.
 */
const COMMANDS = [
  { command: 'bold', label: 'Bold (Ctrl+B)', Icon: Bold },
  { command: 'italic', label: 'Italic (Ctrl+I)', Icon: Italic },
  { command: 'underline', label: 'Underline (Ctrl+U)', Icon: Underline },
  { command: 'insertUnorderedList', label: 'Bulleted list', Icon: List },
  { command: 'insertOrderedList', label: 'Numbered list', Icon: ListOrdered },
  { command: 'removeFormat', label: 'Clear formatting', Icon: RemoveFormatting },
];

/**
 * A single editable rich-text field.
 *
 * Kept uncontrolled on purpose: the DOM owns the caret, and the incoming value is
 * written back only when it genuinely differs from what is on screen.
 * Re-rendering `innerHTML` on every keystroke is what throws the caret to the
 * start of the field in React.
 */
export default function RichTextEditor({
  value,
  onChange,
  label,
  multiline = true,
  placeholder = '',
  className = '',
}) {
  const editorRef = useRef(null);
  const [active, setActive] = useState({});
  const fieldId = useId();

  useEffect(() => {
    const node = editorRef.current;
    if (!node) return;
    const next = sanitizeRichHtml(value || '');
    if (node.innerHTML !== next) node.innerHTML = next;
  }, [value]);

  const emit = useCallback(() => {
    const node = editorRef.current;
    if (node) onChange(sanitizeRichHtml(node.innerHTML));
  }, [onChange]);

  const refreshActive = useCallback(() => {
    if (typeof document.queryCommandState !== 'function') return;
    const next = {};
    COMMANDS.forEach(({ command }) => {
      if (command === 'removeFormat') return;
      try {
        next[command] = document.queryCommandState(command);
      } catch {
        next[command] = false;
      }
    });
    setActive(next);
  }, []);

  const run = (command) => {
    const node = editorRef.current;
    if (!node) return;
    node.focus();
    document.execCommand(command, false, null);
    emit();
    refreshActive();
  };

  /**
   * A paste from Word arrives as styled HTML. It is reduced to the allowlist
   * before it lands, so a pasted heading keeps its words and loses its fonts,
   * colours and anything event-handler shaped.
   */
  const handlePaste = (event) => {
    const clip = event.clipboardData;
    if (!clip) return;
    event.preventDefault();

    const cleanHtml = sanitizeRichHtml(clip.getData('text/html') || '');
    const text = clip.getData('text/plain') || '';

    if (cleanHtml && !isRichHtmlEmpty(cleanHtml)) {
      document.execCommand('insertHTML', false, cleanHtml);
    } else if (text) {
      document.execCommand('insertText', false, text.replace(/\r\n?/g, '\n'));
    }
    emit();
  };

  return (
    <div className={`rt-editor-wrap${className ? ` ${className}` : ''}`}>
      <div
        className="rt-toolbar no-print"
        role="toolbar"
        aria-label={`${label} formatting`}
        data-editor-chrome="true"
      >
        {COMMANDS.map(({ command, label: title, Icon }) => (
          <button
            key={command}
            type="button"
            className={`rt-tool${active[command] ? ' is-active' : ''}`}
            title={title}
            aria-label={title}
            aria-pressed={command === 'removeFormat' ? undefined : Boolean(active[command])}
            // Keep the selection: a plain click moves focus out of the field and
            // the command would then apply to nothing.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => run(command)}
          >
            <Icon size={14} />
          </button>
        ))}
      </div>

      <div
        id={fieldId}
        ref={editorRef}
        className="rt-editor"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline={multiline}
        aria-label={label}
        spellCheck
        data-placeholder={placeholder}
        onInput={emit}
        onBlur={emit}
        onKeyUp={refreshActive}
        onMouseUp={refreshActive}
        onKeyDown={(event) => {
          // A field holding one label (a duration, a title) must not grow a second
          // line, or the sheet's table row would break.
          if (event.key === 'Enter' && !multiline) event.preventDefault();
        }}
        onPaste={handlePaste}
      />
    </div>
  );
}

/**
 * An editable list of rich-text items with add and remove, so a teacher can write
 * another exercise or drop one they do not want — what a word-processor list
 * gives them.
 */
export function RichListField({ items, onChange, label, addLabel = 'Add item', ordered = true }) {
  const update = (index, next) => {
    const copy = items.slice();
    copy[index] = next;
    onChange(copy);
  };

  const remove = (index) => {
    onChange(items.filter((_item, itemIndex) => itemIndex !== index));
  };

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
            multiline={false}
            className="rt-editor-wrap--inline"
          />
          <button
            type="button"
            className="rt-list-remove no-print"
            title={`Remove item ${index + 1}`}
            aria-label={`Remove item ${index + 1}`}
            data-editor-chrome="true"
            onMouseDown={(event) => event.preventDefault()}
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
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => onChange([...items, ''])}
      >
        <Plus size={14} />
        <span>{addLabel}</span>
      </button>
    </div>
  );
}
