import logging
from rest_framework import status, permissions
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser

from portal.tenant_context import get_current_school
from .models import SenderIdRequest
from .sender_id_service import (
    create_sender_id_request,
    mark_submitted_to_telco,
    approve_sender_id_request,
    reject_sender_id_request,
    clean_and_validate_sender_id,
)

logger = logging.getLogger("django")


def serialize_request(req: SenderIdRequest, request=None) -> dict:
    if not req:
        return None
    doc_url = None
    if req.supporting_document:
        try:
            doc_url = request.build_absolute_uri(req.supporting_document.url) if request else req.supporting_document.url
        except Exception:
            doc_url = str(req.supporting_document)

    return {
        "id": req.id,
        "school_id": req.school_id,
        "school_name": req.school.name,
        "requested_sender_id": req.requested_sender_id,
        "organization_name": req.organization_name,
        "purpose": req.purpose,
        "supporting_document_url": doc_url,
        "status": req.status,
        "status_display": req.get_status_display(),
        "rejection_reason": req.rejection_reason,
        "admin_notes": req.admin_notes,
        "requested_by_name": req.requested_by.get_full_name() if req.requested_by else None,
        "reviewed_by_name": req.reviewed_by.get_full_name() if req.reviewed_by else None,
        "reviewed_at": req.reviewed_at.isoformat() if req.reviewed_at else None,
        "created_at": req.created_at.isoformat() if req.created_at else None,
        "updated_at": req.updated_at.isoformat() if req.updated_at else None,
    }


class SenderIdStatusAPIView(APIView):
    """
    Returns the current active Sender ID for the tenant school, plus the status
    of any pending or recent Sender ID applications submitted to Genesis OS.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        school = get_current_school() or getattr(request.user, "school", None)
        if not school:
            return Response({"error": "No school context resolved."}, status=status.HTTP_400_BAD_REQUEST)

        current_id = school.active_sender_id
        is_default = (current_id.lower() == "genesisos")

        latest_req = SenderIdRequest.objects.filter(school=school).order_by("-created_at").first()

        can_request = True
        if latest_req and latest_req.status in [SenderIdRequest.Status.PENDING, SenderIdRequest.Status.SUBMITTED_TO_TELCO]:
            can_request = False

        return Response({
            "school_name": school.name,
            "current_sender_id": current_id,
            "is_default": is_default,
            "can_request": can_request,
            "latest_request": serialize_request(latest_req, request),
        })


class SenderIdRequestCreateAPIView(APIView):
    """
    School Admin endpoint to submit a custom SMS Sender ID application to Genesis OS.
    Genesis OS staff then reviews the request and submits it to Vynfy / Telecoms on the school's behalf.
    """
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        school = get_current_school() or getattr(request.user, "school", None)
        if not school:
            return Response({"error": "No school context resolved."}, status=status.HTTP_400_BAD_REQUEST)

        requested_id = request.data.get("requested_sender_id", "").strip()
        org_name = request.data.get("organization_name", "").strip() or school.name
        purpose = request.data.get("purpose", "").strip()
        doc = request.FILES.get("supporting_document")

        try:
            req_obj = create_sender_id_request(
                school=school,
                user=request.user,
                requested_sender_id=requested_id,
                organization_name=org_name,
                purpose=purpose,
                supporting_document=doc,
            )
            return Response(
                {
                    "message": "Sender ID application submitted successfully. Genesis OS will review your application and lodge it with telecom networks on your behalf.",
                    "request": serialize_request(req_obj, request),
                },
                status=status.HTTP_201_CREATED,
            )
        except Exception as e:
            msg = getattr(e, "detail", str(e))
            if isinstance(msg, dict):
                first_val = next(iter(msg.values()))
                err_text = first_val[0] if isinstance(first_val, list) else str(first_val)
            else:
                err_text = str(msg)
            return Response({"error": err_text}, status=status.HTTP_400_BAD_REQUEST)


class SenderIdHistoryAPIView(APIView):
    """
    Returns audit history of all Sender ID applications lodged by this school.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        school = get_current_school() or getattr(request.user, "school", None)
        if not school:
            return Response({"error": "No school context resolved."}, status=status.HTTP_400_BAD_REQUEST)

        requests_qs = SenderIdRequest.objects.filter(school=school).order_by("-created_at")
        return Response({
            "history": [serialize_request(r, request) for r in requests_qs]
        })


class AdminSenderIdActionAPIView(APIView):
    """
    Genesis OS Superadmin endpoint to manage incoming school applications:
    - submit_to_telco
    - approve
    - reject
    """
    permission_classes = [permissions.IsAdminUser]

    def post(self, request, pk):
        try:
            req_obj = SenderIdRequest.objects.select_related("school", "requested_by").get(pk=pk)
        except SenderIdRequest.DoesNotExist:
            return Response({"error": "Sender ID request not found."}, status=status.HTTP_404_NOT_FOUND)

        action = request.data.get("action", "").lower().strip()
        admin_notes = request.data.get("admin_notes", "").strip()

        try:
            if action in ("submit_to_telco", "submit"):
                updated = mark_submitted_to_telco(req_obj, request.user, admin_notes)
                msg = f"Request for '{updated.requested_sender_id}' marked as submitted to telecoms."
            elif action in ("approve", "activate"):
                updated = approve_sender_id_request(req_obj, request.user, admin_notes)
                msg = f"Sender ID '{updated.requested_sender_id}' successfully approved and activated for {updated.school.name}."
            elif action in ("reject", "decline"):
                reason = request.data.get("rejection_reason", "").strip()
                updated = reject_sender_id_request(req_obj, request.user, reason, admin_notes)
                msg = f"Request for '{updated.requested_sender_id}' rejected."
            else:
                return Response({"error": f"Unknown action '{action}'. Valid actions: submit_to_telco, approve, reject."}, status=status.HTTP_400_BAD_REQUEST)

            return Response({
                "message": msg,
                "request": serialize_request(updated, request),
            })
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

