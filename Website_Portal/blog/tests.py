import json
import re
from datetime import timedelta

from django.core.exceptions import ValidationError
from django.test import TestCase, override_settings
from django.utils import timezone

from .models import BlogCategory, BlogPost, BlogTag

LEARN = {'HTTP_HOST': 'learn.genesisengine.org'}


def make_post(slug='post-one', **kwargs):
    defaults = dict(
        title=slug.replace('-', ' ').title(),
        slug=slug,
        content='First paragraph.\n\nSecond paragraph.',
        status=BlogPost.STATUS_PUBLISHED,
        is_published=True,
        published_at=timezone.now() - timedelta(days=1),
    )
    defaults.update(kwargs)
    return BlogPost.objects.create(**defaults)


class BlogTestCase(TestCase):
    def setUp(self):
        # Migration 0002 seeds content; start every test from an empty blog.
        BlogPost.objects.all().delete()
        BlogTag.objects.all().delete()
        BlogCategory.objects.all().delete()


@override_settings(ALLOWED_HOSTS=['*'], SECURE_SSL_REDIRECT=False)
class BlogPagesTests(BlogTestCase):
    def test_list_and_detail_render_with_canonical_and_metadata(self):
        make_post(excerpt='Short summary', featured_image='https://cdn.example.com/i.png')
        resp = self.client.get('/blog/', **LEARN)
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, '<link rel="canonical" href="https://learn.genesisengine.org/blog/" />')
        self.assertContains(resp, '/blog/post-one/')

        resp = self.client.get('/blog/post-one/', **LEARN)
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, 'href="https://learn.genesisengine.org/blog/post-one/"')
        self.assertContains(resp, 'og:image')
        self.assertContains(resp, 'application/ld+json')
        self.assertEqual(len(re.findall(r'<main', resp.content.decode())), 1)

    def test_unpublished_and_future_posts_are_404(self):
        make_post('draft', status=BlogPost.STATUS_DRAFT, is_published=False, published_at=None)
        make_post('future', published_at=timezone.now() + timedelta(days=3))
        for slug in ('draft', 'future'):
            self.assertEqual(self.client.get(f'/blog/{slug}/', **LEARN).status_code, 404)
        self.assertNotContains(self.client.get('/blog/', **LEARN), '/blog/future/')

    def test_post_content_is_escaped(self):
        make_post('xss', content='<script>alert(1)</script>', title='<img src=x onerror=alert(1)>',
                  seo_description='"><script>x</script>')
        body = self.client.get('/blog/xss/', **LEARN).content.decode()
        self.assertNotIn('<script>alert(1)</script>', body)
        self.assertNotIn('<img src=x', body)
        self.assertNotIn('"><script>x', body)

    def test_json_ld_cannot_break_out_of_script_tag(self):
        make_post('ld', seo_title='</script><script>alert(1)</script>')
        body = self.client.get('/blog/ld/', **LEARN).content.decode()
        ld = re.search(r'<script type="application/ld\+json">(.*?)</script>', body, re.S).group(1)
        self.assertEqual(json.loads(ld)['headline'], '</script><script>alert(1)</script>')

    def test_pagination_and_noindex_on_later_pages(self):
        for i in range(12):
            make_post(f'p-{i}')
        page1 = self.client.get('/blog/', **LEARN)
        self.assertContains(page1, 'index,follow,max-image-preview:large')
        self.assertContains(page1, '?page=2')
        page2 = self.client.get('/blog/?page=2', **LEARN)
        self.assertContains(page2, 'noindex,follow')
        self.assertContains(page2, 'href="https://learn.genesisengine.org/blog/"')
        self.assertEqual(self.client.get('/blog/?page=99', **LEARN).status_code, 404)

    def test_tag_filter_and_category_page(self):
        tag = BlogTag.objects.create(name='NaCCA')
        cat = BlogCategory.objects.create(name='Curriculum')
        make_post('tagged', category=cat).tags.add(tag)
        make_post('other')
        resp = self.client.get('/blog/?tag=nacca', **LEARN)
        self.assertContains(resp, '/blog/tagged/')
        self.assertNotContains(resp, '/blog/other/')
        self.assertContains(resp, 'noindex,follow')
        self.assertContains(self.client.get('/blog/category/curriculum/', **LEARN), '/blog/tagged/')
        self.assertEqual(self.client.get('/blog/category/nope/', **LEARN).status_code, 404)

    def test_redirects_to_trailing_slash_and_other_hosts_404(self):
        make_post()
        resp = self.client.get('/blog', **LEARN)
        self.assertRedirects(resp, '/blog/', status_code=301, fetch_redirect_response=False)
        resp = self.client.get('/blog/post-one', **LEARN)
        self.assertRedirects(resp, '/blog/post-one/', status_code=301, fetch_redirect_response=False)
        self.assertEqual(self.client.get('/blog/', HTTP_HOST='genesisengine.org').status_code, 404)


@override_settings(ALLOWED_HOSTS=['*'], SECURE_SSL_REDIRECT=False)
class BlogApiAndSitemapTests(BlogTestCase):
    def test_api_is_public_even_with_bad_token(self):
        make_post()
        make_post('draft', status=BlogPost.STATUS_DRAFT, is_published=False, published_at=None)
        resp = self.client.get('/api/blog/posts/', HTTP_AUTHORIZATION='Bearer garbage')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual([p['slug'] for p in resp.json()['results']], ['post-one'])
        self.assertEqual(self.client.get('/api/blog/posts/post-one/').status_code, 200)
        self.assertEqual(self.client.get('/api/blog/posts/draft/').status_code, 404)
        self.assertEqual(self.client.get('/api/blog/stats/').json(), {'published_post_count': 1})
        self.assertEqual(self.client.get('/api/blog/categories/').status_code, 200)

    def test_sitemap_lists_only_published_posts_on_separate_lines(self):
        make_post('live')
        make_post('draft', status=BlogPost.STATUS_DRAFT, is_published=False, published_at=None)
        body = self.client.get('/sitemap.xml', **LEARN).content.decode()
        self.assertIn('https://learn.genesisengine.org/blog/live/</loc><lastmod>', body)
        self.assertNotIn('https://learn.genesisengine.org/homepage', body)
        self.assertNotIn('draft', body)
        self.assertNotIn('\\n', body)
        self.assertIn('/blog/</loc></url>\n', body)


class BlogModelTests(BlogTestCase):
    def test_auto_slug_is_unique_and_not_reserved(self):
        a = BlogPost.objects.create(title='Same Title', content='x')
        b = BlogPost.objects.create(title='Same Title', content='x')
        c = BlogPost.objects.create(title='Category', content='x')
        self.assertEqual((a.slug, b.slug), ('same-title', 'same-title-2'))
        self.assertEqual(c.slug, 'category-post')

    def test_reserved_slug_fails_validation(self):
        with self.assertRaises(ValidationError):
            BlogPost(title='x', slug='category', content='x').full_clean()

    def test_published_at_only_set_when_actually_live(self):
        draft = BlogPost.objects.create(title='D', content='x', is_published=True)
        self.assertIsNone(draft.published_at)
        live = BlogPost.objects.create(
            title='L', content='x', is_published=True, status=BlogPost.STATUS_PUBLISHED
        )
        self.assertIsNotNone(live.published_at)
