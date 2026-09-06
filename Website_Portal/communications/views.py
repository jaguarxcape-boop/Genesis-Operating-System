"""
Communications module — API views.

Announcement CRUD + send/retry/preview actions and SMS credit top-up
(Paystack charged to GenesisOS's own account, crediting the school).
"""
import logging
from decimal import Decimal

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
from .services import NotificationService, SmsCreditService, normalize_phone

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

    @action(detail=False, methods=["get"], url_path="debtor-count")
    def debtor_count(self, request):
        """Returns live debtor stats (guardians count, students count, total debt) for composer scope checking."""
        school = get_school_from_request(request)
        if not school:
            return Response({"guardians_count": 0, "students_count": 0, "total_debt": "0.00"})

        min_val = request.query_params.get("min_balance", "0.00") or "0.00"
        try:
            min_balance = Decimal(str(min_val))
        except Exception:
            min_balance = Decimal("0.00")

        form_id = request.query_params.get("form_id")

        qs = StudentProfile.objects.filter(is_active=True, school=school)
        qs = qs.filter(financial_profile__outstanding_balance__gt=min_balance)
        if form_id and form_id != 'null' and form_id != 'undefined':
            try:
                qs = qs.filter(form_id=int(form_id))
            except (ValueError, TypeError):
                pass

        qs = qs.select_related("financial_profile")
        students_count = qs.count()

        guardians = set()
        total_debt = Decimal("0.00")
        for s in qs:
            fin_prof = getattr(s, "financial_profile", None)
            if fin_prof:
                total_debt += fin_prof.outstanding_balance
            phone = normalize_phone(s.guardian_phone)
            email = (s.guardian_email or "").strip().lower()
            key = phone or (f"EML:{email}" if email else None)
            if key:
                guardians.add(key)

        return Response({
            "guardians_count": len(guardians),
            "students_count": students_count,
            "total_debt": f"{total_debt:,.2f}",
        })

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

    @action(detail=True, methods=["post"], url_path="sync-status")
    def sync_status(self, request, pk=None):
        """On-demand sync of delivery status from SMS/Email providers."""
        announcement = self.get_object()
        result = NotificationService.sync_delivery_status(announcement)
        return Response({
            "message": "Delivery status synced.",
            "result": result,
            "announcement": self.get_serializer(announcement).data,
        })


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
        sub = getattr(school, "subscription", None)
        if not sub or not sub.can_send_sms:
            return Response(
                {"error": "Your school subscription plan does not support SMS dispatch. Please upgrade to a plan with the 'Communication Hub (SMS)' feature before purchasing credits."},
                status=status.HTTP_403_FORBIDDEN,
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
            return Response({"error": "Internal Error"}, 
            status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class VynfyDeliveryWebhookAPIView(APIView):
    """
    Public endpoint for Vynfy SMS Delivery Receipts (DLRs).
    Validates HMAC-SHA256 signature against X-Webhook-Signature.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        import hmac
        import hashlib
        from django.conf import settings
        from django.utils import timezone

        secret = getattr(settings, 'VYNFY_WEBHOOK_SECRET', '')
        signature = request.headers.get("X-Webhook-Signature", "")

        if secret:
            if not signature:
                return Response({"error": "Missing signature header"}, status=status.HTTP_401_UNAUTHORIZED)
            payload_bytes = request.body
            expected_sig = hmac.new(secret.encode('utf-8'), payload_bytes, hashlib.sha256).hexdigest()
            if not hmac.compare_digest(signature, expected_sig):
                logger.warning("[VYNFY WEBHOOK] Invalid signature attempt.")
                return Response({"error": "Invalid signature"}, status=status.HTTP_401_UNAUTHORIZED)

        data = request.data
        task_id = (
            data.get("task_id") 
            or data.get("id") 
            or (data.get("data") if isinstance(data.get("data"), dict) else {}).get("task_id")
            or (data.get("metadata") if isinstance(data.get("metadata"), dict) else {}).get("dispatch_id")
        )
        status_str = (
            data.get("event") 
            or data.get("status") 
            or (data.get("data") if isinstance(data.get("data"), dict) else {}).get("status")
        )

        if not task_id:
            return Response({"error": "task_id missing"}, status=status.HTTP_400_BAD_REQUEST)

        try:
            dispatch = None
            if AnnouncementDispatch.objects.filter(provider_message_id=str(task_id)).exists():
                dispatch = AnnouncementDispatch.objects.filter(provider_message_id=str(task_id)).first()
            elif str(task_id).isdigit() and AnnouncementDispatch.objects.filter(id=int(task_id)).exists():
                dispatch = AnnouncementDispatch.objects.filter(id=int(task_id)).first()
            else:
                return Response({"error": "Dispatch not found"}, status=status.HTTP_404_NOT_FOUND)

            status_map = {
                "delivered": AnnouncementDispatch.Status.DELIVERED,
                "success": AnnouncementDispatch.Status.DELIVERED,
                "failed": AnnouncementDispatch.Status.FAILED,
                "rejected": AnnouncementDispatch.Status.FAILED,
                "expired": AnnouncementDispatch.Status.BOUNCED,
                "undelivered": AnnouncementDispatch.Status.BOUNCED,
                "sent": AnnouncementDispatch.Status.SENT,
            }

            mapped_status = status_map.get(str(status_str).lower())
            if mapped_status:
                dispatch.status = mapped_status
                if mapped_status in [AnnouncementDispatch.Status.FAILED, AnnouncementDispatch.Status.BOUNCED]:
                    dispatch.error_message = data.get("reason") or data.get("message") or "Carrier reported delivery failure."
                    dispatch.save(update_fields=["status", "error_message"])
                else:
                    dispatch.save(update_fields=["status"])

                dispatch.announcement.refresh_from_db()
                NotificationService._update_stats(dispatch.announcement)

            return Response({"status": "ok"})
        except Exception as e:
            logger.error(f"[VYNFY WEBHOOK] Error processing webhook: {e}")
            return Response({"error": "Internal Error"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)