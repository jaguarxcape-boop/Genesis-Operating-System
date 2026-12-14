/**
 * Genesis OS — Django Admin Markdown Editor & Real-Time Live Preview
 */

(function () {
  'use strict';

  function initMarkdownEditor() {
    const textarea = document.getElementById('id_content');
    if (!textarea || textarea.dataset.genesisEditorInit) return;
    textarea.dataset.genesisEditorInit = 'true';

    // 1. Build Wrapper Container
    const wrapper = document.createElement('div');
    wrapper.className = 'genesis-editor-wrapper';

    // 2. Build Toolbar
    const toolbar = document.createElement('div');
    toolbar.className = 'genesis-toolbar';
    toolbar.innerHTML = `
      <div class="genesis-toolbar-group">
        <button type="button" class="genesis-btn" data-action="bold" title="Bold (Ctrl+B)"><b>B</b></button>
        <button type="button" class="genesis-btn" data-action="italic" title="Italic (Ctrl+I)"><i>I</i></button>
        <span style="color: #cbd5e1; margin: 0 2px;">|</span>
        <button type="button" class="genesis-btn" data-action="h2" title="Heading 2"><b>H2</b></button>
        <button type="button" class="genesis-btn" data-action="h3" title="Heading 3"><b>H3</b></button>
        <span style="color: #cbd5e1; margin: 0 2px;">|</span>
        <button type="button" class="genesis-btn" data-action="quote" title="Quote / Callout">“ Quote</button>
        <button type="button" class="genesis-btn" data-action="ul" title="Bullet List">• List</button>
        <button type="button" class="genesis-btn" data-action="ol" title="Numbered List">1. List</button>
        <button type="button" class="genesis-btn" data-action="link" title="Insert Link">🔗 Link</button>
        <button type="button" class="genesis-btn" data-action="image" title="Insert Image">🖼️ Image</button>
        <button type="button" class="genesis-btn" data-action="table" title="Insert Table">⊞ Table</button>
        <button type="button" class="genesis-btn" data-action="code" title="Code Block">&lt;/&gt;</button>
        <span style="color: #cbd5e1; margin: 0 2px;">|</span>
        <button type="button" class="genesis-btn btn-special" data-action="nacca" title="Insert NaCCA Exemplar Callout">💡 NaCCA Box</button>
      </div>

      <div class="genesis-toolbar-group">
        <div class="genesis-toolbar-stats" id="genesis-editor-stats">
          <span id="genesis-word-count">0 words</span>
          <span>•</span>
          <span id="genesis-read-time">1 min read</span>
        </div>
        <div style="display: flex; gap: 2px;">
          <button type="button" class="genesis-btn active" data-mode="split" title="Side-by-Side View">◫ Split</button>
          <button type="button" class="genesis-btn" data-mode="edit" title="Editor Only">✏️ Edit</button>
          <button type="button" class="genesis-btn" data-mode="preview" title="Preview Only">👁️ Preview</button>
        </div>
      </div>
    `;

    // 3. Build Dual Panes
    const panes = document.createElement('div');
    panes.className = 'genesis-panes';

    const editCol = document.createElement('div');
    editCol.className = 'genesis-edit-column';

    const previewCol = document.createElement('div');
    previewCol.className = 'genesis-preview-column';
    previewCol.innerHTML = `
      <div class="genesis-preview-header">
        <span>Live Reader Preview (GES/NaCCA Standard)</span>
        <span style="color: #10b981; font-weight: 600;">● Live Sync</span>
      </div>
      <div class="genesis-preview-body" id="genesis-preview-body"></div>
    `;

    // Insert into DOM
    const parent = textarea.parentNode;
    parent.insertBefore(wrapper, textarea);
    wrapper.appendChild(toolbar);
    wrapper.appendChild(panes);
    panes.appendChild(editCol);
    panes.appendChild(previewCol);
    editCol.appendChild(textarea);

    const previewBody = previewCol.querySelector('#genesis-preview-body');
    const wordCountEl = toolbar.querySelector('#genesis-word-count');
    const readTimeEl = toolbar.querySelector('#genesis-read-time');

    // 4. Lightweight Markdown Parser
    function parseMarkdown(md) {
      if (!md) return '<p style="color: #94a3b8; font-style: italic;">Start typing in the editor on the left to see live formatting…</p>';

      let html = md
        // Escape HTML
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

      // Code blocks (```lang ... ```)
      html = html.replace(/```([\s\S]*?)```/g, function (match, code) {
        return '<pre><code>' + code.trim() + '</code></pre>';
      });

      // Inline code (`code`)
      html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

      // Headings
      html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
      html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
      html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

      // Blockquotes / Callouts
      html = html.replace(/^\&gt;\s?(.*$)/gim, '<blockquote><p>$1</p></blockquote>');
      // Merge adjacent blockquotes
      html = html.replace(/<\/blockquote>\s*<blockquote>/g, '');

      // Bold & Italic & Strikethrough
      html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      html = html.replace(/~~([^~]+)~~/g, '<del>$1</del>');

      // Images
      html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" loading="lazy" />');

      // Links
      html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

      // Horizontal Rules
      html = html.replace(/^---$/gim, '<hr>');

      // Lists: Unordered
      html = html.replace(/^\s*[-*]\s+(.*$)/gim, '<li>$1</li>');
      // Lists: Ordered
      html = html.replace(/^\s*\d+\.\s+(.*$)/gim, '<li>$1</li>');

      // Markdown Tables (| Header | Header | ... )
      html = html.replace(/((?:^\|[^\r\n]*\|(?:\r?\n|$))+)/gm, function (tableBlock) {
        const rawLines = tableBlock.trim().split(/\r?\n/).filter(function (l) { return l.trim().length > 0; });
        if (rawLines.length < 2) return tableBlock;

        let tableHtml = '<div class="genesis-preview-table-wrapper"><table class="genesis-preview-table">';
        let hasHeader = false;

        rawLines.forEach(function (line, index) {
          const trimmedLine = line.trim();
          // Separator row e.g. | --- | --- |
          if (/^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/.test(trimmedLine)) {
            hasHeader = true;
            return;
          }

          const rawCells = trimmedLine.split('|');
          // Handle standard pipe-bounded lines: | col1 | col2 |
          const cells = (rawCells[0].trim() === '' && rawCells[rawCells.length - 1].trim() === '')
            ? rawCells.slice(1, -1)
            : rawCells;

          if (index === 0 && !hasHeader) {
            tableHtml += '<thead><tr>';
            cells.forEach(function (c) {
              tableHtml += '<th>' + c.trim() + '</th>';
            });
            tableHtml += '</tr></thead><tbody>';
          } else {
            tableHtml += '<tr>';
            cells.forEach(function (c) {
              tableHtml += '<td>' + c.trim() + '</td>';
            });
            tableHtml += '</tr>';
          }
        });

        tableHtml += '</tbody></table></div>';
        return tableHtml;
      });

      // Paragraphs (double newlines)
      const blocks = html.split(/\n{2,}/);
      const parsedBlocks = blocks.map(function (block) {
        const trimmed = block.trim();
        if (
          trimmed.startsWith('<h1') ||
          trimmed.startsWith('<h2') ||
          trimmed.startsWith('<h3') ||
          trimmed.startsWith('<pre') ||
          trimmed.startsWith('<blockquote') ||
          trimmed.startsWith('<div class="genesis-preview-table-wrapper"') ||
          trimmed.startsWith('<hr') ||
          trimmed.startsWith('<li>')
        ) {
          if (trimmed.startsWith('<li>')) {
            return '<ul>' + trimmed + '</ul>';
          }
          return trimmed;
        }
        return '<p>' + trimmed.replace(/\n/g, '<br>') + '</p>';
      });

      return parsedBlocks.join('\n');
    }

    // 5. Update Preview & Metrics
    function updateLivePreview() {
      const text = textarea.value;
      previewBody.innerHTML = parseMarkdown(text);

      // Word count & read time
      const words = text.trim() ? text.trim().split(/\s+/).length : 0;
      const readMinutes = Math.max(1, Math.round(words / 200));

      wordCountEl.textContent = words + (words === 1 ? ' word' : ' words');
      readTimeEl.textContent = '~' + readMinutes + ' min read';

      // Auto sync reading_time input field if present on page
      const readingTimeInput = document.getElementById('id_reading_time');
      if (readingTimeInput && (!readingTimeInput.value || readingTimeInput.dataset.autoSynced === 'true')) {
        readingTimeInput.value = readMinutes;
        readingTimeInput.dataset.autoSynced = 'true';
      }
    }

    // Initial render
    updateLivePreview();
    textarea.addEventListener('input', updateLivePreview);

    // 6. Formatting Action Helper
    function insertFormatting(prefix, suffix, defaultPlaceholder) {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const currentText = textarea.value;
      const selected = currentText.substring(start, end);
      const replacement = prefix + (selected || defaultPlaceholder) + suffix;

      textarea.focus();
      textarea.setRangeText(replacement, start, end, 'end');

      // Move cursor inside if placeholder was used
      if (!selected && defaultPlaceholder) {
        textarea.setSelectionRange(start + prefix.length, start + prefix.length + defaultPlaceholder.length);
      }

      updateLivePreview();
    }

    // 7. Toolbar Click Handlers
    toolbar.addEventListener('click', function (e) {
      const btn = e.target.closest('button');
      if (!btn) return;

      const action = btn.dataset.action;
      const mode = btn.dataset.mode;

      if (action) {
        e.preventDefault();
        switch (action) {
          case 'bold':
            insertFormatting('**', '**', 'bold text');
            break;
          case 'italic':
            insertFormatting('*', '*', 'italic text');
            break;
          case 'h2':
            insertFormatting('\n\n## ', '\n', 'Heading 2');
            break;
          case 'h3':
            insertFormatting('\n\n### ', '\n', 'Heading 3');
            break;
          case 'quote':
            insertFormatting('\n\n> ', '\n', 'Important pedagogical note or highlight');
            break;
          case 'ul':
            insertFormatting('\n- ', '\n- Item 2\n- Item 3\n', 'Item 1');
            break;
          case 'ol':
            insertFormatting('\n1. ', '\n2. Step 2\n3. Step 3\n', 'Step 1');
            break;
          case 'link':
            insertFormatting('[', '](https://example.com)', 'Link Title');
            break;
          case 'image':
            insertFormatting('![', '](https://genesisengine.org/image.png)', 'Alt Description');
            break;
          case 'table':
            insertFormatting(
              '\n\n| Phase | Time | Activities & Competencies |\n| --- | --- | --- |\n| Starter | 10 min | ',
              ' |\n| Main | 25 min | Core activities and group inquiry |\n| Reflection | 10 min | Formative questions and wrap-up |\n\n',
              'Review prior knowledge and starter inquiry'
            );
            break;
          case 'code':
            insertFormatting('\n```javascript\n', '\n```\n', '// Add code or structured data here');
            break;
          case 'nacca':
            insertFormatting(
              '\n\n> 💡 **NaCCA Exemplar & Teaching Activity**\n> - **Strand / Indicator:** ',
              '\n> - **Core Competency:** Critical Thinking & Problem Solving\n> - **Learning Activity:** Classroom practical inquiry\n\n',
              'B5.1.1.1.1'
            );
            break;
        }
      }

      // View Mode Toggle (Split, Edit, Preview)
      if (mode) {
        e.preventDefault();
        toolbar.querySelectorAll('[data-mode]').forEach(function (b) {
          b.classList.remove('active');
        });
        btn.classList.add('active');

        panes.classList.remove('mode-edit-only', 'mode-preview-only');
        if (mode === 'edit') {
          panes.classList.add('mode-edit-only');
        } else if (mode === 'preview') {
          panes.classList.add('mode-preview-only');
        }
      }
    });

    // 8. Keyboard Shortcuts (Ctrl+B, Ctrl+I)
    textarea.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        insertFormatting('**', '**', 'bold text');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        insertFormatting('*', '*', 'italic text');
      }
    });
  }

  // Hook into both standard load and Django Admin inline ready
  function init() {
    initMarkdownEditor();

    // Auto-expand any collapsed fieldset containing an error
    document.querySelectorAll('fieldset.collapse').forEach(function (fs) {
      if (fs.querySelector('.errorlist') || fs.classList.contains('errors')) {
        fs.classList.remove('collapsed');
        const toggle = fs.querySelector('.collapse-toggle');
        if (toggle) toggle.textContent = 'Hide';
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
