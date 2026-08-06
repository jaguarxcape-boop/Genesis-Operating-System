from finance.utils import get_school_from_request
import logging
from rest_framework import viewsets, views, status
from rest_framework.response import Response
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated

from finance.cashier_models import CashierSession
from finance.cashier_engine import CashierService
from finance.permissions import FinancePermissions
from accounts.models import School

logger = logging.getLogger('genesis_os_audit')

def get_school_from_request(request):
    school = getattr(request, "school", None) or getattr(getattr(request, "user", None), "school", None)
    if not school:
        school_id = getattr(request, "school_id", None) or getattr(getattr(request, "user", None), "school_id", None)
        if school_id:
            school = School.objects.filter(id=school_id).first()
    return school

class CashierSessionViewSet(viewsets.ModelViewSet):
    """
    ViewSet for managing Cashier Sessions.
    """
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        school = get_school_from_request(self.request)
        return CashierSession.objects.filter(school=school).select_related('cashier', 'closed_by', 'reviewed_by').order_by('-opened_at')

    def check_permissions(self, request):
        super().check_permissions(request)
        if request.method in ['GET'] and not request.user.has_perm(f"finance.{FinancePermissions.MANAGE_COLLECTIONS}"):
            self.permission_denied(request, message="You do not have permission to view cashier sessions.")

    def list(self, request, *args, **kwargs):
        qs = self.get_queryset()
        status_filter = request.query_params.get('status')
        if status_filter:
            qs = qs.filter(status=status_filter)
        
        # simple manual serialization to avoid defining an explicit Serializer class in this quick implementation
        data = []
        for session in qs[:50]: # pagination limit
            data.append({
                "id": str(session.id),
                "session_number": session.session_number,
                "cashier": session.cashier.get_full_name(),
                "status": session.status,
                "opened_at": session.opened_at,
                "closed_at": session.closed_at,
                "opening_float": session.opening_float,
                "expected_cash": session.expected_cash,
                "actual_cash": session.actual_cash,
                "cash_variance": session.cash_variance,
            })
        return Response({"results": data})

    @action(detail=False, methods=['get'], url_path='active')
    def active_session(self, request):
        """
        Get the current user's active cashier session.
        """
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

    @action(detail=False, methods=['post'], url_path='open')
    def open_session(self, request):
        """
        Open a new cashier session.
        Payload: {"opening_float": 50.00}
        """
        if not request.user.has_perm(f"finance.{FinancePermissions.MANAGE_COLLECTIONS}"):
            return Response({"error": "Permission denied."}, status=status.HTTP_403_FORBIDDEN)
            
        opening_float = request.data.get("opening_float", 0)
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

    @action(detail=True, methods=['post'], url_path='close')
    def close_session(self, request, pk=None):
        """
        Close a cashier session.
        Payload: {"actual_cash": 1200.50, "notes": "End of day"}
        """
        if not request.user.has_perm(f"finance.{FinancePermissions.MANAGE_COLLECTIONS}"):
            return Response({"error": "Permission denied."}, status=status.HTTP_403_FORBIDDEN)
            
        actual_cash = request.data.get("actual_cash")
        notes = request.data.get("notes", "")
        
        if actual_cash is None:
            return Response({"error": "Actual cash is required."}, status=status.HTTP_400_BAD_REQUEST)
            
        session, error = CashierService.close_session(
            school=get_school_from_request(request),
            session_id=pk,
            user=request.user,
            actual_cash=actual_cash,
            notes=notes
        )
        
        if error:
            return Response({"error": error}, status=status.HTTP_400_BAD_REQUEST)
            
        return Response({
            "session_number": session.session_number,
            "status": session.status,
            "expected_cash": session.expected_cash,
            "actual_cash": session.actual_cash,
            "cash_variance": session.cash_variance
        })

    @action(detail=True, methods=['post'])
    def review_session(self, request, pk=None):
        """
        Review a discrepancy session.
        Payload: {"resolution_notes": "Cash found under drawer"}
        """
        if not request.user.has_perm(f"finance.{FinancePermissions.MANAGE_COLLECTIONS}"):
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
    permission_classes = [IsAuthenticated]
    
    def get(self, request, session_id):
        if not request.user.has_perm(f"finance.{FinancePermissions.MANAGE_COLLECTIONS}"):
            return Response({"error": "Permission denied."}, status=status.HTTP_403_FORBIDDEN)
            
        school = get_school_from_request(request)
        
        try:
            session = CashierSession.objects.get(id=session_id, school=school)
            if session.cashier != request.user and not request.user.has_perm(f"finance.{FinancePermissions.MANAGE_COLLECTIONS}"):
                return Response({"error": "You do not have permission to view this session's details."}, status=status.HTTP_403_FORBIDDEN)
        except CashierSession.DoesNotExist:
            return Response({"error": "Session not found."}, status=status.HTTP_404_NOT_FOUND)

        summary, error = CashierService.get_session_summary(school, session_id)
        if error:
            return Response({"error": error}, status=status.HTTP_404_NOT_FOUND)
            
        return Response(summary)
