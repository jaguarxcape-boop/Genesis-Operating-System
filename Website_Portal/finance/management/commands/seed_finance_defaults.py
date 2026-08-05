"""
Management command: seed_finance_defaults
==========================================
Seeds the default Ghana Chart of Accounts, PostingRules, FiscalYear,
and AccountingPeriod for one or all schools.

Usage:
    python manage.py seed_finance_defaults --subdomain testschool
    python manage.py seed_finance_defaults --all

Safe to run multiple times (idempotent).
"""
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction


class Command(BaseCommand):
    help = "Seed default Ghana accounting setup (CoA, PostingRules, FiscalYear) for a school."

    def add_arguments(self, parser):
        group = parser.add_mutually_exclusive_group(required=True)
        group.add_argument(
            "--subdomain",
            type=str,
            help="Subdomain of the school to seed (e.g. testschool)",
        )
        group.add_argument(
            "--all",
            action="store_true",
            dest="all_schools",
            help="Seed all schools that are missing the default setup.",
        )

    def handle(self, *args, **options):
        from accounts.models import School
        from finance.default_setup import seed_default_accounting_setup

        if options["all_schools"]:
            schools = School.objects.filter(is_active=True)
            self.stdout.write(f"Seeding {schools.count()} active schools...")
        else:
            subdomain = options["subdomain"]
            schools = School.objects.filter(subdomain=subdomain)
            if not schools.exists():
                raise CommandError(f"No school found with subdomain '{subdomain}'.")

        for school in schools:
            self.stdout.write(f"  → Seeding '{school.subdomain}' ({school.name})...")
            try:
                summary = seed_default_accounting_setup(school, user=None)
                self.stdout.write(self.style.SUCCESS(
                    f"     ✓ Accounts: {summary['accounts_created']} created, "
                    f"{summary['accounts_skipped']} skipped | "
                    f"PostingRules: {summary['posting_rules_created']} created, "
                    f"{summary['posting_rules_skipped']} skipped | "
                    f"FiscalYear created: {summary['fiscal_year_created']} | "
                    f"Period created: {summary['accounting_period_created']}"
                ))
            except Exception as e:
                self.stdout.write(self.style.ERROR(f"     ✗ Failed: {e}"))

        self.stdout.write(self.style.SUCCESS("\nDone."))
