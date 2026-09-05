"""
Idempotent seeding of the SaaS subscription catalog (plans & features)
from docs/subscription/subscription_details.json.

Runs automatically in Website_Portal/build.sh on every Render deploy so that a
fresh database is populated and an already-seeded one is left untouched.

Uses get_or_create semantics: rows are created only when missing; existing
records are never updated or deleted, and feature->plan M2M links are only ever
ADDED (never cleared).
"""

import json
from decimal import Decimal
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from accounts.models import SubscriptionFeature, SubscriptionPlan


class Command(BaseCommand):
    help = (
        "Seed SubscriptionPlan / SubscriptionFeature from "
        "docs/subscription/subscription_details.json (idempotent)."
    )

    # JSON tier `key` -> SubscriptionPlan.name (plans carry no code/key field).
    PLAN_KEY_TO_NAME = {
        "CORE": "Core",
        "CONVENIENCE": "Convenience",
        "SUPER_INTELLIGENCE": "Super Intelligence",
    }

    def add_arguments(self, parser):
        parser.add_argument(
            "--json",
            default=None,
            help=(
                "Path to the subscription catalog JSON. Defaults to "
                "<repo>/docs/subscription/subscription_details.json"
            ),
        )
        parser.add_argument(
            "--check",
            action="store_true",
            help="Report whether the catalog is fully seeded and exit 0/1.",
        )

    def catalog_path(self, options):
        if options["json"]:
            return Path(options["json"])
        return settings.BASE_DIR.parent / "docs" / "subscription" / "subscription_details.json"

    def load_catalog(self, path):
        if not path.is_file():
            raise CommandError(f"Subscription catalog not found: {path}")
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            raise CommandError(f"Failed to parse subscription catalog {path}: {exc}")

    @transaction.atomic
    def handle(self, *args, **options):
        path = self.catalog_path(options)
        catalog = self.load_catalog(path)

        if catalog.get("meta", {}).get("schema_version") != "1.0":
            self.stdout.write(self.style.WARNING(
                "Unknown catalog schema_version; continuing with best-effort parse."
            ))

        features = catalog.get("features", [])
        plans = catalog.get("plans", [])

        # --- 1. Features (matched by unique `code`) ---
        features_created = 0
        features_existing = 0
        feature_objects = {}
        for feat in features:
            code = feat.get("code")
            if not code:
                self.stdout.write(self.style.WARNING(
                    "Skipping feature entry with no code."
                ))
                continue
            obj, created = SubscriptionFeature.objects.get_or_create(
                code=code,
                defaults={
                    "name": feat.get("name") or code,
                    "description": feat.get("description") or "",
                },
            )
            feature_objects[code] = obj
            if created:
                features_created += 1
            else:
                features_existing += 1

        # --- 2. Plans (matched by unique `name`) ---
        plans_created = 0
        plans_existing = 0
        plan_objects = {}
        for plan in plans:
            name = plan.get("name")
            if not name:
                self.stdout.write(self.style.WARNING(
                    "Skipping plan entry with no name."
                ))
                continue
            try:
                price = Decimal(str(plan.get("base_price_per_student", 8.00)))
            except Exception:
                price = Decimal("8.00")
            obj, created = SubscriptionPlan.objects.get_or_create(
                name=name,
                defaults={"base_price_per_student": price},
            )
            plan_objects[name] = obj
            if created:
                plans_created += 1
            else:
                plans_existing += 1
        # --- 3. Feature->plan links (ADD-only, from tier_hints) ---
        links_added = 0
        links_existing = 0
        for feat in features:
            code = feat.get("code")
            feature = feature_objects.get(code)
            if not feature:
                continue
            for key in feat.get("tier_hints") or []:
                plan_name = self.PLAN_KEY_TO_NAME.get(key)
                if plan_name is None:
                    self.stdout.write(self.style.WARNING(
                        f"Unknown tier hint '{key}' for feature '{code}'; skipping."
                    ))
                    continue
                plan = plan_objects.get(plan_name)
                if plan is None:
                    self.stdout.write(self.style.WARNING(
                        f"Plan '{plan_name}' referenced by feature '{code}' not "
                        "in catalog; skipping link."
                    ))
                    continue
                if plan.features.filter(pk=feature.pk).exists():
                    links_existing += 1
                else:
                    plan.features.add(feature)
                    links_added += 1

        # --- Report ---
        self.stdout.write(self.style.SUCCESS(
            "Subscription catalog seeded. "
            f"Features: {features_created} created, {features_existing} existing. "
            f"Plans: {plans_created} created, {plans_existing} existing. "
            f"Links: {links_added} added, {links_existing} existing."
        ))

        # --- --check ---
        if options["check"]:
            missing = []
            for feat in features:
                if feat.get("code") not in feature_objects:
                    missing.append(f"feature:{feat.get('code')}")
            for plan in plans:
                if plan.get("name") not in plan_objects:
                    missing.append(f"plan:{plan.get('name')}")
            if not missing:
                self.stdout.write("OK: subscription catalog is fully seeded.")
                return
            raise CommandError(
                "Subscription catalog is NOT fully seeded. Missing: "
                + ", ".join(missing)
            )