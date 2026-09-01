"""
Communications module — API views.

Announcement CRUD + send/retry/preview actions and SMS credit top-up
(Paystack charged to GenesisOS's own account, crediting the school).
"""
import logging

from rest_framework import permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.decorators import action
from rest_framework.views import APIView
from rest_framework.throttling import UserRateThrottle

from django.db.models import Q

from finance.utils import get_school_from_request
from students.models import StudentProfile

from .models import Announcement, AnnouncementDispatch, SmsCredit
from .serializers import (
    AnnouncementDispatchSerializer,
    AnnouncementSerializer,
    SmsCreditSerializer,
)
from .services import NotificationService, SmsCreditService

logger = logging.getLogger("genesis_os_audit")


class SendAnnouncementThrottle(UserRateThrottle):
    """Prevents accidental duplicated blasts (max 10 sends/minute/user)."""
    scope = "communications_send"


class CanManageCommunications(permissions.BasePermission):
    """
    - Any authenticated user can read announcements.
    - Only ADMIN / superuser / users holding a communications permission
      can create, send, retry, or manage SMS credit.
    """

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if request.method in permissions.SAFE_METHODS:
            return True
        if user.is_superuser or getattr(user, "role", "") == "ADMIN":
            return True
        if getattr(user, "role", "") == "STAFF":
            return True
        return (
            user.has_perm("communications.send_announcement")
            or user.has_perm("communications.manage_announcements")
            or user.has_perm("communications.manage_sms_credit")
        )


class AnnouncementViewSet(viewsets.ModelViewSet):
    """Create/view announcements; send + retry via explicit actions."""

    serializer_class = AnnouncementSerializer
    permission_classes = [permissions.IsAuthenticated, CanManageCommunications]
    throttle_classes = [SendAnnouncementThrottle]
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        school = get_school_from_request(self.request)
        if not school:
            return Announcement.objects.none()
        qs = Announcement.objects.filter(school=school)
        status_filter = self.request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter.upper())
        return qs.prefetch_related(
            "audience_forms", "audience_departments", "audience_students"
        )

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    def perform_update(self, serializer):
        serializer.save(
            last_modified_by=self.request.user,
            modification_reason=self.request.data.get(
                "modification_reason", "Updated announcement"
            ),
        )

    # ------------------------------------------------------------------
    # Custom actions
    # ------------------------------------------------------------------

    @action(detail=True, methods=["get"], url_path="preview")
    def preview(self, request, pk=None):
        """Non-mutating audience + cost preview for the composer UI."""
        announcement = self.get_object()
        try:
            return Response(NotificationService.preview(announcement))
        except Exception as exc:  # noqa: BLE001
            logger.exception("[Announcement %s] preview failed", announcement.id)
            return Response(
                {"error": f"Could not preview audience: {exc}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

    @action(detail=True, methods=["post"], url_path="send")
    def send(self, request, pk=None):
        """Prepares the announcement for dispatching (creates PENDING records)."""
        announcement = self.get_object()
        announcement, error = NotificationService.prepare_announcement(
            announcement, request.user
        )
        payload = {
            "message": error or "Announcement prepared. Ready for batch processing.",
            "announcement": self.get_serializer(announcement).data,
        }
        if error:
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)
        return Response(payload)

    @action(detail=True, methods=["post"], url_path="process-batch")
    def process_batch(self, request, pk=None):
        """Processes up to a batch limit of PENDING dispatches."""
        announcement = self.get_object()
        # Default to 50, but let frontend throttle if needed
        limit = int(request.data.get("limit", 50))
        remaining, error = NotificationService.process_dispatch_batch(announcement, limit=limit)
        payload = {
            "remaining": remaining,
            "announcement": self.get_serializer(announcement).data,
        }
        if error:
            payload["error"] = error
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)
        return Response(payload)

    @action(detail=True, methods=["post"], url_path="retry-failed")
    def retry_failed(self, request, pk=None):
        """Re-send failed dispatches by setting them back to PENDING."""
        fixes = request.data.get("fixes", []) or request.data.get("dispatches", [])
        announcement = self.get_object()
        announcement, error = NotificationService.prepare_retry_failed(
            announcement, fixes, request.user
        )
        payload = {
            "message": error or "Corrections saved. Ready for batch processing.",
            "announcement": self.get_serializer(announcement).data,
        }
        if error:
            return Response(payload, status=status.HTTP_400_BAD_REQUEST)
        return Response(payload)

    @action(detail=True, methods=["get"], url_path="dispatches")
    def dispatches(self, request, pk=None):
        """Per-recipient delivery report (progress polling + delivery detail)."""
        announcement = self.get_object()
        qs = AnnouncementDispatch.objects.filter(announcement=announcement)
        status_filter = request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter.upper())
        limit = request.query_params.get("limit")
        if limit and limit.isdigit():
            qs = qs[: int(limit)]
        return Response(AnnouncementDispatchSerializer(qs, many=True).data)


# ---------------------------------------------------------------------------
# SMS Credit — pre-paid balance + GenesisOS Paystack top-up
# ---------------------------------------------------------------------------

# ---------------------------------------------------------------------------
# Student lookup — powering the "Specific Students" audience picker
# ---------------------------------------------------------------------------

class StudentSearchAPIView(APIView):
    """School-scoped student search for composing a targeted announcement."""

    permission_classes = [permissions.IsAuthenticated, CanManageCommunications]

    def get(self, request):
        school = get_school_from_request(request)
        if not school:
            return Response(
                {"error": "School context missing."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        q = (request.query_params.get("q") or "").strip()
        qs = StudentProfile.objects.filter(is_active=True, school=school)
        if q:
            qs = qs.filter(
                Q(user__first_name__icontains=q)
                | Q(user__last_name__icontains=q)
                | Q(user__username__icontains=q)
                | Q(admission_number__icontains=q)
            )
        qs = qs.select_related("user", "form").order_by(
            "user__first_name", "user__last_name"
        )[:25]
        return Response(
            [
                {
                    "id": s.id,
                    "name": s.user.get_full_name() or s.user.username,
                    "admission_number": s.admission_number or "",
                    "form": s.form.name if s.form else "",
                    "guardian_name": s.guardian_name or "",
                    "guardian_phone": s.guardian_phone or "",
                }
                for s in qs
            ]
        )


class SmsCreditAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanManageCommunications]

    def get(self, request):
        school = get_school_from_request(request)
        if not school:
            return Response(
                {"error": "School context missing."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        credit = SmsCredit.get_for_school(school)
        return Response(SmsCreditSerializer(credit).data)


class SmsTopupInitializeAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanManageCommunications]

    def post(self, request):
        school = get_school_from_request(request)
        if not school:
            return Response(
                {"error": "School context missing."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        amount = request.data.get("amount")
        try:
            result = SmsCreditService.initialize_topup(school, request.user, amount)
        except ValueError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(result)


class SmsTopupVerifyAPIView(APIView):
    permission_classes = [permissions.IsAuthenticated, CanManageCommunications]

    def post(self, request):
        school = get_school_from_request(request)
        if not school:
            return Response(
                {"error": "School context missing."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        reference = (request.data.get("reference") or "").strip()
        if not reference:
            return Response(
                {"error": "Reference is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            result = SmsCreditService.verify_topup(school, reference)
        except ValueError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(result)


class HubtelDeliveryWebhookAPIView(APIView):
    """
    Public unauthenticated endpoint for Hubtel Delivery Receipts (DLRs).
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        data = request.data
        message_id = data.get("MessageId")
        status_str = data.get("Status")

        if not message_id:
            return Response({"error": "MessageId missing"}, status=status.HTTP_400_BAD_REQUEST)

        try:
            dispatch = AnnouncementDispatch.objects.get(provider_message_id=message_id)
            
            # Map Hubtel status to GenesisOS status
            status_map = {
                "Delivered": AnnouncementDispatch.Status.DELIVERED,
                "Undelivered": AnnouncementDispatch.Status.FAILED,
                "Rejected": AnnouncementDispatch.Status.BOUNCED,
            }
            
            mapped_status = status_map.get(status_str)
            if mapped_status:
                dispatch.status = mapped_status
                if mapped_status in [AnnouncementDispatch.Status.FAILED, AnnouncementDispatch.Status.BOUNCED]:
                    dispatch.error_message = data.get("Reason", "Carrier reported undelivered.")
                dispatch.save(update_fields=["status", "error_message"])
                
                # Update parent stats
                AnnouncementDispatch.objects.filter(id=dispatch.id).update(status=mapped_status) # ensure it is fresh
                dispatch.announcement.refresh_from_db()
                NotificationService._update_stats(dispatch.announcement)

            return Response({"status": "ok"})
        except AnnouncementDispatch.DoesNotExist:
            return Response({"error": "Dispatch not found"}, status=status.HTTP_404_NOT_FOUND)
        except Exception as e:
            logger.error(f"Webhook processing error: {e}")
            return Response({"error": "Internal Error"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)