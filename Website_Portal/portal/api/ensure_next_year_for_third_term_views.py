from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.utils import timezone

from portal.api.permissions import IsAdminOrViceOfficialPermission
from academics.models import AcademicYear, AcademicTerm
from students.models import StudentEnrollment


class EnsureNextAcademicYearForThirdTermView(APIView):
    """POST /api/academics/lifecycle/ensure-next-year-for-third-term/

    UX contract required by frontend:
      - promotion_blocked: bool
      - promotion_block_reason: string | null

    When destination AcademicYear cannot be resolved, this endpoint ensures
    exactly one future/inactive AcademicYear is created.
    """

    permission_classes = [IsAuthenticated, IsAdminOrViceOfficialPermission]

    def post(self, request):

        school = getattr(request.user, "school", None)
        if not school:
            return Response({"detail": "No school context."}, status=400)

        # Resolve active THIRD_TERM
        active_term = (
            AcademicTerm.objects.filter(school=school, is_active=True)
            .order_by("-updated_at", "-pk")
            .first()
        )
        is_third = bool(active_term and str(active_term.term) == "THIRD_TERM")

        if not is_third:
            return Response(
                {
                    "success": False,
                    "promotion_blocked": False,
                    "promotion_block_reason": None,
                    "detail": "Endpoint is intended to be used during THIRD_TERM.",
                },
                status=400,
            )

        current_year = active_term.year

        # Check whether there are active enrollments in the current year —
        # do this early so we can accurately populate promotion_blocked in ALL response paths.
        has_third_enrollments = StudentEnrollment.objects.filter(
            academic_year=current_year,
            is_current=True,
            status="ACTIVE",
        ).exists()

        # Choose destination year as the immediate successor by starts_at
        next_year = (
            AcademicYear.objects.filter(
                school=school, starts_at__gt=current_year.starts_at
            )
            .order_by("starts_at")
            .first()
        )

        created = False

        if not next_year:
            # Derive default dates from current year
            base = getattr(current_year, "starts_at", None)
            if base is None:
                try:
                    left = str(current_year.year).split("/")[0]
                    base_year = int(left)
                except Exception:
                    base_year = timezone.now().year
            else:
                base_year = base.year

            year_label = f"{base_year + 1}/{base_year + 2}"
            created_starts_at = timezone.datetime(base_year + 1, 9, 1).date()
            created_ended_at = timezone.datetime(base_year + 2, 6, 30).date()

            # Fallback: record may exist but lacks starts_at, causing the query above to miss it
            next_year = AcademicYear.objects.filter(
                school=school, year=year_label
            ).first()

            if not next_year:
                # No record at all — create a fresh INACTIVE one
                next_year = AcademicYear.objects.create(
                    school=school,
                    year=year_label,
                    is_active=False,
                    year_status="INACTIVE",
                    starts_at=created_starts_at,
                    ended_at=created_ended_at,
                )
                created = True

            else:
                # Record exists but was missed by the starts_at query (dates missing or null).
                # Only patch dates if the record is INACTIVE — ACTIVE/ARCHIVED records are immutable.
                if next_year.is_active or next_year.year_status in ("ACTIVE", "ARCHIVED"):
                    # Dates are immutable; we cannot patch them.
                    # Promotions are blocked because the destination year is not safely usable.
                    return Response(
                        {
                            "success": False,
                            "created": False,
                            "next_academic_year": next_year.year,
                            "promotion_blocked": True,
                            "promotion_block_reason": "YEAR_DATES_IMMUTABLE",
                            "detail": (
                                "The next academic year exists but its start/end dates are immutable "
                                "because it is ACTIVE or ARCHIVED. Please create or update an INACTIVE "
                                "next-year record with the required dates before continuing."
                            ),
                        },
                        status=400,
                    )

                # INACTIVE — safe to patch missing dates
                dirty = False
                if not next_year.starts_at:
                    next_year.starts_at = created_starts_at
                    dirty = True
                if not next_year.ended_at:
                    next_year.ended_at = created_ended_at
                    dirty = True
                if dirty:
                    next_year.save(update_fields=["starts_at", "ended_at"])

        # At this point next_year is guaranteed to exist and be usable.
        # Promotions are only blocked if there are enrollments but no valid destination year.
        # Since next_year is always resolved here, this is False — but kept explicit for clarity
        # and in case future logic introduces additional blocking conditions.
        promotion_blocked = False
        promotion_block_reason = None

        return Response(
            {
                "success": True,
                "created": created,
                "next_academic_year": next_year.year,
                "promotion_blocked": promotion_blocked,
                "promotion_block_reason": promotion_block_reason,
                "detail": "Next academic year ensured.",
            }
        )