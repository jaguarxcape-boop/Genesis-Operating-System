"""
Safe, dependency-free Markdown-to-HTML renderer for Genesis OS blog posts.

All raw HTML is escaped before Markdown conversion, and link/image URLs are
strictly restricted to http(s)://, relative /, or # anchors.
"""
import html
import re


_ALLOWED_URL_RE = re.compile(r'^(https?://|/|#)', re.IGNORECASE)
_TABLE_SEP_RE = re.compile(r'^\|?(\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?$')
_HEADING_RE = re.compile(r'^(#{1,4})\s+(.+?)\s*$')
_UL_RE = re.compile(r'^\s*[-*]\s+(.+)$')
_OL_RE = re.compile(r'^\s*\d+\.\s+(.+)$')
_HR_RE = re.compile(r'^\s*(?:---+|___+|\*\*\*+)\s*$')
_BLOCKQUOTE_RE = re.compile(r'^&gt;\s?(.*)$')
_CODE_FENCE_RE = re.compile(r'^```([a-zA-Z0-9_-]*)\s*$')


def slugify_heading(text):
    """Match frontend slugifyHeading() for consistent anchor IDs."""
    plain = re.sub(r'[`*_~]', '', str(text or ''))
    plain = plain.lower()
    plain = re.sub(r'[^\w\s-]', '', plain)
    plain = re.sub(r'\s+', '-', plain).strip('-')
    return plain or 'section'


def strip_markdown_plain(text):
    """Convert Markdown text into compact plain text for meta descriptions."""
    raw = str(text or '')
    if not raw:
        return ''
    raw = re.sub(r'```[\s\S]*?```', ' ', raw)
    raw = re.sub(r'!\[([^\]]*)\]\([^)]+\)', r'\1', raw)
    raw = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', raw)
    raw = re.sub(r'^\s{0,3}#{1,6}\s+', '', raw, flags=re.MULTILINE)
    raw = re.sub(r'^\s*>\s?', '', raw, flags=re.MULTILINE)
    raw = re.sub(r'^\s*[-*+]\s+', '', raw, flags=re.MULTILINE)
    raw = re.sub(r'^\s*\d+\.\s+', '', raw, flags=re.MULTILINE)
    raw = re.sub(r'[`*_~|]', '', raw)
    raw = re.sub(r'\s+', ' ', raw).strip()
    return raw


def estimate_reading_time(content, wpm=200):
    """Estimate reading time in minutes from plain prose words."""
    plain = strip_markdown_plain(content)
    word_count = len(plain.split()) if plain else 0
    return max(1, round(word_count / max(1, wpm)))


def _sanitize_url(raw_url):
    url = html.unescape(str(raw_url or '')).strip()
    if not url or not _ALLOWED_URL_RE.match(url):
        return None
    # Strip ASCII control characters / newlines just in case
    if re.search(r'[\x00-\x1f\x7f]', url):
        return None
    return html.escape(url, quote=True)


def _render_inline(escaped_text):
    """Convert inline Markdown inside already HTML-escaped text."""
    # Protect inline code spans first so markers inside them are untouched.
    code_tokens = []

    def _stash_code(match):
        token = f'\x00CODE{len(code_tokens)}\x00'
        code_tokens.append(f'<code>{match.group(1)}</code>')
        return token

    text = re.sub(r'`([^`]+)`', _stash_code, escaped_text)

    # Images: ![alt](url) — process before links
    def _replace_image(match):
        alt = match.group(1)
        safe_url = _sanitize_url(match.group(2))
        if not safe_url:
            return alt
        return f'<img src="{safe_url}" alt="{alt}" loading="lazy" />'

    text = re.sub(r'!\[([^\]]*)\]\(([^)\s]+)\)', _replace_image, text)

    # Links: [label](url)
    def _replace_link(match):
        label = match.group(1)
        safe_url = _sanitize_url(match.group(2))
        if not safe_url:
            return label
        is_external = safe_url.startswith('http://') or safe_url.startswith('https://')
        extra = ' target="_blank" rel="noopener noreferrer"' if is_external else ''
        return f'<a href="{safe_url}"{extra}>{label}</a>'

    text = re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', _replace_link, text)

    # Emphasis (protect URLs/attributes by only matching non-tag boundaries)
    # Bold, Italic, Strikethrough — avoid breaking inside HTML tag attributes
    segments = re.split(r'(<[^>]+>)', text)
    for i in range(0, len(segments), 2):
        seg = segments[i]
        seg = re.sub(r'\*\*([^*]+)\*\*', r'<strong>\1</strong>', seg)
        seg = re.sub(r'(?<!\*)\*([^*]+)\*(?!\*)', r'<em>\1</em>', seg)
        seg = re.sub(r'~~([^~]+)~~', r'<del>\1</del>', seg)
        segments[i] = seg
    text = ''.join(segments)

    # Restore inline code tokens
    for idx, code_html in enumerate(code_tokens):
        text = text.replace(f'\x00CODE{idx}\x00', code_html)

    return text


def _split_table_row(line):
    stripped = line.strip()
    if stripped.startswith('|'):
        stripped = stripped[1:]
    if stripped.endswith('|'):
        stripped = stripped[:-1]
    return [cell.strip() for cell in stripped.split('|')]


def render_markdown_to_html(text):
    """Render Markdown text into safe HTML."""
    if not text:
        return ''

    escaped = html.escape(str(text), quote=True)
    lines = escaped.splitlines()
    out = []
    i = 0
    n = len(lines)

    while i < n:
        line = lines[i]
        stripped = line.strip()

        if not stripped:
            i += 1
            continue

        # Fenced code block
        fence_match = _CODE_FENCE_RE.match(stripped)
        if fence_match:
            lang = fence_match.group(1)
            code_lines = []
            i += 1
            while i < n and not lines[i].strip().startswith('```'):
                code_lines.append(lines[i])
                i += 1
            if i < n:
                i += 1  # consume closing fence
            class_attr = f' class="language-{html.escape(lang, quote=True)}"' if lang else ''
            out.append(f'<pre><code{class_attr}>' + '\n'.join(code_lines) + '</code></pre>')
            continue

        # Heading
        heading_match = _HEADING_RE.match(stripped)
        if heading_match:
            level = len(heading_match.group(1))
            raw_content = heading_match.group(2)
            anchor = slugify_heading(html.unescape(raw_content))
            rendered = _render_inline(raw_content)
            # Demote H1 inside article body to H2 for single-H1 semantics
            tag_level = 2 if level == 1 else level
            out.append(f'<h{tag_level} id="{html.escape(anchor, quote=True)}">{rendered}</h{tag_level}>')
            i += 1
            continue

        # Horizontal rule
        if _HR_RE.match(stripped):
            out.append('<hr />')
            i += 1
            continue

        # GFM Table (header row + separator row)
        if '|' in stripped and i + 1 < n and _TABLE_SEP_RE.match(lines[i + 1].strip()):
            headers = _split_table_row(stripped)
            i += 2  # skip header + separator
            body_rows = []
            while i < n and lines[i].strip() and '|' in lines[i]:
                body_rows.append(_split_table_row(lines[i]))
                i += 1
            thead = ''.join(f'<th scope="col">{_render_inline(h)}</th>' for h in headers)
            tbody_parts = []
            for row in body_rows:
                cells = ''.join(f'<td>{_render_inline(c)}</td>' for c in row)
                tbody_parts.append(f'<tr>{cells}</tr>')
            out.append(
                '<div class="blog-table-wrapper"><table>'
                f'<thead><tr>{thead}</tr></thead>'
                f'<tbody>{"".join(tbody_parts)}</tbody>'
                '</table></div>'
            )
            continue

        # Blockquote (supports nested simple lines)
        if _BLOCKQUOTE_RE.match(line):
            quote_lines = []
            while i < n:
                bq_match = _BLOCKQUOTE_RE.match(lines[i])
                if not bq_match:
                    break
                quote_lines.append(bq_match.group(1))
                i += 1
            inner_html = render_markdown_to_html(html.unescape('\n'.join(quote_lines)))
            out.append(f'<blockquote>{inner_html}</blockquote>')
            continue

        # Unordered list
        if _UL_RE.match(line):
            items = []
            while i < n:
                ul_match = _UL_RE.match(lines[i])
                if not ul_match:
                    break
                items.append(f'<li>{_render_inline(ul_match.group(1))}</li>')
                i += 1
            out.append('<ul>' + ''.join(items) + '</ul>')
            continue

        # Ordered list
        if _OL_RE.match(line):
            items = []
            while i < n:
                ol_match = _OL_RE.match(lines[i])
                if not ol_match:
                    break
                items.append(f'<li>{_render_inline(ol_match.group(1))}</li>')
                i += 1
            out.append('<ol>' + ''.join(items) + '</ol>')
            continue

        # Paragraph — collect consecutive non-block lines
        para_lines = []
        while i < n:
            curr = lines[i]
            curr_stripped = curr.strip()
            if (
                not curr_stripped
                or _CODE_FENCE_RE.match(curr_stripped)
                or _HEADING_RE.match(curr_stripped)
                or _HR_RE.match(curr_stripped)
                or _BLOCKQUOTE_RE.match(curr)
                or _UL_RE.match(curr)
                or _OL_RE.match(curr)
                or ('|' in curr_stripped and i + 1 < n and _TABLE_SEP_RE.match(lines[i + 1].strip()))
            ):
                break
            para_lines.append(_render_inline(curr_stripped))
            i += 1
        out.append('<p>' + '<br />\n'.join(para_lines) + '</p>')

    return '\n'.join(out)
