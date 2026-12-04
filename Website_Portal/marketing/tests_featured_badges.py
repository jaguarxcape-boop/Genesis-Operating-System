from django.contrib import admin
from django.core.exceptions import ValidationError
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from .models import FeaturedBadge


class FeaturedBadgeTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.endpoint = reverse("featured-badge-list")

    def create_badge(self, **overrides):
        values = {
            "provider_name": "Example Directory",
            "image_url": "https://directory.example/badge.png",
            "destination_url": "https://directory.example/product/genesis",
            "alt_text": "GenesisOs AI Coach on Example Directory",
            "site": FeaturedBadge.SiteChoices.AI_COACH,
            "placement": FeaturedBadge.PlacementChoices.HOMEPAGE,
            "is_published": True,
            "sort_order": 10,
        }
        values.update(overrides)
        return FeaturedBadge.objects.create(**values)

    def test_public_api_returns_only_published_badges_for_requested_slot(self):
        later = self.create_badge(provider_name="Later Directory", sort_order=20)
        first = self.create_badge(provider_name="First Directory", sort_order=1)
        self.create_badge(provider_name="Draft Directory", is_published=False)
        self.create_badge(
            provider_name="Platform Directory",
            site=FeaturedBadge.SiteChoices.PLATFORM,
        )
        seeded = FeaturedBadge.objects.get(provider_name="TechBaseDirectory")

        response = self.client.get(
            self.endpoint,
            {"site": FeaturedBadge.SiteChoices.AI_COACH, "placement": "homepage"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [item["id"] for item in response.json()],
            [first.id, seeded.id, later.id],
        )
        self.assertEqual(
            set(response.json()[0]),
            {"id", "provider_name", "image_url", "destination_url", "alt_text"},
        )

    def test_public_api_rejects_unknown_site(self):
        response = self.client.get(
            self.endpoint,
            {"site": "unknown", "placement": "homepage"},
        )

        self.assertEqual(response.status_code, 400)

    def test_badge_urls_must_use_https(self):
        badge = self.create_badge(image_url="http://directory.example/badge.png")

        with self.assertRaises(ValidationError):
            badge.full_clean()

    def test_badge_is_available_in_django_admin(self):
        self.assertIn(FeaturedBadge, admin.site._registry)

    def test_migration_seeds_the_techbasedirectory_badge(self):
        badge = FeaturedBadge.objects.get(provider_name="TechBaseDirectory")

        self.assertTrue(badge.is_published)
        self.assertEqual(badge.site, FeaturedBadge.SiteChoices.AI_COACH)
        self.assertEqual(
            badge.destination_url,
            "https://techbasedirectory.com/product/genesisos-ai-coach?utm_source=featured_embed",
        )
