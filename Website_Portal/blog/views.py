import json
import re
from pathlib import Path

from django.conf import settings
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils.html import escape as html_escape
from django.views.generic import DetailView, ListView, RedirectView

from .markdown_renderer import render_markdown_to_html
from .models import BlogCategory, BlogPost, BlogTag

SITE_ORIGIN = 'https://learn.genesisengine.org'
SITE_NAME = 'GenesisOs AI Coach'
BLOG_TITLE = 'GenesisOs AI Coach Blog | NaCCA Curriculum & Teaching Resources'
BLOG_DESCRIPTION = (
    'Read the GenesisOs AI Coach blog for NaCCA curriculum guides, lesson planning tips, '
    'and teaching resources for Ghanaian Basic Schools.'
)
ROBOTS_INDEX = 'index,follow,max-image-preview:large'
ROBOTS_NOINDEX = 'noindex,follow'


def _site_origin(request):
    from Website_Portal.urls import _get_learn_site_origin

    return _get_learn_site_origin(request)


def _is_staging_host(request):
    from Website_Portal.urls import _is_staging_learn_host

    return _is_staging_learn_host(request)


class LearnHostOnlyMixin:
    """The blog is only served on the learn host; other hosts get a 404."""

    def dispatch(self, request, *args, **kwargs):
        from Website_Portal.urls import _is_genesis_learn_host

        if not _is_genesis_learn_host(request):
            raise Http404('Blog not available on this host.')
        response = super().dispatch(request, *args, **kwargs)
        if _is_staging_host(request):
            response['X-Robots-Tag'] = 'noindex, nofollow'
        return response


def _published_posts():
    return BlogPost.objects.published().select_related('category', 'author').prefetch_related('tags')


def _json_ld(data):
    """Serialise for an inline <script>; escape characters that could close the tag."""
    return (
        json.dumps(data, ensure_ascii=False)
        .replace('<', '\\u003c')
        .replace('>', '\\u003e')
        .replace('&', '\\u0026')
    )


def _absolute_media_url(url, origin=SITE_ORIGIN):
    raw = str(url or '').strip()
    if not raw:
        return ''
    if raw.startswith(('http://', 'https://')):
        return raw
    if raw.startswith('/'):
        return f'{origin}{raw}'
    return f'{origin}/{raw}'


def _render_blog_spa_response(
    request,
    *,
    title,
    description,
    canonical_url,
    robots,
    og_type='website',
    og_image='',
    meta_keywords='',
    json_ld='',
    noscript_html='',
):
    """
    Serve learn.html with per-route SEO meta tags, JSON-LD, and full rendered
    HTML inside <noscript> so crawlers and direct/reload visitors get identical
    SEO parity AND the unified React UI. Returns None if learn.html is missing
    so callers can gracefully fall back to Django SSR templates.
    """
    learn_html_path = Path(settings.FRONTEND_DIST) / 'learn.html'
    if not learn_html_path.is_file():
        return None

    from Website_Portal.urls import _inject_runtime_config

    content = learn_html_path.read_text(encoding='utf-8')
    content = _inject_runtime_config(content, request)

    safe_title = html_escape(title)
    safe_description = html_escape(description)
    safe_canonical = html_escape(canonical_url)
    safe_robots = html_escape(robots)
    safe_og_type = html_escape(og_type)
    safe_og_image = html_escape(og_image) if og_image else ''
    twitter_card = 'summary_large_image' if og_image else 'summary'

    content = re.sub(r'<title>.*?</title>', lambda _: f'<title>{safe_title}</title>', content, count=1, flags=re.DOTALL | re.IGNORECASE)
    content = re.sub(r'<meta\s+name="description"[^>]*>', lambda _: f'<meta name="description" content="{safe_description}" />', content, count=1, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+name="robots"[^>]*>', lambda _: f'<meta name="robots" content="{safe_robots}" />', content, count=1, flags=re.IGNORECASE)
    content = re.sub(r'<link\s+rel="canonical"[^>]*>', lambda _: f'<link rel="canonical" href="{safe_canonical}" />', content, count=1, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+property="og:type"[^>]*>', lambda _: f'<meta property="og:type" content="{safe_og_type}" />', content, count=1, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+property="og:site_name"[^>]*>', lambda _: f'<meta property="og:site_name" content="{html_escape(SITE_NAME)}" />', content, count=1, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+property="og:url"[^>]*>', lambda _: f'<meta property="og:url" content="{safe_canonical}" />', content, count=1, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+property="og:title"[^>]*>', lambda _: f'<meta property="og:title" content="{safe_title}" />', content, count=1, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+property="og:description"[^>]*>', lambda _: f'<meta property="og:description" content="{safe_description}" />', content, count=1, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+name="twitter:card"[^>]*>', lambda _: f'<meta name="twitter:card" content="{twitter_card}" />', content, count=1, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+name="twitter:title"[^>]*>', lambda _: f'<meta name="twitter:title" content="{safe_title}" />', content, count=1, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+name="twitter:description"[^>]*>', lambda _: f'<meta name="twitter:description" content="{safe_description}" />', content, count=1, flags=re.IGNORECASE)

    # Remove any pre-existing optional social/keywords tags before injecting fresh ones
    extra_head_tags = []
    if meta_keywords:
        extra_head_tags.append(f'<meta name="keywords" content="{html_escape(meta_keywords)}" />')
    if safe_og_image:
        extra_head_tags.append(f'<meta property="og:image" content="{safe_og_image}" />')
        extra_head_tags.append(f'<meta name="twitter:image" content="{safe_og_image}" />')
    if extra_head_tags:
        injection = '\n    '.join(extra_head_tags) + '\n  </head>'
        content = re.sub(r'</head>', lambda _: injection, content, count=1, flags=re.IGNORECASE)

    if json_ld:
        ld_script = f'<script type="application/ld+json">{json_ld}</script>'
        if re.search(r'<script\s+type="application/ld\+json">.*?</script>', content, flags=re.DOTALL | re.IGNORECASE):
            content = re.sub(
                r'<script\s+type="application/ld\+json">.*?</script>',
                lambda _: ld_script,
                content,
                count=1,
                flags=re.DOTALL | re.IGNORECASE,
            )
        else:
            content = re.sub(r'</head>', lambda _: f'{ld_script}\n  </head>', content, count=1, flags=re.IGNORECASE)

    noscript_block = f'<noscript><main id="main-content">{noscript_html}</main></noscript>'
    content = re.sub(r'<noscript>.*?</noscript>', lambda _: noscript_block, content, count=1, flags=re.DOTALL | re.IGNORECASE)

    response = HttpResponse(content, content_type='text/html; charset=utf-8')
    response['Cache-Control'] = 'no-cache, no-store, must-revalidate'
    response['Pragma'] = 'no-cache'
    return response


def _build_listing_noscript_html(heading, description, posts, *, categories=None, page_obj=None, is_paginated=False, tag_query='', active_tag_slug=''):
    parts = [f'<h1>{html_escape(heading)}</h1>', f'<p>{html_escape(description)}</p>']
    if active_tag_slug:
        parts.append('<p><a href="/blog/">Clear tag filter</a></p>')
    if categories:
        cat_links = ''.join(
            f'<li><a href="{html_escape(cat.get_absolute_url())}">{html_escape(cat.name)}</a></li>'
            for cat in categories
        )
        parts.append(f'<nav aria-label="Blog categories"><ul>{cat_links}</ul></nav>')

    if posts:
        items = []
        for post in posts:
            post_url = html_escape(post.get_absolute_url())
            excerpt_html = f'<p>{html_escape(post.excerpt)}</p>' if post.excerpt else ''
            cat_html = (
                f'<span>{html_escape(post.category.name)}</span> '
                if post.category else ''
            )
            items.append(
                f'<article>{cat_html}<h2><a href="{post_url}">{html_escape(post.title)}</a></h2>'
                f'{excerpt_html}<a href="{post_url}">Read more</a></article>'
            )
        parts.append(''.join(items))
    else:
        if active_tag_slug:
            parts.append(
                f'<p>No blog posts found for tag #{html_escape(active_tag_slug)}. '
                '<a href="/blog/">View all posts</a></p>'
            )
        else:
            parts.append('<p>No blog posts available yet.</p>')

    if is_paginated and page_obj:
        nav_links = []
        if page_obj.has_previous():
            nav_links.append(
                f'<a href="?page={page_obj.previous_page_number()}{html_escape(tag_query)}" rel="prev">Previous</a>'
            )
        nav_links.append(f'<span>Page {page_obj.number} of {page_obj.paginator.num_pages}</span>')
        if page_obj.has_next():
            nav_links.append(
                f'<a href="?page={page_obj.next_page_number()}{html_escape(tag_query)}" rel="next">Next</a>'
            )
        parts.append(f'<nav aria-label="Blog pagination">{" ".join(nav_links)}</nav>')

    return '\n'.join(parts)


class BlogRedirectView(LearnHostOnlyMixin, RedirectView):
    """Permanent redirect to the canonical trailing-slash blog URLs."""

    permanent = True


class BlogListView(LearnHostOnlyMixin, ListView):
    """Public listing of published blog posts."""

    model = BlogPost
    template_name = 'blog/blog_list.html'
    context_object_name = 'posts'
    paginate_by = 10

    def get_queryset(self):
        queryset = _published_posts()
        tag_slug = self.request.GET.get('tag', '').strip()
        self.tag_slug = tag_slug
        self.tag = BlogTag.objects.filter(slug=tag_slug).first() if tag_slug else None
        if tag_slug:
            queryset = queryset.filter(tags__slug=tag_slug)
        return queryset

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        page = context.get('page_obj')
        is_thin_duplicate = bool(self.tag_slug) or bool(page and page.number > 1)
        tag_label = self.tag.name if self.tag else self.tag_slug
        origin = _site_origin(self.request)
        context['categories'] = BlogCategory.objects.all()
        context['page_title'] = BLOG_TITLE
        context['page_description'] = BLOG_DESCRIPTION
        context['heading'] = f'Posts tagged #{tag_label}' if self.tag_slug else 'GenesisOs AI Coach Blog'
        context['canonical_url'] = f'{origin}/blog/'
        context['robots'] = (
            'noindex,nofollow'
            if _is_staging_host(self.request)
            else (ROBOTS_NOINDEX if is_thin_duplicate else ROBOTS_INDEX)
        )
        context['active_tag_slug'] = self.tag_slug
        context['tag_query'] = f'&tag={self.tag_slug}' if self.tag_slug else ''
        return context

    def render_to_response(self, context, **response_kwargs):
        noscript_html = _build_listing_noscript_html(
            context['heading'],
            context['page_description'],
            context['posts'],
            categories=context.get('categories'),
            page_obj=context.get('page_obj'),
            is_paginated=context.get('is_paginated', False),
            tag_query=context.get('tag_query', ''),
            active_tag_slug=context.get('active_tag_slug', ''),
        )
        spa_response = _render_blog_spa_response(
            self.request,
            title=context['page_title'],
            description=context['page_description'],
            canonical_url=context['canonical_url'],
            robots=context['robots'],
            noscript_html=noscript_html,
        )
        if spa_response is not None:
            return spa_response
        return super().render_to_response(context, **response_kwargs)


class BlogDetailView(LearnHostOnlyMixin, DetailView):
    """Detail view for a single published blog post by slug."""

    model = BlogPost
    template_name = 'blog/blog_detail.html'
    context_object_name = 'post'

    def get_queryset(self):
        return _published_posts()

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        post = self.object
        origin = _site_origin(self.request)
        canonical = post.canonical_url or f'{origin}{post.get_absolute_url()}'
        abs_image = _absolute_media_url(post.resolved_featured_image, origin=origin)
        ld = {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            'headline': post.meta_title,
            'description': post.meta_description,
            'datePublished': post.published_at.isoformat(),
            'dateModified': post.updated_at.isoformat(),
            'mainEntityOfPage': {'@type': 'WebPage', '@id': canonical},
            'publisher': {'@type': 'Organization', 'name': SITE_NAME, 'url': f'{origin}/'},
        }
        if abs_image:
            ld['image'] = abs_image
        if post.author:
            ld['author'] = {
                '@type': 'Person',
                'name': post.author.get_full_name() or post.author.get_username(),
            }
        context['canonical_url'] = canonical
        context['robots'] = 'noindex,nofollow' if _is_staging_host(self.request) else ROBOTS_INDEX
        context['abs_featured_image'] = abs_image
        context['json_ld'] = _json_ld(ld)
        return context

    def render_to_response(self, context, **response_kwargs):
        post = self.object
        parts = [f'<article><h1>{html_escape(post.title)}</h1>']
        if post.category:
            parts.append(
                f'<p><a href="{html_escape(post.category.get_absolute_url())}">'
                f'{html_escape(post.category.name)}</a></p>'
            )
        if post.excerpt:
            parts.append(f'<p>{html_escape(post.excerpt)}</p>')
        if context.get('abs_featured_image'):
            parts.append(
                f'<img src="{html_escape(context["abs_featured_image"])}" alt="{html_escape(post.title)}" />'
            )
        parts.append(render_markdown_to_html(post.content))
        tags = list(post.tags.all())
        if tags:
            tag_links = ' '.join(
                f'<a href="/blog/?tag={html_escape(t.slug)}">#{html_escape(t.name)}</a>'
                for t in tags
            )
            parts.append(f'<p>{tag_links}</p>')
        parts.append('<p><a href="/blog/">Back to Blog</a></p></article>')

        spa_response = _render_blog_spa_response(
            self.request,
            title=post.meta_title,
            description=post.meta_description,
            canonical_url=context['canonical_url'],
            robots=context['robots'],
            og_type='article',
            og_image=context.get('abs_featured_image', ''),
            meta_keywords=post.seo_keywords or '',
            json_ld=context['json_ld'],
            noscript_html='\n'.join(parts),
        )
        if spa_response is not None:
            return spa_response
        return super().render_to_response(context, **response_kwargs)


class BlogDraftPreviewView(DetailView):
    """
    Staff-only preview for Draft, Scheduled, or Published posts.
    Deliberately does NOT use LearnHostOnlyMixin so editors clicking Preview
    from /genesis-admin/ stay on the same origin and keep their session cookie.
    """

    model = BlogPost
    template_name = 'blog/blog_detail.html'
    context_object_name = 'post'

    def dispatch(self, request, *args, **kwargs):
        from .admin import is_platform_blog_editor

        if not is_platform_blog_editor(request.user):
            raise Http404('Not found.')
        return super().dispatch(request, *args, **kwargs)

    def get_queryset(self):
        return BlogPost.objects.select_related('category', 'author').prefetch_related('tags')

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        post = self.object
        canonical = post.canonical_url or f'{SITE_ORIGIN}{post.get_absolute_url()}'
        abs_image = _absolute_media_url(post.resolved_featured_image)
        published_ref = post.published_at or post.created_at
        ld = {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            'headline': post.meta_title,
            'description': post.meta_description,
            'datePublished': published_ref.isoformat(),
            'dateModified': post.updated_at.isoformat(),
            'mainEntityOfPage': {'@type': 'WebPage', '@id': canonical},
            'publisher': {'@type': 'Organization', 'name': SITE_NAME, 'url': f'{SITE_ORIGIN}/'},
        }
        if abs_image:
            ld['image'] = abs_image
        if post.author:
            ld['author'] = {
                '@type': 'Person',
                'name': post.author.get_full_name() or post.author.get_username(),
            }
        context['is_preview'] = True
        context['canonical_url'] = canonical
        context['robots'] = 'noindex,nofollow'
        context['abs_featured_image'] = abs_image
        context['json_ld'] = _json_ld(ld)
        return context

    def render_to_response(self, context, **response_kwargs):
        response = super().render_to_response(context, **response_kwargs)
        response['Cache-Control'] = 'no-cache, no-store, must-revalidate'
        response['Pragma'] = 'no-cache'
        return response


class BlogCategoryDetailView(LearnHostOnlyMixin, ListView):
    """Blog posts filtered by category."""

    model = BlogPost
    template_name = 'blog/blog_category.html'
    context_object_name = 'posts'
    paginate_by = 10

    def get_queryset(self):
        self.category = get_object_or_404(BlogCategory, slug=self.kwargs['slug'])
        return _published_posts().filter(category=self.category)

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        page = context.get('page_obj')
        origin = _site_origin(self.request)
        context['category'] = self.category
        context['canonical_url'] = f'{origin}{self.category.get_absolute_url()}'
        context['robots'] = (
            'noindex,nofollow'
            if _is_staging_host(self.request)
            else (ROBOTS_NOINDEX if page and page.number > 1 else ROBOTS_INDEX)
        )
        context['page_title'] = f'{self.category.name} | GenesisOs AI Coach Blog'
        context['page_description'] = (
            self.category.description
            or f'Browse {self.category.name} blog posts from GenesisOs AI Coach. '
               'NaCCA curriculum, lesson planning, and teaching resources for Ghanaian schools.'
        )
        return context

    def render_to_response(self, context, **response_kwargs):
        noscript_html = _build_listing_noscript_html(
            self.category.name,
            context['page_description'],
            context['posts'],
            page_obj=context.get('page_obj'),
            is_paginated=context.get('is_paginated', False),
        )
        noscript_html = '<p><a href="/blog/">All Blog Posts</a></p>\n' + noscript_html
        spa_response = _render_blog_spa_response(
            self.request,
            title=context['page_title'],
            description=context['page_description'],
            canonical_url=context['canonical_url'],
            robots=context['robots'],
            noscript_html=noscript_html,
        )
        if spa_response is not None:
            return spa_response
        return super().render_to_response(context, **response_kwargs)
