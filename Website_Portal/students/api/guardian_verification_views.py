import logging
from django.utils import timezone
from django.conf import settings
from django.core.mail import send_mail
from django.template.loader import render_to_string
from django.utils.html import strip_tags
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated, AllowAny
from students.models import StudentProfile

logger = logging.getLogger(__name__)

class RequestGuardianEmailVerificationView(APIView):
    """
    POST /api/student/guardian-email/request-verification/
    Triggered from the student profile page.
    Generates a 6-digit OTP and 64-char token, and dispatches a verification email
    to the student's guardian_email.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        student = None

        if hasattr(user, 'student_profile'):
            student = user.student_profile
        elif user.role == 'PARENT':
            parent_email = (getattr(user, 'email', '') or '').strip().lower()
            if not parent_email:
                return Response(
                    {"detail": "Parent account does not have a valid email address configured."},
                    status=status.HTTP_400_BAD_REQUEST
                )
            student_id = request.data.get('student_id')
            if student_id:
                if not StudentProfile.objects.filter(id=student_id).exists():
                    return Response(
                        {"detail": "Student profile not found."},
                        status=status.HTTP_404_NOT_FOUND
                    )
                student = StudentProfile.objects.filter(
                    id=student_id,
                    guardian_email__iexact=parent_email
                ).first()
                if not student:
                    return Response(
                        {"detail": "You are not authorized to access this student's guardian verification."},
                        status=status.HTTP_403_FORBIDDEN
                    )
            else:
                student = StudentProfile.objects.filter(guardian_email__iexact=parent_email).first()
                if not student:
                    return Response(
                        {"detail": "No associated student profile found."},
                        status=status.HTTP_404_NOT_FOUND
                    )

        if not student:
            return Response({"detail": "No associated student profile found."}, status=status.HTTP_404_NOT_FOUND)

        guardian_email = (student.guardian_email or '').strip()
        if not guardian_email:
            return Response({"detail": "No guardian email is currently recorded for this student."}, status=status.HTTP_400_BAD_REQUEST)

        # Generate OTP & Token
        otp, token = student.generate_guardian_verification()

        # Build frontend verification link
        origin = request.META.get('HTTP_ORIGIN') or request.META.get('HTTP_REFERER') or ''
        if origin:
            from urllib.parse import urlparse
            parsed = urlparse(origin)
            base_url = f"{parsed.scheme}://{parsed.netloc}"
        else:
            base_url = getattr(settings, 'FRONTEND_BASE_URL', 'http://localhost:5173')

        verify_url = f"{base_url}/verify-guardian-email?token={token}"

        school = student.school
        school_name = school.name if school else "Genesis OS School"
        primary_color = getattr(school, 'primary_color', '#0284c7') or '#0284c7'

        subject = f"Verify Guardian Email for {student.get_full_name()} - {school_name}"
        
        html_message = f"""
        <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 580px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; box-shadow: 0 4px 14px rgba(0,0,0,0.06);">
            <div style="background: {primary_color}; padding: 24px; text-align: center; color: #ffffff;">
                <h1 style="margin: 0; font-size: 20px; font-weight: 700; letter-spacing: 0.02em;">{school_name}</h1>
                <p style="margin: 6px 0 0 0; font-size: 13px; opacity: 0.9;">Parent / Guardian Verification Portal</p>
            </div>
            <div style="padding: 28px 24px; color: #1e293b;">
                <p style="font-size: 15px; line-height: 1.5; margin: 0 0 16px 0;">
                    Hello <strong>{student.guardian_name or 'Parent/Guardian'}</strong>,
                </p>
                <p style="font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 20px 0;">
                    Your email has been registered for student <strong>{student.get_full_name()}</strong> (Adm: <strong>{student.admission_number or 'N/A'}</strong>).
                    Please confirm your address to receive automated daily attendance updates, emergency notices, and academic performance reports.
                </p>

                <div style="background: #f8fafc; border: 1.5px dashed #cbd5e1; border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 24px;">
                    <div style="font-size: 12px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 8px;">
                        Your 6-Digit Portal Verification Code
                    </div>
                    <div style="font-size: 32px; font-weight: 800; letter-spacing: 6px; color: #0f172a; font-family: monospace;">
                        {otp}
                    </div>
                    <div style="font-size: 11px; color: #94a3b8; margin-top: 6px;">
                        Valid for 30 minutes. Enter this code on the student profile page.
                    </div>
                </div>

                <div style="text-align: center; margin-bottom: 24px;">
                    <p style="font-size: 13px; color: #64748b; margin-bottom: 12px;">Or verify immediately with one click:</p>
                    <a href="{verify_url}" style="display: inline-block; background: {primary_color}; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-weight: 700; font-size: 14px; box-shadow: 0 4px 12px rgba(2, 132, 199, 0.3);">
                        Confirm Email Address Now
                    </a>
                </div>

                <p style="font-size: 12px; color: #94a3b8; line-height: 1.5; margin: 0; border-top: 1px solid #f1f5f9; padding-top: 16px;">
                    If you did not request this verification or your ward does not attend {school_name}, please disregard this message.
                </p>
            </div>
        </div>
        """

        plain_message = f"""
{school_name} - Guardian Email Verification

Hello {student.guardian_name or 'Parent/Guardian'},

Your email has been registered for student {student.get_full_name()} (Adm: {student.admission_number or 'N/A'}).
Please verify your address to receive automated daily attendance updates.

YOUR 6-DIGIT CODE: {otp}
(Valid for 30 minutes)

Or verify directly by opening this link:
{verify_url}

Thank you,
{school_name}
        """.strip()

        from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@genesisos.com')

        try:
            send_mail(
                subject=subject,
                message=plain_message,
                from_email=from_email,
                recipient_list=[guardian_email],
                html_message=html_message,
                fail_silently=False
            )
            logger.info(f"Verification email dispatched to {guardian_email} for student {student.id}")
            return Response({
                "detail": f"Verification email with a 6-digit code has been sent to {guardian_email}.",
                "guardian_email": guardian_email
            })
        except Exception as e:
            error_str = str(e)
            logger.error(f"Failed to send guardian verification email to {guardian_email}: {error_str}")
            
            # Development Mode Resilience Fallback:
            # If Brevo / Anymail API rejects the request (e.g. unrecognized IP address 401 or network drop),
            # log the OTP directly to console so local testing is never blocked!
            if getattr(settings, 'DEBUG', False):
                logger.warning(
                    f"\n"
                    f"===============================================================\n"
                    f"[DEV EMAIL FALLBACK] Email Gateway error: {error_str}\n"
                    f"To: {guardian_email}\n"
                    f"Student: {student.get_full_name()} ({student.admission_number})\n"
                    f"YOUR 6-DIGIT OTP CODE: {otp}\n"
                    f"ONE-CLICK VERIFICATION LINK: {verify_url}\n"
                    f"===============================================================\n"
                )
                return Response({
                    "detail": f"Verification code generated! (Dev mode: OTP code printed to terminal: {otp})",
                    "guardian_email": guardian_email,
                    "dev_otp": otp,
                    "dev_verify_url": verify_url
                })

            return Response({
                "detail": "Failed to send verification email. Please ensure your outgoing email service is authorized or try again later.",
                "error": error_str
            }, status=status.HTTP_502_BAD_GATEWAY)


class VerifyGuardianEmailOTPView(APIView):
    """
    POST /api/student/guardian-email/verify-otp/
    Verifies the 6-digit OTP code entered by the user in the portal.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        student = None

        if hasattr(user, 'student_profile'):
            student = user.student_profile
        elif user.role == 'PARENT':
            parent_email = (getattr(user, 'email', '') or '').strip().lower()
            if not parent_email:
                return Response(
                    {"detail": "Parent account does not have a valid email address configured."},
                    status=status.HTTP_400_BAD_REQUEST
                )
            student_id = request.data.get('student_id')
            if student_id:
                if not StudentProfile.objects.filter(id=student_id).exists():
                    return Response(
                        {"detail": "Student profile not found."},
                        status=status.HTTP_404_NOT_FOUND
                    )
                student = StudentProfile.objects.filter(
                    id=student_id,
                    guardian_email__iexact=parent_email
                ).first()
                if not student:
                    return Response(
                        {"detail": "You are not authorized to access this student's guardian verification."},
                        status=status.HTTP_403_FORBIDDEN
                    )
            else:
                student = StudentProfile.objects.filter(guardian_email__iexact=parent_email).first()
                if not student:
                    return Response(
                        {"detail": "No associated student profile found."},
                        status=status.HTTP_404_NOT_FOUND
                    )

        if not student:
            return Response({"detail": "No associated student profile found."}, status=status.HTTP_404_NOT_FOUND)

        code = str(request.data.get('code', '')).strip()
        if not code:
            return Response({"detail": "Please provide the 6-digit verification code."}, status=status.HTTP_400_BAD_REQUEST)

        if not student.guardian_email_otp:
            return Response({"detail": "No active verification request found. Please request a new code."}, status=status.HTTP_400_BAD_REQUEST)

        if student.guardian_email_otp_expires_at and timezone.now() > student.guardian_email_otp_expires_at:
            return Response({"detail": "Verification code has expired. Please request a new code."}, status=status.HTTP_400_BAD_REQUEST)

        if student.guardian_email_otp != code:
            return Response({"detail": "Incorrect verification code. Please check and try again."}, status=status.HTTP_400_BAD_REQUEST)

        # Mark verified!
        student.is_guardian_email_verified = True
        student.guardian_email_verified_at = timezone.now()
        student.guardian_email_otp = None
        student.guardian_email_token = None
        student.guardian_email_otp_expires_at = None
        student.save(update_fields=[
            'is_guardian_email_verified',
            'guardian_email_verified_at',
            'guardian_email_otp',
            'guardian_email_token',
            'guardian_email_otp_expires_at',
            'updated_at'
        ])

        return Response({
            "detail": "Guardian email verified successfully!",
            "is_guardian_email_verified": True,
            "guardian_email": student.guardian_email
        })


class PublicVerifyGuardianEmailView(APIView):
    """
    GET or POST /api/public/verify-guardian-email/
    Public endpoint triggered when a parent clicks the 1-click verification link from their inbox.
    """
    permission_classes = [AllowAny]

    def _verify_token(self, token):
        if not token:
            return False, "Verification token is required.", None

        # Bypass multi-tenancy filter since parent is unauthenticated
        student = StudentProfile.unfiltered_objects.filter(guardian_email_token=token).select_related('school', 'user').first()
        if not student:
            return False, "This verification link is invalid or has already been used.", None

        if student.guardian_email_otp_expires_at and timezone.now() > student.guardian_email_otp_expires_at:
            return False, "This verification link has expired. Please request a new one from your ward's student portal.", None

        student.is_guardian_email_verified = True
        student.guardian_email_verified_at = timezone.now()
        student.guardian_email_otp = None
        student.guardian_email_token = None
        student.guardian_email_otp_expires_at = None
        student.save(update_fields=[
            'is_guardian_email_verified',
            'guardian_email_verified_at',
            'guardian_email_otp',
            'guardian_email_token',
            'guardian_email_otp_expires_at',
            'updated_at'
        ])

        return True, "Email verified successfully!", student

    def get(self, request):
        token = request.query_params.get('token', '').strip()
        success, message, student = self._verify_token(token)
        if not success:
            return Response({"detail": message, "success": False}, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            "success": True,
            "detail": message,
            "guardian_email": student.guardian_email,
            "student_name": student.get_full_name(),
            "school_name": student.school.name if student.school else "Genesis OS"
        })

    def post(self, request):
        token = request.data.get('token', '').strip() or request.query_params.get('token', '').strip()
        success, message, student = self._verify_token(token)
        if not success:
            return Response({"detail": message, "success": False}, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            "success": True,
            "detail": message,
            "guardian_email": student.guardian_email,
            "student_name": student.get_full_name(),
            "school_name": student.school.name if student.school else "Genesis OS"
        })
