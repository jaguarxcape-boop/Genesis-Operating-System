"""
Management command: close_academic_year
=======================================
Detects academic years that have passed their scheduled end date (ended_at < today),
archives them, locks all associated terms, and optionally emails administrators
a 7-day warning before a year ends.

Usage:
    python manage.py close_academic_year
    python manage.py close_academic_year --dry-run
    python manage.py close_academic_year --warn-only
"""
from django.core.management.base import BaseCommand
from django.utils import timezone
from django.db import transaction
from portal.models import AcademicYear, AcademicTerm


class Command(BaseCommand):
    help = 'Archive ended academic years, lock their terms, and warn about approaching year-ends.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Show what would be done without making any changes.',
        )
        parser.add_argument(
            '--warn-only',
            action='store_true',
            help='Only emit 7-day warnings. Skip archiving.',
        )

    def term_has_marked_attendance(self, term) -> bool:
        """
        Attendance-based guard:
        Treat attendance as "marked" if at least one StudentAttendanceRecord exists
        for this term with a status that implies a real mark has been recorded.
        """
        # Import locally to avoid circulars if portal/academics imports are heavy
        from portal.models import StudentAttendanceRecord

        present_or_late = [
            StudentAttendanceRecord.AttendanceStatus.PRESENT,
            StudentAttendanceRecord.AttendanceStatus.LATE,
        ]

        marked_attendance_qs = (
            StudentAttendanceRecord.objects.filter(
                session__term=term,
                attendance_status__in=present_or_late,
            )
            .values('id')
        )

        return marked_attendance_qs.exists()

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        warn_only = options['warn_only']
        today = timezone.now().date()
        now = timezone.now()

        if dry_run:
            self.stdout.write(self.style.WARNING('--- DRY RUN: No changes will be made ---\n'))

        # ── 1. 7-day approach warnings ────────────────────────────────────────
        self._emit_warnings(today, dry_run)

        if warn_only:
            self.stdout.write(self.style.SUCCESS('Warn-only mode. Exiting.'))
            return

        # ── 2. Archive years whose ended_at has passed ────────────────────────
        ended_years = AcademicYear.objects.filter(
            ended_at__lt=today,
        ).exclude(year_status=AcademicYear.AcademicYearStatus.ARCHIVED)

        if not ended_years.exists():
            self.stdout.write(self.style.SUCCESS('✓ No academic years need archiving today.'))
        else:
            self.stdout.write(
                self.style.HTTP_INFO(f'Found {ended_years.count()} year(s) to archive...\n')
            )

        archived_count = 0
        terms_locked_count = 0

        for year in ended_years:
            self.stdout.write(f'  → Processing: {year.year} (ended {year.ended_at})')

            terms = AcademicTerm.objects.filter(year=year)
            active_term_names = list(
                terms.filter(is_active=True).values_list('term', flat=True)
            )
            unlocked_term_names = list(
                terms.filter(is_locked=False).values_list('term', flat=True)
            )

            if dry_run:
                self.stdout.write(
                    f'     [DRY RUN] Would archive year "{year.year}"'
                )
                if active_term_names:
                    self.stdout.write(
                        f'     [DRY RUN] Would deactivate terms: {", ".join(active_term_names)}'
                    )
                if unlocked_term_names:
                    self.stdout.write(
                        f'     [DRY RUN] Would lock terms: {", ".join(unlocked_term_names)}'
                    )
                continue

            with transaction.atomic():
                # Archive year
                year.is_active = False
                year.year_status = AcademicYear.AcademicYearStatus.ARCHIVED
                if not year.archived_at:
                    year.archived_at = now
                # Bypass full_clean to avoid circular validation during archiving
                AcademicYear.objects.filter(pk=year.pk).update(
                    is_active=False,
                    year_status=AcademicYear.AcademicYearStatus.ARCHIVED,
                    archived_at=now,
                )

                # Lock terms WITH attendance guard:
                # - If no attendance was marked for the term, skip locking and warn.
                locked = 0
                terms_qs = AcademicTerm.objects.filter(year=year)

                for term in terms_qs:
                    if self.term_has_marked_attendance(term):
                        term.is_active = False
                        term.is_locked = True
                        term.save(update_fields=['is_active', 'is_locked'])
                        locked += 1
                    else:
                        self.stdout.write(
                            self.style.WARNING(
                                f'     ⚠ Skipped locking {term.get_term_display()} '
                                f'({term.pk}) because no attendance was marked for this term. '
                                f'Marked attendance required before sealing/locking.'
                            )
                        )

            archived_count += 1
            terms_locked_count += locked
            self.stdout.write(
                self.style.SUCCESS(
                    f'     ✓ Archived "{year.year}". Locked {locked} term(s).'
                )
            )

        if not dry_run and archived_count:
            self.stdout.write(
                self.style.SUCCESS(
                    f'\nDone. Archived {archived_count} year(s), locked {terms_locked_count} term(s).'
                )
            )

    def _emit_warnings(self, today, dry_run):
        """
        Emit warnings for years ending within the next 7 days.
        Optionally send email to admin users if Django's email backend is configured.
        """
        from datetime import timedelta
        warning_window_end = today + timedelta(days=7)

        approaching = AcademicYear.objects.filter(
            is_active=True,
            ended_at__gte=today,
            ended_at__lte=warning_window_end,
        )

        if not approaching.exists():
            return

        for year in approaching:
            days_left = (year.ended_at - today).days
            label = f'{days_left} day(s)' if days_left > 0 else 'TODAY'
            self.stdout.write(
                self.style.WARNING(
                    f'⚠  WARNING: Academic year "{year.year}" ends in {label} ({year.ended_at}).'
                )
            )

        # Attempt email notification
        if not dry_run:
            self._send_warning_emails(approaching)

    def _send_warning_emails(self, approaching_years):
        """
        Send warning emails to admin users if email is configured.
        Silently skips if email backend is not set up.
        """
        try:
            from django.core.mail import send_mail
            from django.conf import settings
            from portal.models import User

            admin_emails = list(
                User.objects.filter(
                    role=User.Role.ADMIN,
                    is_active=True,
                    email__isnull=False,
                ).exclude(email='').values_list('email', flat=True)
            )

            if not admin_emails:
                return

            for year in approaching_years:
                days_left = (year.ended_at - timezone.now().date()).days
                subject = f'[Genesis OS] Academic Year "{year.year}" ends in {days_left} day(s)'
                body = (
                    f'This is an automated reminder.\n\n'
                    f'The academic year "{year.year}" is scheduled to end on {year.ended_at} '
                    f'({days_left} day(s) from today).\n\n'
                    f'Once this date passes, the system will automatically:\n'
                    f'  • Archive the academic year\n'
                    f'  • Lock all associated terms\n'
                    f'  • Prevent further grade edits for that year\n\n'
                    f'Please ensure all grades, remarks, and attendance records are finalised '
                    f'before the end date.\n\n'
                    f'— Institutional Management Platform (automated)'
                )
                send_mail(
                    subject=subject,
                    message=body,
                    from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@example.com'),
                    recipient_list=admin_emails,
                    fail_silently=True,
                )

        except Exception:
            # Email is optional — never crash the management command over it
            self.stdout.write(
                self.style.WARNING('  (Email notification skipped — email backend not configured.)')
            )
