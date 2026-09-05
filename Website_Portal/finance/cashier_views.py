from finance.utils import get_school_from_request
import logging
from decimal import InvalidOperation, Decimal
from rest_framework import viewsets, views, status, serializers
from rest_framework.response import Response
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated

from finance.cashier_models import CashierSession
from finance.cashier_engine import CashierService
from finance.permissions import FinancePermissions
from accounts.models import School
from portal.api.permissions import HasRequiredPermission

logger = logging.getLogger('genesis_os_audit')

def get_school_from_request(request):
    school = getattr(request, "school", None) or getattr(getattr(request, "user", None), "school", None)
    if not school:
        school_id = getattr(request, "school_id", None) or getattr(getattr(request, "user", None), "school_id", None)
        if school_id:
            school = School.objects.filter(id=school_id).first()
    return school


def _has_cashier_perm(user, permission):
    """
    A user holding MANAGE_COLLECTIONS (the aggregate supervisor permission)
    implicitly grants every granular cashier permission.
    """
    if user.has_perm(f"finance.{FinancePermissions.MANAGE_COLLECTIONS}"):
        return True
    return user.has_perm(f"finance.{permission}")


class CashierSessionSerializer(serializers.ModelSerializer):
    cashier_name = serializers.CharField(source="cashier.get_full_name", read_only=True)
    closed_by_name = serializers.CharField(source="closed_by.get_full_name", read_only=True, default=None)
    reviewed_by_name = serializers.CharField(source="reviewed_by.get_full_name", read_only=True, default=None)

    class Meta:
        model = CashierSession
        fields = [
            "id", "session_number", "cashier", "cashier_name", "status",
            "opening_float", "expected_cash", "actual_cash", "cash_variance",
            "actual_momo", "momo_variance", "actual_bank", "bank_variance",
            "total_mobile_money", "total_bank", "opened_at", "closed_at",
            "closed_by", "closed_by_name", "reviewed_by", "reviewed_by_name",
            "notes", "review_notes", "reconciled_modes",
        ]
        read_only_fields = fields  # All fields are read-only; writes go through service actions.


class CashierSessionViewSet(viewsets.ReadOnlyModelViewSet):
    """
    ViewSet for viewing Cashier Sessions.

    All state-changing operations (open, close, review) are exposed ONLY
    through explicit @action endpoints backed by CashierService, which
    enforce business rules, ownership, and the FinancialAuditLog. Generic
    write verbs (POST/PUT/PATCH/DELETE) are deliberately disabled so clients
    cannot tamper with session state or bypass the reconciliation audit trail.
    """
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        'list': 'finance.manage_collections',
        'retrieve': 'finance.manage_collections',
        'active_session': 'finance.manage_collections',
        'open_session': 'finance.manage_collections',
        'close_session': 'finance.manage_collections',
        'review_session': 'finance.manage_collections',
    }
    serializer_class = CashierSessionSerializer
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        school = get_school_from_request(self.request)
        return CashierSession.objects.filter(school=school).select_related(
            'cashier', 'closed_by', 'reviewed_by'
        ).order_by('-opened_at')

    def check_permissions(self, request):
        super().check_permissions(request)

    def list(self, request, *args, **kwargs):
        qs = self.get_queryset()
        status_filter = request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)

        # Simple pagination by page/limit query params (default cap 50).
        try:
            page = max(int(request.query_params.get("page", 1)), 1)
            limit = min(int(request.query_params.get("limit", 50)), 200)
        except ValueError:
            page, limit = 1, 50

        start = (page - 1) * limit
        end = start + limit
        page_qs = qs[start:end]

        serializer = self.get_serializer(page_qs, many=True)
        data = serializer.data
        return Response({"results": data, "page": page, "limit": limit, "total": qs.count()})


    @action(detail=False, methods=["get"], url_path="active")
    def active_session(self, request):
        """
        Get the current user's active cashier session.
        """
        if not _has_cashier_perm(request.user, FinancePermissions.OPEN_CASH_SESSION):
            return Response({"error": "Permission denied."}, status=status.HTTP_403_FORBIDDEN)

        school = get_school_from_request(request)
        session = CashierService.get_active_session(school, request.user)
        if not session:
            return Response({"error": "No active session found."}, status=status.HTTP_404_NOT_FOUND)

        return Response({
            "id": str(session.id),
            "session_number": session.session_number,
            "status": session.status,
            "opening_float": session.opening_float,
            "opened_at": session.opened_at,
        })

    @action(detail=False, methods=["post"], url_path="open")
    def open_session(self, request):
        """
        Open a new cashier session.
        Payload: {"opening_float": 50.00}
        """
        if not _has_cashier_perm(request.user, FinancePermissions.OPEN_CASH_SESSION):
            return Response({"error": "Permission denied."}, status=status.HTTP_403_FORBIDDEN)

        opening_float = request.data.get("opening_float", 0)
        try:
            opening_float = Decimal(str(opening_float))
        except (InvalidOperation, TypeError, ValueError):
            return Response({"error": "Opening float must be a valid number."}, status=status.HTTP_400_BAD_REQUEST)

        school = get_school_from_request(request)
        session, error = CashierService.open_session(school, request.user, opening_float)

        if error:
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            "id": str(session.id),
            "session_number": session.session_number,
            "status": session.status,
            "opening_float": session.opening_float
        }, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="close")
    def close_session(self, request, pk=None):
        """
        Close a cashier session.
        Payload: {"actual_cash": 1200.50, "notes": "End of day"}

        A session's own cashier (or a supervisor with close_cash_session)
        may close it.
        """
        school = get_school_from_request(request)
        try:
            session = CashierSession.objects.get(id=pk, school=school)
        except CashierSession.DoesNotExist:
            return Response({"error": "Session not found."}, status=status.HTTP_404_NOT_FOUND)

        is_owner = session.cashier_id == request.user.id
        if not (is_owner or _has_cashier_perm(request.user, FinancePermissions.CLOSE_CASH_SESSION)):
            return Response({"error": "Permission denied."}, status=status.HTTP_403_FORBIDDEN)

        actual_cash = request.data.get("actual_cash")
        actual_momo = request.data.get("actual_momo", None)
        actual_bank = request.data.get("actual_bank", None)
        notes = request.data.get("notes", "")

        if actual_cash is None:
            return Response({"error": "Actual cash is required."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            actual_cash = Decimal(str(actual_cash))
        except (InvalidOperation, TypeError, ValueError):
            return Response({"error": "Actual cash must be a valid number."}, status=status.HTTP_400_BAD_REQUEST)

        if actual_momo == "":
            actual_momo = None
        if actual_bank == "":
            actual_bank = None

        try:
            actual_momo = Decimal(str(actual_momo)) if actual_momo is not None else None
        except (InvalidOperation, TypeError, ValueError):
            return Response({"error": "Actual MoMo must be a valid number."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            actual_bank = Decimal(str(actual_bank)) if actual_bank is not None else None
        except (InvalidOperation, TypeError, ValueError):
            return Response({"error": "Actual bank must be a valid number."}, status=status.HTTP_400_BAD_REQUEST)

        session, error = CashierService.close_session(
            school=school,
            session_id=pk,
            user=request.user,
            actual_cash=actual_cash,
            actual_momo=actual_momo,
            actual_bank=actual_bank,
            notes=notes
        )

        if error:
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            "session_number": session.session_number,
            "status": session.status,
            "expected_cash": session.expected_cash,
            "actual_cash": session.actual_cash,
            "cash_variance": session.cash_variance,
            "total_mobile_money": session.total_mobile_money,
            "actual_momo": session.actual_momo,
            "momo_variance": session.momo_variance,
            "total_bank": session.total_bank,
            "actual_bank": session.actual_bank,
            "bank_variance": session.bank_variance,
            "reconciled_modes": session.reconciled_modes,
            "tolerances": {
                "cash": "0.00",
                "momo": str(session.reconciled_modes.get("momo", {}).get("tolerance", "0.00")) if session.reconciled_modes else "0.00",
                "bank": str(session.reconciled_modes.get("bank", {}).get("tolerance", "0.00")) if session.reconciled_modes else "0.00",
            },
        })


    @action(detail=True, methods=["post"])
    def review_session(self, request, pk=None):
        """
        Review a discrepancy session.
        Payload: {"resolution_notes": "Cash found under drawer"}
        """
        if not _has_cashier_perm(request.user, FinancePermissions.REVIEW_CASH_SESSION):
            return Response({"error": "Permission denied."}, status=status.HTTP_403_FORBIDDEN)

        resolution_notes = request.data.get("resolution_notes")
        if not resolution_notes:
            return Response({"error": "Resolution notes are required."}, status=status.HTTP_400_BAD_REQUEST)

        session, error = CashierService.review_session(
            school=get_school_from_request(request),
            session_id=pk,
            reviewer=request.user,
            resolution_notes=resolution_notes
        )

        if error:
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)

        return Response({"status": session.status, "review_notes": session.review_notes})


class CashierSessionSummaryAPIView(views.APIView):
    """
    Get real-time summary for a cashier session.
    """
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {'GET': 'finance.manage_collections'}

    def get(self, request, session_id):
        school = get_school_from_request(request)

        try:
            session = CashierSession.objects.get(id=session_id, school=school)
        except CashierSession.DoesNotExist:
            return Response({"error": "Session not found."}, status=status.HTTP_404_NOT_FOUND)

        # Session owners can always view their own summary; others need view permission
        is_owner = session.cashier_id == request.user.id
        if not is_owner and not _has_cashier_perm(request.user, FinancePermissions.VIEW_CASHIER_SESSIONS):
            return Response({"error": "Permission denied."}, status=status.HTTP_403_FORBIDDEN)

        summary, error = CashierService.get_session_summary(school, session_id)
        if error:
            return Response({"error": error}, status=status.HTTP_404_NOT_FOUND)

        return Response(summary)

