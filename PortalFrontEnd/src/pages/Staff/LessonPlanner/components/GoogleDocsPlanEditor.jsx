import React, { useEffect, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Paragraph from '@tiptap/extension-paragraph';
import Heading from '@tiptap/extension-heading';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableCell } from '@tiptap/extension-table-cell';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import Underline from '@tiptap/extension-underline';
import {
  AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp,
  Bold, Columns, Eraser, Highlighter, Italic, List, ListOrdered,
  Merge, PaintBucket, Plus, Redo2, RotateCcw, Rows, Split,
  Strikethrough, Table as TableIcon, Trash2, Underline as UnderlineIcon, Undo2,
} from 'lucide-react';
import './googleDocsEditor.css';

const CELL_COLORS = [
  { label: 'Default', value: null },
  { label: 'Template Peach', value: '#FBE4D5' },
  { label: 'Slate Header', value: '#F1F5F9' },
  { label: 'Sky Highlight', value: '#EFF6FF' },
  { label: 'Amber', value: '#FEF3C7' },
  { label: 'Emerald', value: '#DCFCE7' },
  { label: 'Rose', value: '#FFE4E6' },
];

const TEXT_COLORS = [
  { label: 'Default', value: '#111827' },
  { label: 'Slate', value: '#475569' },
  { label: 'Blue', value: '#0071E3' },
  { label: 'Emerald', value: '#047857' },
  { label: 'Red', value: '#B91C1C' },
];

function templateClassAttribute() {
  return {
    templateClass: {
      default: null,
      parseHTML: (element) => (element.getAttribute('class') || '')
        .split(/\s+/)
        .filter((name) => /^(?:template-1-[a-z0-9_-]+|signoff-box|signoff-title|signoff-blank-line|signature-row|doc-footer)$/i.test(name))
        .join(' ') || null,
      renderHTML: (attributes) => attributes.templateClass
        ? { class: attributes.templateClass }
        : {},
    },
  };
}

const TemplateParagraph = Paragraph.extend({
  addAttributes() {
    return { ...this.parent?.(), ...templateClassAttribute() };
  },
});

const TemplateHeading = Heading.extend({
  addAttributes() {
    return { ...this.parent?.(), ...templateClassAttribute() };
  },
});

const TemplateTable = Table.extend({
  addAttributes() {
    return { ...this.parent?.(), ...templateClassAttribute() };
  },
});

const TemplateTableRow = TableRow.extend({
  addAttributes() {
    return { ...this.parent?.(), ...templateClassAttribute() };
  },
});

function buildStyledTableCell(BaseExtension) {
  return BaseExtension.extend({
    addAttributes() {
      return {
        ...this.parent?.(),
        ...templateClassAttribute(),
        backgroundColor: {
          default: null,
          parseHTML: (element) => {
            if (element.style?.backgroundColor) {
              return element.style.backgroundColor;
            }
            const docxFill = element.getAttribute('data-docx-fill');
            if (docxFill) {
              return docxFill.startsWith('#') ? docxFill : `#${docxFill}`;
            }
            return null;
          },
          renderHTML: (attributes) => {
            if (!attributes.backgroundColor) return {};
            return {
              style: `background-color: ${attributes.backgroundColor}`,
            };
          },
        },
      };
    },
  });
}

const CustomTableCell = buildStyledTableCell(TableCell);
const CustomTableHeader = buildStyledTableCell(TableHeader);

/**
 * Full-document Google Docs-style editor backed by TipTap (ProseMirror).
 * Supports inline text/heading formatting, drag-resizable tables, cell merge/split,
 * row/column insertion/deletion, cell shading, block reordering, and undo/redo.
 */
export default function GoogleDocsPlanEditor({
  initialHtml,
  onChange,
  onResetToTemplate,
  templateId = 'template_1',
  pageOrientation = 'portrait',
}) {
  const [cellColor, setCellColor] = useState('#FBE4D5');

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        paragraph: false,
        heading: false,
      }),
      TemplateParagraph,
      TemplateHeading.configure({ levels: [1, 2, 3, 4] }),
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      TemplateTable.configure({
        resizable: true,
        allowTableNodeSelection: true,
      }),
      TemplateTableRow,
      CustomTableHeader,
      CustomTableCell,
    ],
    content: initialHtml || '<p></p>',
    editorProps: {
      attributes: {
        class: 'gdocs-prose-canvas',
        spellcheck: 'true',
      },
    },
    onUpdate: ({ editor: instance }) => {
      onChange?.(instance.getHTML());
    },
  });

  useEffect(() => {
    if (!editor || !initialHtml) return;
    const current = editor.getHTML();
    if (current === '<p></p>' && initialHtml !== '<p></p>') {
      editor.commands.setContent(initialHtml, false);
    }
  }, [editor, initialHtml]);

  if (!editor) return null;

  const moveTopLevelBlock = (direction) => {
    const { state, view } = editor;
    const { $from } = state.selection;
    if ($from.depth < 1) return;
    const index = $from.index(0);
    const doc = state.doc;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= doc.childCount) return;

    const currentNode = doc.child(index);
    const targetNode = doc.child(targetIndex);
    const posA = $from.before(1);
    const posB = direction === 'up' ? posA - targetNode.nodeSize : posA + currentNode.nodeSize;

    const tr = state.tr;
    if (direction === 'up') {
      tr.delete(posA, posA + currentNode.nodeSize);
      tr.insert(posB, currentNode);
    } else {
      tr.delete(posB, posB + targetNode.nodeSize);
      tr.insert(posA, targetNode);
    }
    view.dispatch(tr.scrollIntoView());
    editor.commands.focus();
  };

  const isInTable = editor.isActive('table');
  const currentHeading = [1, 2, 3].find((lvl) => editor.isActive('heading', { level: lvl })) || 0;

  return (
    <div className="gdocs-editor-shell">
      {/* Sticky Google Docs-style Formatting & Table Toolbar */}
      <div className="gdocs-toolbar no-print" role="toolbar" aria-label="Document formatting toolbar">
        <div className="gdocs-toolbar-group">
          <button
            type="button"
            className="gdocs-btn"
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <Undo2 size={15} />
          </button>
          <button
            type="button"
            className="gdocs-btn"
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
          >
            <Redo2 size={15} />
          </button>
        </div>

        <div className="gdocs-toolbar-sep" />

        <div className="gdocs-toolbar-group">
          <select
            className="gdocs-select"
            aria-label="Text style"
            value={currentHeading}
            onChange={(e) => {
              const lvl = Number(e.target.value);
              if (lvl === 0) editor.chain().focus().setParagraph().run();
              else editor.chain().focus().toggleHeading({ level: lvl }).run();
            }}
          >
            <option value={0}>Normal text</option>
            <option value={1}>Heading 1</option>
            <option value={2}>Heading 2</option>
            <option value={3}>Heading 3</option>
          </select>
        </div>

        <div className="gdocs-toolbar-sep" />

        <div className="gdocs-toolbar-group">
          <button
            type="button"
            className={`gdocs-btn${editor.isActive('bold') ? ' is-active' : ''}`}
            onClick={() => editor.chain().focus().toggleBold().run()}
            title="Bold"
            aria-label="Bold"
          >
            <Bold size={15} />
          </button>
          <button
            type="button"
            className={`gdocs-btn${editor.isActive('italic') ? ' is-active' : ''}`}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            title="Italic"
            aria-label="Italic"
          >
            <Italic size={15} />
          </button>
          <button
            type="button"
            className={`gdocs-btn${editor.isActive('underline') ? ' is-active' : ''}`}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            title="Underline"
            aria-label="Underline"
          >
            <UnderlineIcon size={15} />
          </button>
          <button
            type="button"
            className={`gdocs-btn${editor.isActive('strike') ? ' is-active' : ''}`}
            onClick={() => editor.chain().focus().toggleStrike().run()}
            title="Strikethrough"
            aria-label="Strikethrough"
          >
            <Strikethrough size={15} />
          </button>
          <select
            className="gdocs-select gdocs-select--compact"
            aria-label="Text color"
            onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
            defaultValue="#111827"
            title="Text color"
          >
            {TEXT_COLORS.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
          <button
            type="button"
            className={`gdocs-btn${editor.isActive('highlight') ? ' is-active' : ''}`}
            onClick={() => editor.chain().focus().toggleHighlight({ color: '#FEF08A' }).run()}
            title="Highlight text"
            aria-label="Highlight text"
          >
            <Highlighter size={15} />
          </button>
          <button
            type="button"
            className="gdocs-btn"
            onClick={() => editor.chain().focus().unsetAllMarks().run()}
            title="Clear formatting"
            aria-label="Clear formatting"
          >
            <Eraser size={15} />
          </button>
        </div>

        <div className="gdocs-toolbar-sep" />

        <div className="gdocs-toolbar-group">
          <button
            type="button"
            className={`gdocs-btn${editor.isActive({ textAlign: 'left' }) ? ' is-active' : ''}`}
            onClick={() => editor.chain().focus().setTextAlign('left').run()}
            title="Align left"
            aria-label="Align left"
          >
            <AlignLeft size={15} />
          </button>
          <button
            type="button"
            className={`gdocs-btn${editor.isActive({ textAlign: 'center' }) ? ' is-active' : ''}`}
            onClick={() => editor.chain().focus().setTextAlign('center').run()}
            title="Align center"
            aria-label="Align center"
          >
            <AlignCenter size={15} />
          </button>
          <button
            type="button"
            className={`gdocs-btn${editor.isActive({ textAlign: 'right' }) ? ' is-active' : ''}`}
            onClick={() => editor.chain().focus().setTextAlign('right').run()}
            title="Align right"
            aria-label="Align right"
          >
            <AlignRight size={15} />
          </button>
          <button
            type="button"
            className={`gdocs-btn${editor.isActive('bulletList') ? ' is-active' : ''}`}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            title="Bullet list"
            aria-label="Bullet list"
          >
            <List size={15} />
          </button>
          <button
            type="button"
            className={`gdocs-btn${editor.isActive('orderedList') ? ' is-active' : ''}`}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            title="Numbered list"
            aria-label="Numbered list"
          >
            <ListOrdered size={15} />
          </button>
        </div>

        <div className="gdocs-toolbar-sep" />

        {/* Block Move & Table Controls */}
        <div className="gdocs-toolbar-group">
          <button
            type="button"
            className="gdocs-btn"
            onClick={() => moveTopLevelBlock('up')}
            title="Move current block / table up"
            aria-label="Move block up"
          >
            <ArrowUp size={15} />
          </button>
          <button
            type="button"
            className="gdocs-btn"
            onClick={() => moveTopLevelBlock('down')}
            title="Move current block / table down"
            aria-label="Move block down"
          >
            <ArrowDown size={15} />
          </button>
          <button
            type="button"
            className="gdocs-btn"
            onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 4, withHeaderRow: true }).run()}
            title="Insert new table"
            aria-label="Insert table"
          >
            <TableIcon size={15} />
            <span>+ Table</span>
          </button>
        </div>

        {isInTable && (
          <>
            <div className="gdocs-toolbar-sep" />
            <div className="gdocs-toolbar-group">
              <button
                type="button"
                className="gdocs-btn"
                onClick={() => editor.chain().focus().addRowBefore().run()}
                title="Add row above"
              >
                <Rows size={14} /><span>+ Row ↑</span>
              </button>
              <button
                type="button"
                className="gdocs-btn"
                onClick={() => editor.chain().focus().addRowAfter().run()}
                title="Add row below"
              >
                <Plus size={14} /><span>Row ↓</span>
              </button>
              <button
                type="button"
                className="gdocs-btn"
                onClick={() => editor.chain().focus().deleteRow().run()}
                title="Delete row"
              >
                <Trash2 size={14} /><span>Row</span>
              </button>
              <button
                type="button"
                className="gdocs-btn"
                onClick={() => editor.chain().focus().addColumnBefore().run()}
                title="Add column left"
              >
                <Columns size={14} /><span>+ Col ←</span>
              </button>
              <button
                type="button"
                className="gdocs-btn"
                onClick={() => editor.chain().focus().addColumnAfter().run()}
                title="Add column right"
              >
                <Plus size={14} /><span>Col →</span>
              </button>
              <button
                type="button"
                className="gdocs-btn"
                onClick={() => editor.chain().focus().deleteColumn().run()}
                title="Delete column"
              >
                <Trash2 size={14} /><span>Col</span>
              </button>
              <button
                type="button"
                className="gdocs-btn"
                onClick={() => editor.chain().focus().mergeCells().run()}
                disabled={!editor.can().mergeCells()}
                title="Merge selected cells"
              >
                <Merge size={14} /><span>Merge</span>
              </button>
              <button
                type="button"
                className="gdocs-btn"
                onClick={() => editor.chain().focus().splitCell().run()}
                disabled={!editor.can().splitCell()}
                title="Split cell"
              >
                <Split size={14} /><span>Split</span>
              </button>
              <div className="gdocs-cell-fill">
                <PaintBucket size={14} aria-hidden="true" />
                <select
                  className="gdocs-select gdocs-select--compact"
                  aria-label="Cell fill color"
                  value={cellColor}
                  onChange={(e) => {
                    const val = e.target.value || null;
                    setCellColor(e.target.value);
                    editor.chain().focus().setCellAttribute('backgroundColor', val).run();
                  }}
                >
                  {CELL_COLORS.map((c) => (
                    <option key={c.label} value={c.value || ''}>{c.label}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className="gdocs-btn gdocs-btn--danger"
                onClick={() => editor.chain().focus().deleteTable().run()}
                title="Delete table"
              >
                <Trash2 size={14} /><span>Table</span>
              </button>
            </div>
          </>
        )}

        {onResetToTemplate && (
          <>
            <div className="gdocs-toolbar-sep" />
            <button
              type="button"
              className="gdocs-btn"
              onClick={onResetToTemplate}
              title="Reset document layout to the generated template"
            >
              <RotateCcw size={14} />
              <span>Reset layout</span>
            </button>
          </>
        )}
      </div>

      {/* TipTap Editable Document Sheet */}
      <div
        className={`ges-document-sheet gdocs-document-sheet${templateId === 'template_1' ? ' template-1-sheet' : ''}`}
        id="printable-lesson-note"
        data-template-id={templateId}
        data-page-orientation={pageOrientation}
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
