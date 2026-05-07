import requests
import logging
from django.conf import settings
from django.template.loader import render_to_string
from django.core.mail import send_mail
from django.utils.html import strip_tags

logger = logging.getLogger('portal')

def send_student_enrollment_email(student, raw_password):
    """
    Sends a high-fidelity enrollment confirmation email to the parent/guardian 
    and the student. Includes portal credentials and branding.
    """
    school = student.school
    user = student.user
    
    # 1. Resolve Recipients
    recipients = []
    if student.guardian_email:
        recipients.append(student.guardian_email)
    if user.email:
        recipients.append(user.email)
        
    if not recipients:
        logger.warning(f"No email recipients found for student {student.admission_number}. Email skipped.")
        return False

    # 2. Prepare Context
    # Construct the login URL based on the school subdomain
    parent_host = getattr(settings, 'PARENT_HOST', 'genesisengine.net')
    protocol = "https" if not settings.DEBUG else "http"
    domain = f"{school.subdomain}.{parent_host}" if not settings.DEBUG else "localhost:5173"
    login_url = f"{protocol}://{domain}/"

    context = {
        'school_name': school.name,
        'school_logo': school.logo.url if school.logo else None,
        'school_address': school.address or "Ghana",
        'primary_color': school.primary_color or "#06b6d4",
        'student_name': user.get_full_name(),
        'admission_number': student.admission_number,
        'username': user.username_handle,
        'raw_password': raw_password,
        'login_url': login_url,
    }

    # 3. Render HTML
    html_message = render_to_string('emails/enrollment_welcome.html', context)
    plain_message = strip_tags(html_message)
    subject = f"Welcome to {school.name} - Enrollment Confirmed"

    # 4. Dispatch
    # We use Django's send_mail which is already configured in the environment 
    # to use Brevo/SMTP/Anymail.
    try:
        send_mail(
            subject=subject,
            message=plain_message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=list(set(recipients)),
            html_message=html_message,
            fail_silently=False,
        )
        logger.info(f"Enrollment email sent successfully to {recipients} for {student.admission_number}")
        return True
    except Exception as e:
        logger.error(f"Failed to send enrollment email for {student.admission_number}: {str(e)}")
        return False
