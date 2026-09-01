"""
portal/api/admin/attendance_views.py
Admin API views for attendance communication settings and SMS dispatch.

Bug fixes applied vs original admin_views.py implementation:
  BUG-1 (Critical): request.user.school → request.user.admin_profile.school
  BUG-3 (Medium):   form filter now wired end-to-end (frontend sends it, backend honours it)
  BUG-4 (Medium):   StudentSMSLog dedup join verified correct (student__school traverses OK)
  BUG-5 (Medium):   Notify button count semantics clarified — backend returns total_pending_found
                     so the frontend can show accurate pre-dispatch number
  BUG-6 (Low):      Added student__is_deleted=False guard to exclude soft-deleted students
"""

import logging
from datetime import datetime

from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

logger = logging.getLogger(__name__)


class AdminCommunicationSettingsView(APIView):
    """
    GET /api/admin/communication-settings/
    POST /api/admin/communication-settings/
    Manage School-level SMS and Communication settings.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        school = request.user.admin_profile.school
        return Response({
            'enable_attendance_sms': school.enable_attendance_sms,
            'hubtel_sender_id': school.hubtel_sender_id,
            'sms_template_present': school.sms_template_present,
            'sms_template_absent': school.sms_template_absent,
            'sms_template_late': school.sms_template_late,
        })

    def post(self, request):
        school = request.user.admin_profile.school
        
        # Superuser lock: only GenesisOS superusers can change sender ID
        if request.user.is_superuser and 'hubtel_sender_id' in request.data:
            school.hubtel_sender_id = request.data.get('hubtel_sender_id', school.hubtel_sender_id)[:11]

        school.enable_attendance_sms = request.data.get('enable_attendance_sms', school.enable_attendance_sms)
        
        if 'sms_template_present' in request.data:
            school.sms_template_present = request.data['sms_template_present']
        if 'sms_template_absent' in request.data:
            school.sms_template_absent = request.data['sms_template_absent']
        if 'sms_template_late' in request.data:
            school.sms_template_late = request.data['sms_template_late']
            
        school.save()
        return Response({"success": True})


class AdminDispatchAttendanceSMSView(APIView):
    """
    POST /api/admin/dispatch-attendance-sms/
    Admin manually triggers attendance SMS for the requested statuses for today.

    Body:
        statuses  (list, optional) — defaults to ['PRESENT', 'ABSENT', 'LATE']
        form      (str, optional)  — filter by class/form name (e.g. "Basic 4")
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if request.user.role != 'ADMIN':
            return Response({"detail": "Only administrators can dispatch notifications."}, status=403)

        school = request.user.admin_profile.school
        
        # Check subscription package
        if hasattr(school, 'subscription') and not school.subscription.can_send_sms:
            return Response(
                {"detail": "SMS dispatch is not available on the Core package. Please upgrade to Convenience or Super Intelligence."}, 
                status=403
            )

        today = timezone.localdate()
        
        # Default to all three statuses (including PRESENT) as required by product spec
        statuses = request.data.get('statuses', ['PRESENT', 'ABSENT', 'LATE'])

        from attendance.models import StudentAttendanceRecord
        from students.models import StudentSMSLog

        # Fetch today's attendance records matching the requested statuses
        # is_current=True is correct — StudentAttendanceRecord uses it to track the
        # latest version of a record (older versions are set is_current=False on re-mark)
        today_records = StudentAttendanceRecord.objects.filter(
            school=school,
            session__calendar_day__date=today,
            is_current=True,
            attendance_status__in=statuses,
            # BUG-6 FIX: exclude soft-deleted students
            student__is_deleted=False,
        ).select_related('student', 'session__calendar_day__term', 'session__form_assignment__form')

        # BUG-3 FIX: honour the form/class filter when provided
        form_name = request.data.get('form')
        if form_name:
            today_records = today_records.filter(
                session__form_assignment__form__name=form_name
            )

        # Deduplicate: exclude students who already have an attendance SMS today
        notified_ids = set(
            StudentSMSLog.objects.filter(
                student__school=school,
                category=StudentSMSLog.Category.ATTENDANCE,
                sent_at__date=today
            ).values_list('student_id', flat=True)
        )

        limit = int(request.data.get('limit', 0))
        pending_records = [r for r in today_records if r.student_id not in notified_ids]
        total_pending = len(pending_records)
        
        if limit > 0:
            pending_records = pending_records[:limit]

        from accounts.otp_dispatchers import HubtelSMSDispatcher
        dispatcher = HubtelSMSDispatcher()
        sender_id = getattr(school, 'hubtel_sender_id', 'GenesisOS') or 'GenesisOS'

        dispatched_count = 0
        skipped_no_phone_count = 0
        failed_api_count = 0

        for record in pending_records:
            student = record.student
            phone = student.guardian_phone
            if not phone:
                logger.warning(f"SMS Skipped: {student.get_full_name()} has no guardian_phone.")
                skipped_no_phone_count += 1
                StudentSMSLog.objects.create(
                    student=student,
                    term=record.session.calendar_day.term,
                    category=StudentSMSLog.Category.ATTENDANCE,
                    message="[SYSTEM INFO] SMS Skipped: No guardian phone number provided."
                )
                continue

            # Build status text for fallback message
            if record.attendance_status == 'ABSENT':
                status_text = "absent from"
            elif record.attendance_status == 'LATE':
                status_text = "late to"
            else:
                status_text = "present at"

            message = (
                f"Genesis OS: Your ward {student.get_full_name()} is marked "
                f"{status_text} school today, {today.strftime('%d %b %Y')}."
            )

            # Use school-configured template if available
            if record.attendance_status == 'ABSENT' and getattr(school, 'sms_template_absent', None):
                message = (
                    school.sms_template_absent
                    .replace('{student}', student.get_full_name())
                    .replace('{school}', school.name)
                    .replace('{date}', today.strftime('%d %b %Y'))
                )
            elif record.attendance_status == 'LATE' and getattr(school, 'sms_template_late', None):
                message = (
                    school.sms_template_late
                    .replace('{student}', student.get_full_name())
                    .replace('{school}', school.name)
                    .replace('{date}', today.strftime('%d %b %Y'))
                )
            elif record.attendance_status == 'PRESENT' and getattr(school, 'sms_template_present', None):
                message = (
                    school.sms_template_present
                    .replace('{student}', student.get_full_name())
                    .replace('{school}', school.name)
                    .replace('{date}', today.strftime('%d %b %Y'))
                )

            try:
                dispatcher.send_message(phone, message, sender_id=sender_id)
                StudentSMSLog.objects.create(
                    student=student,
                    term=record.session.calendar_day.term,
                    category=StudentSMSLog.Category.ATTENDANCE,
                    message=message
                )
                dispatched_count += 1
            except Exception as e:
                logger.error(f"Hubtel API Failed for {student.get_full_name()} ({phone}): {str(e)}")
                failed_api_count += 1
                StudentSMSLog.objects.create(
                    student=student,
                    term=record.session.calendar_day.term,
                    category=StudentSMSLog.Category.ATTENDANCE,
                    message=f"[FAILED] Hubtel API Error: {str(e)}"
                )

        return Response({
            "success": True,
            "total_pending_found": total_pending,
            "dispatched_count": dispatched_count,
            "skipped_no_phone": skipped_no_phone_count,
            "failed_api": failed_api_count,
            "remaining_count": total_pending - len(pending_records),
        })


class AdminAttendanceReviewView(APIView):
    """
    GET /api/admin/attendance-review/
    Returns daily attendance logs for Admin review before dispatching SMS.
    Accepts ?date=YYYY-MM-DD

    By default returns ALL statuses (PRESENT, ABSENT, LATE) so the
    frontend KPI cards reflect the full day picture.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != 'ADMIN':
            return Response({"detail": "Only administrators can view attendance review."}, status=403)

        school = request.user.admin_profile.school

        date_str = request.query_params.get('date')
        if date_str:
            try:
                target_date = datetime.strptime(date_str, '%Y-%m-%d').date()
            except ValueError:
                return Response({"detail": "Invalid date format. Use YYYY-MM-DD."}, status=400)
        else:
            target_date = timezone.localdate()

        from attendance.models import StudentAttendanceRecord
        from students.models import StudentSMSLog

        statuses = request.query_params.getlist('statuses')
        if not statuses:
            # Default: all statuses including PRESENT so KPI cards show the full picture
            statuses = ['PRESENT', 'ABSENT', 'LATE']

        # Get today's records matching statuses
        records = StudentAttendanceRecord.objects.filter(
            school=school,
            session__calendar_day__date=target_date,
            is_current=True,
            attendance_status__in=statuses,
            # BUG-6 FIX: exclude soft-deleted students
            student__is_deleted=False,
        ).select_related('student__user', 'session__form_assignment__form')

        # Get logs of SMS sent for this date
        notified_ids = set(StudentSMSLog.objects.filter(
            student__school=school,
            category=StudentSMSLog.Category.ATTENDANCE,
            sent_at__date=target_date
        ).values_list('student_id', flat=True))

        data = []
        for record in records:
            student = record.student
            data.append({
                "id": record.id,
                "student_id": student.id,
                "student_name": student.user.get_full_name(),
                "admission_number": student.admission_number,
                "form_name": record.session.form_assignment.form.name,
                "status": record.attendance_status,
                "guardian_phone": student.guardian_phone,
                "sms_sent": student.id in notified_ids
            })

        return Response({
            "date": target_date.isoformat(),
            "records": data,
        })

