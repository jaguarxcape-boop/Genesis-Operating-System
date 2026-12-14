from django.test import RequestFactory, SimpleTestCase

from Website_Portal.urls import _inject_learn_page_metadata, _learn_page_metadata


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
