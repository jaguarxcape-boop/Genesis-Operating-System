/**
 * Genesis OS — Django Admin Markdown Editor & Real-Time Live Preview
 */

(function () {
  'use strict';

  const ALLOWED_URL_RE = /^(https?:\/\/|\/|#)/i;

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function sanitizeUrl(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (!url || !ALLOWED_URL_RE.test(url)) return null;
    if (/[\x00-\x1f\x7f]/.test(url)) return null;
    return url;
  }

  function stripMarkdownPlain(md) {
    return String(md || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s*>\s?/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '')
      .replace(/^\s*\d+\.\s+/gm, '')
      .replace(/[`*_~|]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function estimateReadingTime(md) {
    const plain = stripMarkdownPlain(md);
    const words = plain ? plain.split(/\s+/).length : 0;
    return {
      words,
      minutes: Math.max(1, Math.round(words / 200)),
    };
  }

  function renderInline(rawEscaped) {
    // Stash inline code spans so bold/italic/link regexes never touch them.
    const codeTokens = [];
    let text = rawEscaped.replace(/`([^`]+)`/g, function (_, code) {
      const token = '\x00ICODE' + codeTokens.length + '\x00';
      codeTokens.push('<code>' + code + '</code>');
      return token;
    });

    // Images ![alt](url)
    text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (_, alt, url) {
      const safe = sanitizeUrl(url);
      if (!safe) return alt;
      return '<img src="' + safe + '" alt="' + alt + '" loading="lazy" />';
    });

    // Links [label](url)
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, url) {
      const safe = sanitizeUrl(url);
      if (!safe) return label;
      const isExternal = /^https?:\/\//i.test(safe);
      const attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
      return '<a href="' + safe + '"' + attrs + '>' + label + '</a>';
    });

    // Formatting only outside HTML tags so URL attributes are untouched.
    const segments = text.split(/(<[^>]+>)/);
    for (let i = 0; i < segments.length; i += 2) {
      let seg = segments[i];
      seg = seg.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      seg = seg.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>');
      seg = seg.replace(/~~([^~]+)~~/g, '<del>$1</del>');
      segments[i] = seg;
    }
    text = segments.join('');

    codeTokens.forEach(function (codeHtml, idx) {
      text = text.replace('\x00ICODE' + idx + '\x00', codeHtml);
    });
    return text;
  }

  function splitTableRow(line) {
    let trimmed = line.trim();
    if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
    if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
    return trimmed.split('|').map(function (c) { return c.trim(); });
  }

  function parseMarkdown(md) {
    if (!md || !md.trim()) {
      return '<p style="color: #94a3b8; font-style: italic;">Start typing in the editor on the left to see live formatting…</p>';
    }

    const lines = escapeHtml(md).split(/\r?\n/);
    const out = [];
    const tableSepRe = /^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$/;
    const headingRe = /^(#{1,4})\s+(.+?)\s*$/;
    const ulRe = /^\s*[-*]\s+(.+)$/;
    const olRe = /^\s*\d+\.\s+(.+)$/;
    const hrRe = /^\s*(?:---+|___+|\*\*\*+)\s*$/;
    const bqRe = /^&gt;\s?(.*)$/;
    const fenceRe = /^```([a-zA-Z0-9_-]*)\s*$/;

    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const stripped = line.trim();

      if (!stripped) {
        i += 1;
        continue;
      }

      // Fenced code blocks (kept completely raw/escaped)
      const fenceMatch = stripped.match(fenceRe);
      if (fenceMatch) {
        const lang = fenceMatch[1];
        const codeLines = [];
        i += 1;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i += 1;
        }
        if (i < lines.length) i += 1;
        const cls = lang ? ' class="language-' + lang + '"' : '';
        out.push('<pre><code' + cls + '>' + codeLines.join('\n') + '</code></pre>');
        continue;
      }

      // Headings
      const hMatch = stripped.match(headingRe);
      if (hMatch) {
        const level = hMatch[1].length;
        out.push('<h' + level + '>' + renderInline(hMatch[2]) + '</h' + level + '>');
        i += 1;
        continue;
      }

      // Horizontal Rule
      if (hrRe.test(stripped)) {
        out.push('<hr>');
        i += 1;
        continue;
      }

      // GFM Table
      if (stripped.includes('|') && i + 1 < lines.length && tableSepRe.test(lines[i + 1].trim())) {
        const headers = splitTableRow(stripped);
        i += 2;
        const bodyRows = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
          bodyRows.push(splitTableRow(lines[i]));
          i += 1;
        }
        let tableHtml = '<div class="genesis-preview-table-wrapper"><table class="genesis-preview-table"><thead><tr>';
        headers.forEach(function (h) {
          tableHtml += '<th>' + renderInline(h) + '</th>';
        });
        tableHtml += '</tr></thead><tbody>';
        bodyRows.forEach(function (row) {
          tableHtml += '<tr>';
          row.forEach(function (c) {
            tableHtml += '<td>' + renderInline(c) + '</td>';
          });
          tableHtml += '</tr>';
        });
        tableHtml += '</tbody></table></div>';
        out.push(tableHtml);
        continue;
      }

      // Blockquote
      if (bqRe.test(line)) {
        const qLines = [];
        while (i < lines.length) {
          const bqMatch = lines[i].match(bqRe);
          if (!bqMatch) break;
          qLines.push(bqMatch[1]);
          i += 1;
        }
        const unescapedQuote = qLines.join('\n')
          .replace(/&quot;/g, '"')
          .replace(/&gt;/g, '>')
          .replace(/&lt;/g, '<')
          .replace(/&amp;/g, '&');
        out.push('<blockquote>' + parseMarkdown(unescapedQuote) + '</blockquote>');
        continue;
      }

      // Unordered List
      if (ulRe.test(line)) {
        const items = [];
        while (i < lines.length) {
          const ulMatch = lines[i].match(ulRe);
          if (!ulMatch) break;
          items.push('<li>' + renderInline(ulMatch[1]) + '</li>');
          i += 1;
        }
        out.push('<ul>' + items.join('') + '</ul>');
        continue;
      }

      // Ordered List
      if (olRe.test(line)) {
        const items = [];
        while (i < lines.length) {
          const olMatch = lines[i].match(olRe);
          if (!olMatch) break;
          items.push('<li>' + renderInline(olMatch[1]) + '</li>');
          i += 1;
        }
        out.push('<ol>' + items.join('') + '</ol>');
        continue;
      }

      // Paragraph
      const paraLines = [];
      while (i < lines.length) {
        const curr = lines[i];
        const currStripped = curr.trim();
        if (
          !currStripped ||
          fenceRe.test(currStripped) ||
          headingRe.test(currStripped) ||
          hrRe.test(currStripped) ||
          bqRe.test(curr) ||
          ulRe.test(curr) ||
          olRe.test(curr) ||
          (currStripped.includes('|') && i + 1 < lines.length && tableSepRe.test(lines[i + 1].trim()))
        ) {
          break;
        }
        paraLines.push(renderInline(currStripped));
        i += 1;
      }
      out.push('<p>' + paraLines.join('<br>') + '</p>');
    }

    return out.join('\n');
  }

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
        <button type="button" class="genesis-btn" data-action="link" title="Insert Link">Link</button>
        <button type="button" class="genesis-btn" data-action="image" title="Insert Image">Image</button>
        <button type="button" class="genesis-btn" data-action="table" title="Insert Table">Table</button>
        <button type="button" class="genesis-btn" data-action="code" title="Code Block">&lt;/&gt;</button>
        <span style="color: #cbd5e1; margin: 0 2px;">|</span>
        <button type="button" class="genesis-btn btn-special" data-action="nacca" title="Insert NaCCA Exemplar Callout">NaCCA Box</button>
      </div>

      <div class="genesis-toolbar-group">
        <div class="genesis-toolbar-stats" id="genesis-editor-stats">
          <span id="genesis-word-count">0 words</span>
          <span>•</span>
          <span id="genesis-read-time">1 min read</span>
        </div>
        <div style="display: flex; gap: 2px;">
          <button type="button" class="genesis-btn active" data-mode="split" title="Side-by-Side View">Split</button>
          <button type="button" class="genesis-btn" data-mode="edit" title="Editor Only">Edit</button>
          <button type="button" class="genesis-btn" data-mode="preview" title="Preview Only">Preview</button>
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
        <span style="color: #10b981; font-weight: 600;">Live Sync</span>
      </div>
      <div class="genesis-preview-body" id="genesis-preview-body"></div>
    `;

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
    const readingTimeInput = document.getElementById('id_reading_time');

    // Track whether the editor manually overrode #id_reading_time
    let readingTimeManuallyEdited = false;
    if (readingTimeInput) {
      const initialStats = estimateReadingTime(textarea.value);
      const initialVal = readingTimeInput.value.trim();
      if (initialVal && initialVal !== String(initialStats.minutes)) {
        readingTimeManuallyEdited = true;
      }
      readingTimeInput.addEventListener('input', function () {
        readingTimeManuallyEdited = readingTimeInput.value.trim() !== '';
      });
    }

    // 4. Update Preview & Metrics
    function updateLivePreview() {
      const text = textarea.value;
      previewBody.innerHTML = parseMarkdown(text);

      const stats = estimateReadingTime(text);
      wordCountEl.textContent = stats.words + (stats.words === 1 ? ' word' : ' words');
      readTimeEl.textContent = '~' + stats.minutes + ' min read';

      if (readingTimeInput && !readingTimeManuallyEdited) {
        readingTimeInput.value = stats.minutes;
      }
    }

    updateLivePreview();
    textarea.addEventListener('input', updateLivePreview);

    // 5. Formatting Action Helper
    function insertFormatting(prefix, suffix, defaultPlaceholder) {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const currentText = textarea.value;
      const selected = currentText.substring(start, end);
      const replacement = prefix + (selected || defaultPlaceholder) + suffix;

      textarea.focus();
      textarea.setRangeText(replacement, start, end, 'end');

      if (!selected && defaultPlaceholder) {
        textarea.setSelectionRange(start + prefix.length, start + prefix.length + defaultPlaceholder.length);
      }

      updateLivePreview();
    }

    // 6. Toolbar Click Handlers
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
            insertFormatting('![', '](https://learn.genesisengine.org/static/og-image-learn.png)', 'Alt Description');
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
              '\n\n> **NaCCA Exemplar & Teaching Activity**\n> - **Strand / Indicator:** ',
              '\n> - **Core Competency:** Critical Thinking & Problem Solving\n> - **Learning Activity:** Classroom practical inquiry\n\n',
              'B5.1.1.1.1'
            );
            break;
        }
      }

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

    // 7. Keyboard Shortcuts (Ctrl+B, Ctrl+I)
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
