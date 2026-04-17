from dataclasses import dataclass

from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from .models import AcademicTerm, AcademicYear


@dataclass
class AcademicRolloverStatus:
    active_year: AcademicYear | None = None
    active_term: AcademicTerm | None = None
    warning_due: bool = False
    warning_message: str = ''
    warning_key: str = ''
    rolled_over: bool = False
    rollover_message: str = ''
    rollover_key: str = ''


def term_has_ended(term, *, today=None):
    if term is None:
        return False

    today = today or timezone.localdate()
    return bool(term.ended_at) or bool(term.ends_on and term.ends_on < today)


def apply_academic_rollover(*, today=None):
    today = today or timezone.localdate()
    now = timezone.now()

    active_term = (
        AcademicTerm.objects.select_related('year')
        .filter(is_active=True)
        .order_by('-updated_at', '-pk')
        .first()
    )
    active_year = (
        AcademicYear.objects.filter(is_active=True)
        .order_by('-updated_at', '-pk')
        .first()
    )

    if active_term and active_term.year_id:
        active_year = active_term.year

    rollover_term = active_term
    if active_year and rollover_term is None:
        rollover_term = (
            AcademicTerm.objects.filter(
                year=active_year,
                term=AcademicTerm.AcademicTermChoices.THIRD_TERM,
            )
            .order_by('-updated_at', '-pk')
            .first()
        )

    status = AcademicRolloverStatus(
        active_year=active_year,
        active_term=rollover_term,
    )

    if not rollover_term or not active_year:
        return status

    is_third_term = rollover_term.term == AcademicTerm.AcademicTermChoices.THIRD_TERM
    if not is_third_term:
        return status

    if rollover_term.ends_on:
        days_remaining = (rollover_term.ends_on - today).days
        if 0 <= days_remaining <= 7 and not term_has_ended(rollover_term, today=today):
            status.warning_due = True
            status.warning_message = (
                f"{rollover_term.get_term_display()} for {active_year.year} ends on "
                f"{rollover_term.ends_on}. Prepare the next academic year now."
            )
            status.warning_key = f"{active_year.pk}:{rollover_term.pk}:{rollover_term.ends_on.isoformat()}"

    if not term_has_ended(rollover_term, today=today):
        return status

    term_end_date = rollover_term.ended_at or rollover_term.ends_on or today

    with transaction.atomic():
        AcademicTerm.objects.filter(year=active_year).update(
            is_active=False,
            is_locked=True,
            term_status=AcademicTerm.AcademicTermStatus.INACTIVE,
        )
        AcademicTerm.objects.filter(pk=rollover_term.pk, ended_at__isnull=True).update(
            ended_at=term_end_date,
        )
        AcademicYear.objects.filter(pk=active_year.pk).update(
            is_active=False,
            year_status=AcademicYear.AcademicYearStatus.ARCHIVED,
            ended_at=active_year.ended_at or term_end_date,
            archived_at=active_year.archived_at or now,
        )

    cache.delete('portal_setup_complete')

    status.rolled_over = True
    status.rollover_message = (
        f"{rollover_term.get_term_display()} has ended. {active_year.year} was closed, "
        "and a new academic year must be created before the next term."
    )
    status.rollover_key = f"{active_year.pk}:{rollover_term.pk}:{term_end_date.isoformat()}"
    status.active_year = None
    status.active_term = None
    return status
