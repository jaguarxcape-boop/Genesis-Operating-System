import logging

from portal.services.messaging import BrevoMessagingService

logger = logging.getLogger(__name__)


def send_auth_credentials_email(user, password):
    """
    Sends teacher/staff credentials via Brevo and returns a structured delivery result.
    """
    if not user.email:
        error = "No email address is configured for this user."
        logger.warning(
            f"Attempted to send credentials to user {user.username} but {error.lower()}"
        )
        return {
            "status": "failed",
            "sent": False,
            "error": error,
            "recipient": None,
        }

    try:
        result = BrevoMessagingService.send_staff_credentials(user=user, password=password)
    except Exception as exc:
        error = str(exc)
        logger.error(f"Failed to dispatch credentials for {user.username_handle}: {error}")
        return {
            "status": "failed",
            "sent": False,
            "error": error,
            "recipient": user.email,
        }

    if result.get("sent"):
        logger.info(f"Credential dispatch successful for {user.username_handle} to {user.email}")
        return {
            "status": "sent",
            "sent": True,
            "error": None,
            "recipient": user.email,
        }

    error = result.get("error") or "Unknown email delivery failure."
    logger.error(f"Failed to dispatch credentials for {user.username_handle}: {error}")
    return {
        "status": "failed",
        "sent": False,
        "error": error,
        "recipient": user.email,
    }


def send_student_auth_credentials_email(user, password):
    """
    Sends student/parent credentials via Brevo and returns a structured delivery result.
    """
    if not user.email:
        return {
            "status": "failed",
            "sent": False,
            "error": "No email address provided.",
            "recipient": None,
        }

    try:
        result = BrevoMessagingService.send_student_credentials(user=user, password=password)
    except Exception as exc:
        error = str(exc)
        logger.error(f"Failed to dispatch student credentials for {user.username_handle}: {error}")
        return {
            "status": "failed",
            "sent": False,
            "error": error,
            "recipient": user.email,
        }

    if result.get("sent"):
        return {
            "status": "sent",
            "sent": True,
            "error": None,
            "recipient": user.email,
        }

    return {
        "status": "failed",
        "sent": False,
        "error": result.get("error") or "Email delivery failure.",
        "recipient": user.email,
    }

def send_payment_receipt_email(payment, profile):
    """
    Sends a payment receipt via Brevo and returns a structured delivery result.
    """
    if not profile.guardian_email:
        logger.info(f"No guardian email for student {profile.user.username_handle if profile.user else 'Unknown'}, skipping receipt.")
        return {
            "status": "failed",
            "sent": False,
            "error": "No guardian email provided.",
            "recipient": None,
        }

    try:
        result = BrevoMessagingService.send_payment_receipt(payment=payment, profile=profile)
    except Exception as exc:
        error = str(exc)
        logger.error(f"Failed to send receipt to guardian of {profile.user.username_handle if profile.user else 'Unknown'}: {error}")
        return {
            "status": "failed",
            "sent": False,
            "error": error,
            "recipient": profile.guardian_email,
        }

    if result.get("sent"):
        return {
            "status": "sent",
            "sent": True,
            "error": None,
            "recipient": profile.guardian_email,
        }

    return {
        "status": "failed",
        "sent": False,
        "error": result.get("error") or "Email delivery failure.",
        "recipient": profile.guardian_email,
    }
