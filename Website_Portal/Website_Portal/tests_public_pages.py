from django.conf import settings
from django.http import HttpResponse
from django.test import RequestFactory, SimpleTestCase, override_settings

from Website_Portal.urls import (
    _inject_learn_page_metadata,
    _inject_noindex_meta,
    _inject_runtime_config,
    _is_genesis_learn_host,
    _is_staging_learn_host,
    _learn_page_metadata,
    robots_txt,
    sitemap_xml,
)
from portal.middleware import NoIndexStagingMiddleware, TenantMiddleware, is_staging_noindex_host


class LearnHomepageMetadataTests(SimpleTestCase):
    def test_disabled_homepage_is_noindex_and_canonicalizes_to_workspace(self):
        metadata = _learn_page_metadata("/homepage")
        request = RequestFactory().get(
            "/homepage",
            HTTP_HOST="learn.genesisengine.org",
        )
        html = (
            '<html><head><title>Old title</title>'
            '<meta name="description" content="Old description" />'
            '<meta name="robots" content="noindex" />'
            '<link rel="canonical" href="https://learn.genesisengine.org/" />'
            '<meta property="og:type" content="website" />'
            '<meta property="og:site_name" content="Old name" />'
            '<meta property="og:url" content="https://learn.genesisengine.org/" />'
            '<meta property="og:title" content="Old title" />'
            '<meta property="og:description" content="Old description" />'
            '<meta name="twitter:card" content="summary" />'
            '<meta name="twitter:title" content="Old title" />'
            '<meta name="twitter:description" content="Old description" />'
            '</head><body><noscript>Old fallback</noscript></body></html>'
        )

        updated_html = _inject_learn_page_metadata(html, request, metadata)

        self.assertEqual(metadata["robots"], "noindex,nofollow")
        self.assertIn('<meta name="robots" content="noindex,nofollow" />', updated_html)
        self.assertIn(
            '<link rel="canonical" href="https://learn.genesisengine.org/" />',
            updated_html,
        )
        self.assertIn("AI Coach overview is temporarily unavailable.", updated_html)
        self.assertIn('href="/">Open the AI Coach workspace</a>', updated_html)

    def test_workspace_root_metadata_is_unchanged(self):
        metadata = _learn_page_metadata("/")

        self.assertEqual(
            metadata["title"],
            "Ghana NaCCA Lesson Plans & Learner Notes | GenesisOs AI Coach",
        )
        self.assertIn("Create NaCCA-aligned lesson plans", metadata["fallback"])


class StudyStagingSubdomainTests(SimpleTestCase):
    STAGING_HOSTS = (
        "study.genesisengine.org",
        "genesis-operating-system.st.addinysite.com",
        "genesis-operating-system-2.st.addinysite.com",
    )

    def test_staging_hosts_are_configured_in_settings(self):
        self.assertIn("study.genesisengine.org", settings.LEARN_HOSTS)
        for host in self.STAGING_HOSTS:
            self.assertIn(host, settings.ALLOWED_HOSTS)
            self.assertIn(f"https://{host}", settings.CSRF_TRUSTED_ORIGINS)

    def test_study_subdomain_detected_as_staging_learn_host(self):
        study_request = RequestFactory().get("/", HTTP_HOST="study.genesisengine.org")
        addinysite_1 = RequestFactory().get("/", HTTP_HOST="genesis-operating-system.st.addinysite.com")
        addinysite_2 = RequestFactory().get("/", HTTP_HOST="genesis-operating-system-2.st.addinysite.com")
        learn_request = RequestFactory().get("/", HTTP_HOST="learn.genesisengine.org")
        root_request = RequestFactory().get("/", HTTP_HOST="genesisengine.org")

        self.assertTrue(_is_genesis_learn_host(study_request))
        self.assertTrue(_is_staging_learn_host(study_request))
        self.assertFalse(_is_genesis_learn_host(addinysite_1))
        self.assertTrue(_is_staging_learn_host(addinysite_1))
        self.assertFalse(_is_genesis_learn_host(addinysite_2))
        self.assertTrue(_is_staging_learn_host(addinysite_2))
        self.assertTrue(_is_genesis_learn_host(learn_request))
        self.assertFalse(_is_staging_learn_host(learn_request))
        self.assertFalse(_is_genesis_learn_host(root_request))
        self.assertFalse(_is_staging_learn_host(root_request))

    def test_study_subdomain_metadata_uses_study_origin_and_noindex(self):
        metadata = _learn_page_metadata("/")
        request = RequestFactory().get("/", HTTP_HOST="study.genesisengine.org")
        html = (
            '<html><head><title>Old title</title>'
            '<meta name="description" content="Old description" />'
            '<meta name="robots" content="index,follow" />'
            '<link rel="canonical" href="https://learn.genesisengine.org/" />'
            '<meta property="og:type" content="website" />'
            '<meta property="og:site_name" content="Old name" />'
            '<meta property="og:url" content="https://learn.genesisengine.org/" />'
            '<meta property="og:title" content="Old title" />'
            '<meta property="og:description" content="Old description" />'
            '<meta name="twitter:card" content="summary" />'
            '<meta name="twitter:title" content="Old title" />'
            '<meta name="twitter:description" content="Old description" />'
            '<script type="application/ld+json">{"url": "https://learn.genesisengine.org/"}</script>'
            '</head><body><noscript>Old fallback</noscript></body></html>'
        )

        updated_html = _inject_learn_page_metadata(html, request, metadata)

        self.assertIn('<meta name="robots" content="noindex,nofollow" />', updated_html)
        self.assertIn('<link rel="canonical" href="https://study.genesisengine.org/" />', updated_html)
        self.assertIn('<meta property="og:url" content="https://study.genesisengine.org/" />', updated_html)
        self.assertIn('"url": "https://study.genesisengine.org/"', updated_html)

    def test_staging_hosts_robots_txt_and_sitemap_block_indexing(self):
        for host in self.STAGING_HOSTS:
            robots_resp = robots_txt(RequestFactory().get("/robots.txt", HTTP_HOST=host))
            self.assertEqual(robots_resp.status_code, 200)
            self.assertEqual(robots_resp.content.decode(), "User-agent: *\nDisallow: /\n")
            self.assertEqual(robots_resp.headers.get("X-Robots-Tag"), "noindex, nofollow")

            sitemap_resp = sitemap_xml(RequestFactory().get("/sitemap.xml", HTTP_HOST=host))
            self.assertEqual(sitemap_resp.status_code, 404)
            self.assertEqual(sitemap_resp.headers.get("X-Robots-Tag"), "noindex, nofollow")

        learn_resp = robots_txt(RequestFactory().get("/robots.txt", HTTP_HOST="learn.genesisengine.org"))
        self.assertIn("Sitemap: https://learn.genesisengine.org/sitemap.xml", learn_resp.content.decode())
        self.assertNotIn("X-Robots-Tag", learn_resp.headers)

    def test_noindex_middleware_sets_header_for_staging_hosts_only(self):
        middleware = NoIndexStagingMiddleware(lambda req: HttpResponse("ok"))

        for host in self.STAGING_HOSTS:
            resp = middleware(RequestFactory().get("/anything", HTTP_HOST=host))
            self.assertEqual(resp.headers.get("X-Robots-Tag"), "noindex, nofollow")

        for prod_host in ("genesisengine.org", "learn.genesisengine.org"):
            resp = middleware(RequestFactory().get("/anything", HTTP_HOST=prod_host))
            self.assertNotIn("X-Robots-Tag", resp.headers)

        with override_settings(ENVIRONMENT="staging"):
            self.assertTrue(is_staging_noindex_host("custom-preview.example.com"))
            resp = middleware(RequestFactory().get("/anything", HTTP_HOST="custom-preview.example.com"))
            self.assertEqual(resp.headers.get("X-Robots-Tag"), "noindex, nofollow")

    def test_inject_noindex_meta_adds_or_replaces_robots_meta(self):
        without_meta = "<html><head><title>Genesis</title></head><body></body></html>"
        with_index = '<html><head><meta name="robots" content="index,follow" /></head><body></body></html>'

        self.assertIn('<meta name="robots" content="noindex,nofollow" />', _inject_noindex_meta(without_meta))
        self.assertIn('<meta name="robots" content="noindex,nofollow" />', _inject_noindex_meta(with_index))
        self.assertNotIn("index,follow", _inject_noindex_meta(with_index))

    @override_settings(ENVIRONMENT="staging", LEARN_APP_URL="https://study.genesisengine.org/")
    def test_runtime_config_exposes_staging_learn_url_and_hosts(self):
        request = RequestFactory().get("/", HTTP_HOST="study.genesisengine.org")
        injected = _inject_runtime_config("<html><head></head><body></body></html>", request)

        self.assertIn('"study.genesisengine.org"', injected)
        self.assertIn('"environment": "staging"', injected)
        self.assertIn('"learnAppUrl": "https://study.genesisengine.org/"', injected)

    def test_tenant_middleware_skips_staging_hosts(self):
        middleware = TenantMiddleware(lambda req: None)
        for host in (*self.STAGING_HOSTS, "study.localhost:8000"):
            req = RequestFactory().get("/", HTTP_HOST=host)
            self.assertIsNone(middleware._resolve_from_host(req))
