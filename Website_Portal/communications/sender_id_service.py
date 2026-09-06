import re
import logging
from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from accounts.models import School
from .models import SenderIdRequest

logger = logging.getLogger("django")

RESERVED_SENDER_IDS = {
    "MTN", "TELECEL", "VODAFONE", "AIRTELTIGO", "ATGHANA", "GLO",
    "POLICE", "ECG", "GRA", "GOV", "GOVERNMENT", "BANK", "MOMO",
    "MOMOCASH", "ZEEPAY", "GENESISOS", "GENESIS", "SMS", "INFO", "ALERT"
}


def clean_and_validate_sender_id(sender_id: str) -> str:
    """
    Validates a requested SMS Sender ID against National Communications Authority (NCA)
    and Ghanaian telecom carrier standards.
    Returns cleaned, trimmed sender ID or raises ValidationError.
    """
    if not sender_id or not str(sender_id).strip():
        raise ValidationError({"requested_sender_id": "Sender ID cannot be empty."})

    cleaned = str(sender_id).strip()

    if len(cleaned) < 3 or len(cleaned) > 11:
        raise ValidationError({
            "requested_sender_id": f"Sender ID must be between 3 and 11 characters. Got {len(cleaned)}."
        })

    # Only letters, digits, hyphens, underscores, dots
    if not re.match(r"^[a-zA-Z0-9.\-_]+$", cleaned):
        raise ValidationError({
            "requested_sender_id": "Sender ID can only contain letters, numbers, hyphens (-), underscores (_), and dots (.). No spaces or special symbols allowed."
        })

    # Cannot be purely digits (telecom regulations reserve pure numbers for shortcodes)
    if cleaned.isdigit():
        raise ValidationError({
            "requested_sender_id": "Sender ID cannot be purely numeric. Pure numbers are reserved for national shortcodes."
        })

    # Check blacklist of reserved words
    if cleaned.upper() in RESERVED_SENDER_IDS:
        raise ValidationError({
            "requested_sender_id": f"'{cleaned}' is a reserved telecom or government identifier and cannot be registered."
        })

    return cleaned


def create_sender_id_request(school: School, user, requested_sender_id: str, organization_name: str, purpose: str, supporting_document=None) -> SenderIdRequest:
    """
    Creates a new custom Sender ID application from a school for Genesis OS to register on their behalf.
    """
    cleaned_id = clean_and_validate_sender_id(requested_sender_id)

    if not organization_name or not str(organization_name).strip():
        raise ValidationError({"organization_name": "Official institution name is required."})

    if not purpose or not str(purpose).strip():
        raise ValidationError({"purpose": "Please state the purpose / notification use case for this Sender ID."})

    # Guard: Check if school already has an active pending or in-progress request
    active_exists = SenderIdRequest.objects.filter(
        school=school,
        status__in=[SenderIdRequest.Status.PENDING, SenderIdRequest.Status.SUBMITTED_TO_TELCO]
    ).exists()

    if active_exists:
        raise ValidationError({
            "detail": "Your school already has an active Sender ID application under review. Please await its completion before submitting another."
        })

    req = SenderIdRequest.objects.create(
        school=school,
        requested_sender_id=cleaned_id,
        organization_name=str(organization_name).strip(),
        purpose=str(purpose).strip(),
        supporting_document=supporting_document,
        status=SenderIdRequest.Status.PENDING,
        requested_by=user,
    )

    # Notify Genesis OS Platform Operations / Support
    support_email = getattr(settings, "DEFAULT_FROM_EMAIL", "support@genesisengine.org")
    try:
        subject = f"[Genesis OS] New Sender ID Application: '{cleaned_id}' from {school.name}"
        body = (
            f"A new custom SMS Sender ID application has been submitted on Genesis OS.\n\n"
            f"School: {school.name} ({school.subdomain})\n"
            f"Requested Sender ID: {cleaned_id}\n"
            f"Official Legal Name: {organization_name}\n"
            f"Purpose: {purpose}\n"
            f"Submitted by: {user.get_full_name() or user.username} ({getattr(user, 'email', 'N/A')})\n\n"
            f"Please review the uploaded documentation in Genesis OS Django Admin and submit "
            f"the registration dossier to Vynfy / Ghanaian Telecoms on the school's behalf.\n\n"
            f"Manage Request: https://portal.genesisengine.org/admin/communications/senderidrequest/{req.id}/change/"
        )
        send_mail(
            subject=subject,
            message=body,
            from_email=support_email,
            recipient_list=[support_email],
            fail_silently=True,
        )
    except Exception as e:
        logger.error(f"Failed to send Sender ID alert email to operations: {e}")

    return req


def mark_submitted_to_telco(request_obj: SenderIdRequest, admin_user, admin_notes: str = "") -> SenderIdRequest:
    """
    Marks that the Genesis OS team has reviewed the school's request and submitted it
    to Vynfy / Telecoms (MTN, Telecel, AT) on their behalf.
    """
    request_obj.status = SenderIdRequest.Status.SUBMITTED_TO_TELCO
    if admin_notes:
        request_obj.admin_notes = admin_notes
    request_obj.reviewed_by = admin_user
    request_obj.save(update_fields=["status", "admin_notes", "reviewed_by", "updated_at"])

    # Notify school admin
    try:
        if request_obj.requested_by and request_obj.requested_by.email:
            send_mail(
                subject=f"Update: Sender ID '{request_obj.requested_sender_id}' Submitted to Telecoms",
                message=(
                    f"Dear {request_obj.school.name} Administration,\n\n"
                    f"Genesis OS has reviewed your application for the custom SMS Sender ID '{request_obj.requested_sender_id}' "
                    f"and submitted your official documentation to Ghanaian telecommunications networks (MTN, Telecel, AT Ghana) on your behalf.\n\n"
                    f"Telco whitelisting typically takes 24 to 72 business hours. We will notify you immediately once your Sender ID is active.\n\n"
                    f"Warm regards,\nGenesis OS Support Team"
                ),
                from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "support@genesisengine.org"),
                recipient_list=[request_obj.requested_by.email],
                fail_silently=True,
            )
    except Exception as e:
        logger.error(f"Failed to send telco submission update email: {e}")

    return request_obj


def approve_sender_id_request(request_obj: SenderIdRequest, admin_user, admin_notes: str = "") -> SenderIdRequest:
    """
    Called by Genesis OS Superadmin when Vynfy/Telco confirms the Sender ID is approved and whitelisted.
    Automatically updates the school's active Sender ID across the platform.
    """
    school = request_obj.school
    new_sender_id = request_obj.requested_sender_id

    # 1. Update request status
    request_obj.status = SenderIdRequest.Status.APPROVED
    request_obj.reviewed_by = admin_user
    request_obj.reviewed_at = timezone.now()
    if admin_notes:
        request_obj.admin_notes = admin_notes
    request_obj.save(update_fields=["status", "reviewed_by", "reviewed_at", "admin_notes", "updated_at"])

    # 2. Update School active sender ID
    school.sms_sender_id = new_sender_id
    school.hubtel_sender_id = new_sender_id
    school.save(update_fields=["sms_sender_id", "hubtel_sender_id"])

    logger.info(f"[SENDER ID] School '{school.name}' ({school.subdomain}) sender ID successfully updated to '{new_sender_id}'.")

    # 3. Notify school administrators via Email
    try:
        admin_email = school.contact_email or (request_obj.requested_by.email if request_obj.requested_by else None)
        if admin_email:
            send_mail(
                subject=f"Approved! Custom Sender ID '{new_sender_id}' is now live on Genesis OS",
                message=(
                    f"Dear {school.name} Administration,\n\n"
                    f"Congratulations! Your custom SMS Sender ID '{new_sender_id}' has been approved by Ghanaian telecommunications networks and activated on Genesis OS.\n\n"
                    f"All subsequent notifications, attendance alerts, fee reminders, terminal report cards, and 2FA OTPs will now be delivered to parents and guardians displaying '{new_sender_id}' as the sender name.\n\n"
                    f"Thank you for partnering with Genesis OS.\n\n"
                    f"Warm regards,\nGenesis OS Team"
                ),
                from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "support@genesisengine.org"),
                recipient_list=[admin_email],
                fail_silently=True,
            )
    except Exception as e:
        logger.error(f"Failed to send Sender ID approval email: {e}")

    # 4. Attempt to send a celebratory SMS via the newly activated Sender ID
    try:
        admin_user = request_obj.requested_by
        admin_phone = getattr(getattr(admin_user, "admin_profile", None), "phone_number", None) or school.phone_number
        if admin_phone:
            from accounts.otp_dispatchers import get_sms_dispatcher
            dispatcher = get_sms_dispatcher()
            msg = f"[{new_sender_id}] Congratulations! Your custom school Sender ID is now approved and active on Genesis OS."
            dispatcher.send_message(admin_phone, msg, sender_id=new_sender_id)
    except Exception as sms_err:
        logger.warning(f"Could not send celebratory SMS for approved Sender ID: {sms_err}")

    return request_obj


def reject_sender_id_request(request_obj: SenderIdRequest, admin_user, rejection_reason: str, admin_notes: str = "") -> SenderIdRequest:
    """
    Called by Genesis OS Superadmin if compliance or telcos reject the requested ID or documentation.
    """
    if not rejection_reason or not str(rejection_reason).strip():
        raise ValidationError({"rejection_reason": "A clear rejection reason must be provided to the school."})

    request_obj.status = SenderIdRequest.Status.REJECTED
    request_obj.rejection_reason = str(rejection_reason).strip()
    request_obj.reviewed_by = admin_user
    request_obj.reviewed_at = timezone.now()
    if admin_notes:
        request_obj.admin_notes = admin_notes
    request_obj.save(update_fields=["status", "rejection_reason", "reviewed_by", "reviewed_at", "admin_notes", "updated_at"])

    # Notify school admin
    try:
        admin_email = request_obj.school.contact_email or (request_obj.requested_by.email if request_obj.requested_by else None)
        if admin_email:
            send_mail(
                subject=f"Update Regarding Sender ID Request: '{request_obj.requested_sender_id}'",
                message=(
                    f"Dear {request_obj.school.name} Administration,\n\n"
                    f"Your recent application for the custom SMS Sender ID '{request_obj.requested_sender_id}' could not be approved at this time.\n\n"
                    f"Reason provided:\n{request_obj.rejection_reason}\n\n"
                    f"You may review this feedback and submit a new request with the required adjustments in the Genesis OS Communications Center.\n\n"
                    f"If you need assistance, please reply to this email or reach out to support@genesisengine.org.\n\n"
                    f"Warm regards,\nGenesis OS Support Team"
                ),
                from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "support@genesisengine.org"),
                recipient_list=[admin_email],
                fail_silently=True,
            )
    except Exception as e:
        logger.error(f"Failed to send Sender ID rejection email: {e}")

    return request_obj

