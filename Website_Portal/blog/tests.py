import json
import re
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group, Permission
from django.contrib.messages.storage.fallback import FallbackStorage
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import RequestFactory, TestCase, override_settings
from django.utils import timezone

from accounts.models import School
from .admin import BLOG_EDITORS_GROUP, BlogPostAdmin, is_platform_blog_editor
from .markdown_renderer import estimate_reading_time, render_markdown_to_html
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

    def test_study_staging_host_serves_blog_with_study_origin_and_noindex(self):
        make_post(excerpt='Staging summary')
        study = {'HTTP_HOST': 'study.genesisengine.org'}

        list_resp = self.client.get('/blog/', **study)
        self.assertEqual(list_resp.status_code, 200)
        self.assertEqual(list_resp.headers.get('X-Robots-Tag'), 'noindex, nofollow')
        self.assertContains(list_resp, '<link rel="canonical" href="https://study.genesisengine.org/blog/" />')
        self.assertContains(list_resp, 'content="noindex,nofollow"')

        detail_resp = self.client.get('/blog/post-one/', **study)
        self.assertEqual(detail_resp.status_code, 200)
        self.assertEqual(detail_resp.headers.get('X-Robots-Tag'), 'noindex, nofollow')
        self.assertContains(detail_resp, '<link rel="canonical" href="https://study.genesisengine.org/blog/post-one/" />')
        self.assertContains(detail_resp, 'content="noindex,nofollow"')

        sitemap_resp = self.client.get('/sitemap.xml', **study)
        self.assertEqual(sitemap_resp.status_code, 404)
        self.assertEqual(sitemap_resp.headers.get('X-Robots-Tag'), 'noindex, nofollow')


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
        cat_live = BlogCategory.objects.create(name='NaCCA Live', slug='nacca-live')
        BlogCategory.objects.create(name='Empty Cat', slug='empty-cat')
        make_post('live', category=cat_live)
        make_post('draft', status=BlogPost.STATUS_DRAFT, is_published=False, published_at=None)
        body = self.client.get('/sitemap.xml', **LEARN).content.decode()
        self.assertIn('https://learn.genesisengine.org/blog/live/</loc><lastmod>', body)
        self.assertIn('https://learn.genesisengine.org/blog/category/nacca-live/</loc></url>', body)
        self.assertNotIn('empty-cat', body)
        self.assertNotIn('https://learn.genesisengine.org/homepage', body)
        self.assertNotIn('draft', body)
        self.assertNotIn('\\n', body)
        self.assertIn('/blog/</loc></url>\n', body)

    def test_api_filters_search_ordering_and_pagination(self):
        cat_a = BlogCategory.objects.create(name='Curriculum', slug='curriculum')
        cat_b = BlogCategory.objects.create(name='Planning', slug='planning')
        tag_jhs = BlogTag.objects.create(name='JHS', slug='jhs')
        tag_sci = BlogTag.objects.create(name='Science', slug='science')

        now = timezone.now()
        p1 = make_post('alpha-guide', title='Alpha Science Guide', category=cat_a, published_at=now - timedelta(days=5))
        p1.tags.add(tag_jhs, tag_sci)
        p2 = make_post('beta-plan', title='Beta Lesson Plan', category=cat_b, published_at=now - timedelta(days=2))
        p2.tags.add(tag_jhs)
        make_post('gamma-note', title='Gamma Note', category=cat_a, published_at=now - timedelta(days=1))

        # Category filter
        resp = self.client.get('/api/blog/posts/?category=planning')
        self.assertEqual([p['slug'] for p in resp.json()['results']], ['beta-plan'])

        # Tag filter
        resp = self.client.get('/api/blog/posts/?tag=jhs')
        self.assertEqual(resp.json()['count'], 2)
        self.assertEqual([p['slug'] for p in resp.json()['results']], ['beta-plan', 'alpha-guide'])

        # Search filter (no duplicates even when matching title + tag)
        resp = self.client.get('/api/blog/posts/?search=Science')
        self.assertEqual(resp.json()['count'], 1)
        self.assertEqual([p['slug'] for p in resp.json()['results']], ['alpha-guide'])

        # Oldest ordering
        resp = self.client.get('/api/blog/posts/?ordering=oldest')
        self.assertEqual(resp.json()['results'][0]['slug'], 'alpha-guide')

        # Pagination: add 8 more -> 11 total -> page 1 = 9, page 2 = 2
        for i in range(8):
            make_post(f'extra-{i}', published_at=now - timedelta(days=10 + i))
        page1 = self.client.get('/api/blog/posts/').json()
        page2 = self.client.get('/api/blog/posts/?page=2').json()
        self.assertEqual(page1['count'], 11)
        self.assertEqual(len(page1['results']), 9)
        self.assertIsNotNone(page1['next'])
        self.assertEqual(len(page2['results']), 2)
        self.assertIsNotNone(page2['previous'])

    def test_categories_include_published_post_count(self):
        cat_live = BlogCategory.objects.create(name='Teaching', slug='teaching')
        BlogCategory.objects.create(name='Empty', slug='empty')
        make_post('pub-1', category=cat_live)
        make_post('draft-1', category=cat_live, status=BlogPost.STATUS_DRAFT, is_published=False, published_at=None)
        make_post('future-1', category=cat_live, published_at=timezone.now() + timedelta(days=3))

        data = self.client.get('/api/blog/categories/').json()
        counts = {item['slug']: item['post_count'] for item in data}
        self.assertEqual(counts, {'empty': 0, 'teaching': 1})

    def test_related_posts_prioritize_category_and_shared_tags(self):
        cat_a = BlogCategory.objects.create(name='NaCCA', slug='nacca')
        cat_b = BlogCategory.objects.create(name='AI', slug='ai')
        t1 = BlogTag.objects.create(name='Basic 5', slug='basic-5')
        t2 = BlogTag.objects.create(name='Science', slug='science')

        target = make_post('target', category=cat_a)
        target.tags.add(t1, t2)

        same_cat_both_tags = make_post('best-match', category=cat_a)
        same_cat_both_tags.tags.add(t1, t2)

        same_cat_no_tags = make_post('same-cat', category=cat_a)

        diff_cat_one_tag = make_post('shared-tag', category=cat_b)
        diff_cat_one_tag.tags.add(t1)

        make_post('unrelated', category=cat_b)
        make_post('draft-match', category=cat_a, status=BlogPost.STATUS_DRAFT, is_published=False, published_at=None)

        resp = self.client.get('/api/blog/posts/target/related/')
        self.assertEqual(resp.status_code, 200)
        slugs = [p['slug'] for p in resp.json()]
        self.assertEqual(slugs, ['best-match', 'same-cat', 'shared-tag'])
        self.assertNotIn('target', slugs)
        self.assertNotIn('draft-match', slugs)


class BlogModelTests(BlogTestCase):
    def test_auto_slug_is_unique_and_not_reserved(self):
        a = BlogPost.objects.create(title='Same Title', content='x')
        b = BlogPost.objects.create(title='Same Title', content='x')
        c = BlogPost.objects.create(title='Category', content='x')
        d = BlogPost.objects.create(title='Preview', content='x')
        self.assertEqual((a.slug, b.slug), ('same-title', 'same-title-2'))
        self.assertEqual(c.slug, 'category-post')
        self.assertEqual(d.slug, 'preview-post')

    def test_reserved_slug_fails_validation(self):
        for reserved in ('category', 'preview'):
            with self.assertRaises(ValidationError):
                BlogPost(title='x', slug=reserved, content='x').full_clean()

    def test_published_at_only_set_when_actually_live(self):
        draft = BlogPost.objects.create(title='D', content='x', is_published=True)
        self.assertFalse(draft.is_published)
        self.assertIsNone(draft.published_at)
        self.assertEqual(draft.publish_state, 'Draft')

        live = BlogPost.objects.create(
            title='L', content='x', status=BlogPost.STATUS_PUBLISHED
        )
        self.assertTrue(live.is_published)
        self.assertIsNotNone(live.published_at)
        self.assertEqual(live.publish_state, 'Published')

        # Transition back to draft keeps is_published synchronized
        live.status = BlogPost.STATUS_DRAFT
        live.save()
        live.refresh_from_db()
        self.assertFalse(live.is_published)
        self.assertEqual(live.publish_state, 'Draft')

    def test_reading_time_auto_calc_and_manual_override(self):
        words = ' '.join(['word'] * 600)
        auto_post = BlogPost.objects.create(
            title='Auto Read Time',
            content=f'# Heading\n\n```python\n{"x = 1\n" * 400}```\n\n{words}',
        )
        self.assertEqual(auto_post.reading_time, estimate_reading_time(auto_post.content))
        self.assertEqual(auto_post.reading_time, 3)

        manual_post = BlogPost.objects.create(
            title='Manual Read Time',
            content='short text',
            reading_time=12,
        )
        self.assertEqual(manual_post.reading_time, 12)

    def test_publish_state_scheduled(self):
        scheduled = make_post(
            'scheduled-one',
            published_at=timezone.now() + timedelta(days=2),
        )
        self.assertEqual(scheduled.publish_state, 'Scheduled')
        self.assertFalse(scheduled.is_live)

    def test_resolved_featured_image_prefers_cover_image(self):
        gif_bytes = (
            b'GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff'
            b'!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00'
            b'\x00\x02\x02D\x01\x00;'
        )
        uploaded = SimpleUploadedFile('cover.gif', gif_bytes, content_type='image/gif')
        post = make_post(
            'with-cover',
            featured_image='/static/og-image-learn.png',
            cover_image=uploaded,
        )
        self.assertIn('cover', post.resolved_featured_image)
        post.cover_image.delete(save=False)


class BlogMarkdownAndAssetsTests(BlogTestCase):
    def test_markdown_renderer_converts_blocks_and_blocks_xss(self):
        md = (
            '# Main Title\n\n'
            '## Section One\n\n'
            'Visit [Genesis](https://learn.genesisengine.org/) or [bad](javascript:alert(1)).\n\n'
            '<script>alert(1)</script>\n\n'
            '<img src=x onerror=alert(1)>\n\n'
            '1. First step\n'
            '2. Second step\n\n'
            '| Phase | Time |\n'
            '| --- | --- |\n'
            '| Starter | 10 min |\n'
        )
        html = render_markdown_to_html(md)
        self.assertIn('<h2 id="main-title">Main Title</h2>', html)
        self.assertIn('<h2 id="section-one">Section One</h2>', html)
        self.assertIn('href="https://learn.genesisengine.org/"', html)
        self.assertNotIn('javascript:', html)
        self.assertNotIn('<script>', html)
        self.assertNotIn('<img src=x', html)
        self.assertIn('<ol><li>First step</li><li>Second step</li></ol>', html)
        self.assertIn('<table><thead><tr><th scope="col">Phase</th>', html)

    @override_settings(ALLOWED_HOSTS=['*'], SECURE_SSL_REDIRECT=False)
    def test_detail_renders_markdown_html_in_noscript_and_ssr_fallback(self):
        make_post(
            'md-post',
            content='## Hello NaCCA\n\nSee [Guide](https://learn.genesisengine.org/guide).\n\n- Point A\n- Point B',
        )
        # Option A (learn.html present)
        resp = self.client.get('/blog/md-post/', **LEARN)
        self.assertEqual(resp.status_code, 200)
        body = resp.content.decode()
        self.assertIn('<div id="root"></div>', body)
        self.assertIn('<h2 id="hello-nacca">Hello NaCCA</h2>', body)
        self.assertIn('href="https://learn.genesisengine.org/guide"', body)
        self.assertIn('<ul><li>Point A</li><li>Point B</li></ul>', body)
        self.assertNotIn('## Hello NaCCA', body)

        # Graceful SSR fallback when learn.html is absent
        with patch('blog.views.Path.is_file', return_value=False):
            ssr_resp = self.client.get('/blog/md-post/', **LEARN)
        self.assertEqual(ssr_resp.status_code, 200)
        ssr_body = ssr_resp.content.decode()
        self.assertIn('<h2 id="hello-nacca">Hello NaCCA</h2>', ssr_body)
        self.assertNotIn('## Hello NaCCA', ssr_body)

    @override_settings(ALLOWED_HOSTS=['*'], SECURE_SSL_REDIRECT=False)
    def test_unknown_tag_filter_is_noindex_with_clear_link(self):
        resp = self.client.get('/blog/?tag=nonexistent-xyz', **LEARN)
        self.assertEqual(resp.status_code, 200)
        body = resp.content.decode()
        self.assertIn('noindex,follow', body)
        self.assertIn('/blog/', body)
        self.assertIn('Clear tag filter', body)

    @override_settings(ALLOWED_HOSTS=['*'], SECURE_SSL_REDIRECT=False)
    def test_root_og_images_serve_png(self):
        for asset_path in ('/og-image.png', '/og-image-learn.png'):
            resp = self.client.get(asset_path, HTTP_HOST='genesisengine.org')
            self.assertEqual(resp.status_code, 200)
            self.assertEqual(resp['Content-Type'], 'image/png')
            resp.close()


@override_settings(ALLOWED_HOSTS=['*'], SECURE_SSL_REDIRECT=False)
class BlogAuthoringAndPermissionsTests(BlogTestCase):
    def setUp(self):
        super().setUp()
        User = get_user_model()
        self.school = School.objects.create(name='Demo School', subdomain='demo-blog-test')
        self.superuser = User.objects.create_superuser(
            username='blog_super',
            email='blog_super@example.com',
            password='Password123!',
            school=None,
        )
        self.tenant_staff = User.objects.create_user(
            username='tenant_admin_blog',
            email='tenant@example.com',
            password='Password123!',
            school=self.school,
            is_staff=True,
            role='ADMIN',
        )
        self.platform_editor = User.objects.create_user(
            username='platform_editor',
            email='editor@example.com',
            password='Password123!',
            school=None,
            is_staff=True,
            role='SALES',
        )
        group, _ = Group.objects.get_or_create(name=BLOG_EDITORS_GROUP)
        self.platform_editor.groups.add(group)

        self.platform_staff_no_perm = User.objects.create_user(
            username='platform_noperm',
            email='noperm@example.com',
            password='Password123!',
            school=None,
            is_staff=True,
            role='SALES',
        )
        # TenantAwareModel.save() auto-attaches School.objects.first() when 'test' is in sys.argv.
        # Force school=None via queryset update so these match real platform-level accounts.
        User.unfiltered_objects.filter(
            pk__in=[self.superuser.pk, self.platform_editor.pk, self.platform_staff_no_perm.pk]
        ).update(school=None)
        self.superuser.refresh_from_db()
        self.platform_editor.refresh_from_db()
        self.platform_staff_no_perm.refresh_from_db()

    def test_platform_blog_editor_boundaries(self):
        from django.contrib import admin as dj_admin

        self.assertTrue(is_platform_blog_editor(self.superuser))
        self.assertTrue(is_platform_blog_editor(self.platform_editor))
        self.assertFalse(is_platform_blog_editor(self.tenant_staff))
        self.assertFalse(is_platform_blog_editor(self.platform_staff_no_perm))

        model_admin = BlogPostAdmin(BlogPost, dj_admin.site)
        rf = RequestFactory()

        for user, expected in (
            (self.superuser, True),
            (self.platform_editor, True),
            (self.tenant_staff, False),
            (self.platform_staff_no_perm, False),
        ):
            req = rf.get('/genesis-admin/blog/blogpost/')
            req.user = user
            self.assertEqual(model_admin.has_module_permission(req), expected)
            self.assertEqual(model_admin.has_view_permission(req), expected)
            self.assertEqual(model_admin.has_add_permission(req), expected)
            self.assertEqual(model_admin.has_change_permission(req), expected)

        # Platform editor without delete perm cannot delete
        req = rf.get('/genesis-admin/blog/blogpost/')
        req.user = self.platform_editor
        self.assertFalse(model_admin.has_delete_permission(req))

        # Superuser can delete
        req_su = rf.get('/genesis-admin/blog/blogpost/')
        req_su.user = self.superuser
        self.assertTrue(model_admin.has_delete_permission(req_su))

    def test_draft_and_scheduled_preview_access_control(self):
        draft = make_post(
            'secret-draft',
            content='## Draft Heading\n\nPreview body text.',
            status=BlogPost.STATUS_DRAFT,
            published_at=None,
        )
        scheduled = make_post(
            'future-post',
            content='## Future Heading\n\nComing soon.',
            published_at=timezone.now() + timedelta(days=5),
        )
        preview_url = f'/blog/preview/{draft.pk}/'
        scheduled_url = f'/blog/preview/{scheduled.pk}/'

        # Anonymous -> 404
        self.assertEqual(self.client.get(preview_url, HTTP_HOST='genesisengine.org').status_code, 404)

        # Tenant staff -> 404
        self.client.force_login(self.tenant_staff)
        self.assertEqual(self.client.get(preview_url, HTTP_HOST='genesisengine.org').status_code, 404)
        self.client.logout()

        # Superuser on MAIN host -> 200 with banner, noindex,nofollow, and rendered Markdown
        self.client.force_login(self.superuser)
        resp = self.client.get(preview_url, HTTP_HOST='genesisengine.org')
        self.assertEqual(resp.status_code, 200)
        body = resp.content.decode()
        self.assertIn('DRAFT PREVIEW', body)
        self.assertIn('noindex,nofollow', body)
        self.assertIn('<h2 id="draft-heading">Draft Heading</h2>', body)
        self.assertIn('Unpublished draft', body)

        sched_resp = self.client.get(scheduled_url, HTTP_HOST='genesisengine.org')
        self.assertEqual(sched_resp.status_code, 200)
        self.assertIn('SCHEDULED PREVIEW', sched_resp.content.decode())

    def test_bulk_publish_and_unpublish_actions(self):
        from django.contrib import admin as dj_admin

        d1 = make_post('bulk-1', status=BlogPost.STATUS_DRAFT, published_at=None)
        d2 = make_post('bulk-2', status=BlogPost.STATUS_DRAFT, published_at=None)

        model_admin = BlogPostAdmin(BlogPost, dj_admin.site)
        rf = RequestFactory()
        req = rf.post('/genesis-admin/blog/blogpost/')
        req.user = self.superuser
        setattr(req, 'session', 'session')
        req._messages = FallbackStorage(req)

        model_admin.publish_selected(req, BlogPost.objects.filter(pk__in=[d1.pk, d2.pk]))
        d1.refresh_from_db()
        d2.refresh_from_db()
        self.assertTrue(d1.status == BlogPost.STATUS_PUBLISHED and d1.is_published and d1.published_at)
        self.assertTrue(d2.status == BlogPost.STATUS_PUBLISHED and d2.is_published and d2.published_at)

        model_admin.unpublish_selected(req, BlogPost.objects.filter(pk__in=[d1.pk]))
        d1.refresh_from_db()
        self.assertEqual(d1.status, BlogPost.STATUS_DRAFT)
        self.assertFalse(d1.is_published)


class BlogFlagshipContentTests(BlogTestCase):
    def test_flagship_content_library_quality_and_assets(self):
        import re
        from django.conf import settings
        from .content_library import FLAGSHIP_POSTS, sync_flagship_posts
        from .markdown_renderer import strip_markdown_plain

        results = sync_flagship_posts(BlogPost, BlogCategory, BlogTag)
        self.assertEqual(len(results), 5)

        for item in FLAGSHIP_POSTS:
            post = BlogPost.objects.get(slug=item['slug'])
            plain_words = len(strip_markdown_plain(post.content).split())
            self.assertGreaterEqual(plain_words, 1100, f"{post.slug} too short: {plain_words} words")
            self.assertGreaterEqual(post.reading_time, 6, f"{post.slug} reading_time too low")
            self.assertGreaterEqual(
                len(re.findall(r'^##\s+', post.content, flags=re.MULTILINE)),
                4,
                f"{post.slug} needs at least 4 H2 sections",
            )
            self.assertIn('| --- |', post.content, f"{post.slug} missing GFM table")
            self.assertNotIn(
                'https://learn.genesisengine.org/',
                post.content,
                f"{post.slug} should use relative internal links",
            )
            self.assertFalse(
                post.content.lstrip().startswith('# '),
                f"{post.slug} should not start with duplicate H1",
            )
            asset_rel = post.featured_image.removeprefix('/static/')
            asset_path = Path(settings.FRONTEND_DIST) / asset_rel
            self.assertTrue(asset_path.is_file(), f"Missing built cover asset: {asset_path}")

        sci = BlogPost.objects.get(slug='nacca-basic-5-science-indicators')
        for code in ('B5.1.1.1.1', 'B5.2.1.1.1', 'B5.3.1.1.1', 'B5.4.2.1.1', 'B5.5.3.1.1'):
            self.assertIn(code, sci.content)
