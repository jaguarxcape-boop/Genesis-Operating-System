import json

from django.http import Http404
from django.shortcuts import get_object_or_404
from django.views.generic import ListView, DetailView, RedirectView
from .models import BlogPost, BlogCategory, BlogTag

SITE_ORIGIN = 'https://learn.genesisengine.org'
SITE_NAME = 'GenesisOs AI Coach'
BLOG_TITLE = 'GenesisOs AI Coach Blog | NaCCA Curriculum & Teaching Resources'
BLOG_DESCRIPTION = (
    'Read the GenesisOs AI Coach blog for NaCCA curriculum guides, lesson planning tips, '
    'and teaching resources for Ghanaian Basic Schools.'
)
ROBOTS_INDEX = 'index,follow,max-image-preview:large'
ROBOTS_NOINDEX = 'noindex,follow'


class LearnHostOnlyMixin:
    """The blog is only served on the learn host; other hosts get a 404."""

    def dispatch(self, request, *args, **kwargs):
        from Website_Portal.urls import _is_genesis_learn_host

        if not _is_genesis_learn_host(request):
            raise Http404('Blog not available on this host.')
        return super().dispatch(request, *args, **kwargs)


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
        self.tag = BlogTag.objects.filter(slug=tag_slug).first() if tag_slug else None
        if tag_slug:
            queryset = queryset.filter(tags__slug=tag_slug)
        return queryset

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        page = context.get('page_obj')
        is_thin_duplicate = bool(self.tag) or bool(page and page.number > 1)
        context['categories'] = BlogCategory.objects.all()
        context['page_title'] = BLOG_TITLE
        context['page_description'] = BLOG_DESCRIPTION
        context['heading'] = f'Posts tagged #{self.tag.name}' if self.tag else 'GenesisOs AI Coach Blog'
        context['canonical_url'] = f'{SITE_ORIGIN}/blog/'
        context['robots'] = ROBOTS_NOINDEX if is_thin_duplicate else ROBOTS_INDEX
        context['tag_query'] = f'&tag={self.tag.slug}' if self.tag else ''
        return context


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
        canonical = post.canonical_url or f'{SITE_ORIGIN}{post.get_absolute_url()}'
        ld = {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            'headline': post.meta_title,
            'description': post.meta_description,
            'datePublished': post.published_at.isoformat(),
            'dateModified': post.updated_at.isoformat(),
            'mainEntityOfPage': {'@type': 'WebPage', '@id': canonical},
            'publisher': {'@type': 'Organization', 'name': SITE_NAME, 'url': f'{SITE_ORIGIN}/'},
        }
        if post.featured_image:
            ld['image'] = post.featured_image
        if post.author:
            ld['author'] = {
                '@type': 'Person',
                'name': post.author.get_full_name() or post.author.get_username(),
            }
        context['canonical_url'] = canonical
        context['robots'] = ROBOTS_INDEX
        context['json_ld'] = _json_ld(ld)
        return context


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
        context['category'] = self.category
        context['canonical_url'] = f'{SITE_ORIGIN}{self.category.get_absolute_url()}'
        context['robots'] = ROBOTS_NOINDEX if page and page.number > 1 else ROBOTS_INDEX
        return context
