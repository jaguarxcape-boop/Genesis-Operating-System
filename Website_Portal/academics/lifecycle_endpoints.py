from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from portal.api.permissions import IsAdminOrViceOfficialPermission

from .models import AcademicYear, AcademicTerm
from students.models import StudentEnrollment, PromotionDecision

# Deprecated: this endpoint implementation has been moved to
# Website_Portal/portal/api/ensure_next_year_for_third_term_views.py


class EnsureNextAcademicYearForThirdTermView(APIView):
    """GET/POST helper for SPA:

    POST /api/academics/lifecycle/ensure-next-year-for-third-term/

    Creates exactly one future/inactive AcademicYear for the school if
    the next destination year cannot be resolved.

    UX contract:
      - returns promotion_blocked (bool)
      - returns promotion_block_reason (string|null)

    This endpoint is called during THIRD_TERM; it does NOT apply promotions.
    """

    permission_classes = [IsAuthenticated, IsAdminOrViceOfficialPermission]

    def post(self, request):
        school = getattr(request.user, "school", None)
        if not school:
            return Response({"detail": "No school context."}, status=400)

        # Resolve current active THIRD_TERM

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

        # Choose destination year as the immediate successor by starts_at
        # If an inactive successor already exists, ensure only one.
        next_year_candidates = AcademicYear.objects.filter(
            school=school, starts_at__gt=current_year.starts_at
        ).order_by("starts_at")

        created = False
        if next_year_candidates.exists():
            next_year = next_year_candidates.first()
            # If there are multiple future years, we do not merge here; we only ensure
            # at least one exists. UX contract concerns “cannot resolve”, not cleanup.
        else:
            # Create exactly one future/inactive AcademicYear.
            # starts_at = Sept 1 of current year (current_year.year assumed like '2025/2026')
            # We infer base year from current_year.starts_at.
            base = getattr(current_year, "starts_at", None)
            if base is None:
                # Fallback: parse the left part of 'YYYY/YYYY'
                try:
                    left = str(current_year.year).split("/")[0]
                    base_year = int(left)
                except Exception:
                    base_year = timezone.now().year
            else:
                base_year = base.year

            created_starts_at = timezone.datetime(base_year, 9, 1).date()
            created_ended_at = timezone.datetime(base_year + 1, 6, 30).date()

            # Use a label consistent with existing normalize_year_label logic.
            year_label = f"{base_year}/{base_year + 1}"

            next_year = AcademicYear.objects.create(
                school=school,
                year=year_label,
                is_active=False,
                year_status="INACTIVE",
                starts_at=created_starts_at,
                ended_at=created_ended_at,
            )
            created = True

        # Determine whether promotions should be blocked: if there are third-term
        # enrollments but still no next_year resolved.
        has_third_enrollments = StudentEnrollment.objects.filter(
            academic_year=current_year, is_current=True, status="ACTIVE"
        ).exists()

        promotion_blocked = bool(has_third_enrollments and next_year is None)
        promotion_block_reason = "NO_NEXT_ACADEMIC_YEAR" if promotion_blocked else None

        return Response(
            {
                "success": True,
                "created": created,
                "next_academic_year": next_year.year if next_year else None,
                "promotion_blocked": promotion_blocked,
                "promotion_block_reason": promotion_block_reason,
                "detail": "Next academic year ensured.",
            }
        )
