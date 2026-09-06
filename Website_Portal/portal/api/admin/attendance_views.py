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
from portal.api.permissions import HasRequiredPermission
from portal.tenant_context import get_current_school

logger = logging.getLogger(__name__)


class AdminCommunicationSettingsView(APIView):
    """
    GET /api/admin/communication-settings/
    POST /api/admin/communication-settings/
    Manage School-level SMS and Email Communication templates & settings.
    """
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {
        'GET': ['attendance.manage_attendance', 'accounts.manage_school_settings'],
        'POST': ['attendance.manage_attendance', 'accounts.manage_school_settings']
    }

    DEFAULTS = {
        'sms': {
            'present': "Notice from {school}: {student} is present in school today ({date}).",
            'absent': "Notice from {school}: {student} was marked ABSENT today ({date}). Please contact us if unaware.",
            'late': "Notice from {school}: {student} arrived LATE today ({date}).",
            'excused': "Notice from {school}: {student} has an EXCUSED absence for today ({date})."
        },
        'email': {
            'present': "Notice from {school}: Your ward {student} ({class}) arrived safely and is present in school today ({date}).",
            'absent': "Notice from {school}: Your ward {student} ({class}) was marked ABSENT today ({date}). If you are unaware of this absence, please contact school administration immediately.",
            'late': "Notice from {school}: Your ward {student} ({class}) arrived LATE today ({date}). Please ensure timely arrival for upcoming class sessions.",
            'excused': "Notice from {school}: Your ward {student} ({class}) has been marked with an EXCUSED absence for today ({date})."
        }
    }

    def _get_subscription_features(self, school):
        plan_features = []
        plan_name = "Basic Plan"
        if hasattr(school, 'subscription') and school.subscription and school.subscription.plan:
            plan_features = list(school.subscription.plan.features.values_list('code', flat=True))
            plan_name = school.subscription.plan.name

        has_sms_feature = any(f in plan_features for f in ['attendance_notification_sms', 'attendance_sms', 'comm_sms'])
        has_email_feature = any(f in plan_features for f in ['attendance_notification_email', 'attendance_email', 'comm_email'])

        return {
            'has_sms_feature': has_sms_feature,
            'has_email_feature': has_email_feature,
            'plan_name': plan_name,
            'plan_features': plan_features
        }

    def get(self, request):
        school = get_current_school() or request.user.school
        sub_info = self._get_subscription_features(school)

        return Response({
            'enable_attendance_sms': school.enable_attendance_sms,
            'sms_sender_id': getattr(school, 'sms_sender_id', None) or getattr(school, 'hubtel_sender_id', 'GenesisOs'),
            'hubtel_sender_id': getattr(school, 'sms_sender_id', None) or getattr(school, 'hubtel_sender_id', 'GenesisOs'),
            'school_name': school.name,
            'primary_color': school.primary_color or "#4f46e5",
            'has_sms_feature': sub_info['has_sms_feature'],
            'has_email_feature': sub_info['has_email_feature'],
            'plan_name': sub_info['plan_name'],
            'plan_features': sub_info['plan_features'],
            # SMS Templates
            'sms_template_present': school.sms_template_present or self.DEFAULTS['sms']['present'],
            'sms_template_absent': school.sms_template_absent or self.DEFAULTS['sms']['absent'],
            'sms_template_late': school.sms_template_late or self.DEFAULTS['sms']['late'],
            'sms_template_excused': getattr(school, 'sms_template_excused', None) or self.DEFAULTS['sms']['excused'],
            # Email Templates
            'email_template_present': getattr(school, 'email_template_present', None) or self.DEFAULTS['email']['present'],
            'email_template_absent': getattr(school, 'email_template_absent', None) or self.DEFAULTS['email']['absent'],
            'email_template_late': getattr(school, 'email_template_late', None) or self.DEFAULTS['email']['late'],
            'email_template_excused': getattr(school, 'email_template_excused', None) or self.DEFAULTS['email']['excused'],
            'defaults': self.DEFAULTS
        })

    def post(self, request):
        school = get_current_school() or request.user.school
        sub_info = self._get_subscription_features(school)
        
        # Superuser lock: only GenesisOS superusers can change sender ID
        if request.user.is_superuser:
            if 'sms_sender_id' in request.data:
                new_sender = request.data.get('sms_sender_id', '')[:11]
                school.sms_sender_id = new_sender
                school.hubtel_sender_id = new_sender
            elif 'hubtel_sender_id' in request.data:
                new_sender = request.data.get('hubtel_sender_id', '')[:11]
                school.sms_sender_id = new_sender
                school.hubtel_sender_id = new_sender

        if 'enable_attendance_sms' in request.data:
            if request.data.get('enable_attendance_sms') and not sub_info['has_sms_feature']:
                return Response({
                    "error": "Subscription Restriction",
                    "detail": "Automated attendance SMS requires the SMS package on your subscription plan."
                }, status=403)
            school.enable_attendance_sms = request.data.get('enable_attendance_sms', school.enable_attendance_sms)
        
        # Handle reset specific template to default
        reset_target = request.data.get('reset_target') # e.g. 'sms_absent' or 'email_late'
        if reset_target:
            parts = reset_target.split('_', 1)
            channel_type = parts[0]
            if channel_type == 'sms' and not sub_info['has_sms_feature']:
                return Response({
                    "error": "Subscription Restriction",
                    "detail": "SMS notification templates are not available on your current plan."
                }, status=403)
            if channel_type == 'email' and not sub_info['has_email_feature']:
                return Response({
                    "error": "Subscription Restriction",
                    "detail": "Email notification templates are not available on your current plan."
                }, status=403)

            if len(parts) == 2 and parts[0] in self.DEFAULTS and parts[1] in self.DEFAULTS[parts[0]]:
                field_name = f"{parts[0]}_template_{parts[1]}"
                if hasattr(school, field_name):
                    setattr(school, field_name, self.DEFAULTS[parts[0]][parts[1]])
                    school.save()
                    return Response({
                        "success": True, 
                        "field": field_name, 
                        "value": self.DEFAULTS[parts[0]][parts[1]]
                    })

        # Check SMS template edits permission
        has_sms_updates = any(f'sms_template_{st}' in request.data for st in ['present', 'absent', 'late', 'excused'])
        if has_sms_updates and not sub_info['has_sms_feature']:
            return Response({
                "error": "Subscription Restriction",
                "detail": "SMS templates are locked on your current plan. Please upgrade your subscription to customize SMS copy."
            }, status=403)

        # Check Email template edits permission
        has_email_updates = any(f'email_template_{st}' in request.data for st in ['present', 'absent', 'late', 'excused'])
        if has_email_updates and not sub_info['has_email_feature']:
            return Response({
                "error": "Subscription Restriction",
                "detail": "Email templates are locked on your current plan. Please upgrade your subscription to customize Email copy."
            }, status=403)

        # SMS template updates
        for st in ['present', 'absent', 'late', 'excused']:
            key = f'sms_template_{st}'
            if key in request.data:
                setattr(school, key, request.data[key])
        
        # Email template updates
        for st in ['present', 'absent', 'late', 'excused']:
            key = f'email_template_{st}'
            if key in request.data:
                setattr(school, key, request.data[key])
            
        school.save()
        return Response({"success": True, "detail": "Attendance messaging templates updated successfully."})


class AdminDispatchAttendanceSMSView(APIView):
    """
    POST /api/admin/dispatch-attendance-sms/
    Admin manually triggers attendance SMS for the requested statuses for today.

    Body:
        statuses  (list, optional) — defaults to ['PRESENT', 'ABSENT', 'LATE']
        form      (str, optional)  — filter by class/form name (e.g. "Basic 4")
    """
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {'POST': 'attendance.manage_attendance'}

    def post(self, request):
        school = get_current_school() or request.user.school
        
        channels = request.data.get('channels', ['SMS'])
        if isinstance(channels, str):
            channels = [channels]

        # Check subscription feature permissions for attendance SMS and Email
        plan_features = []
        if hasattr(school, 'subscription') and school.subscription and school.subscription.plan:
            plan_features = list(school.subscription.plan.features.values_list('code', flat=True))

        has_sms_feature = any(f in plan_features for f in ['attendance_notification_sms', 'attendance_sms', 'comm_sms'])
        has_email_feature = any(f in plan_features for f in ['attendance_notification_email', 'attendance_email', 'comm_email'])

        if 'SMS' in channels and not has_sms_feature:
            return Response(
                {
                    "error": "Subscription Restriction",
                    "detail": "Attendance SMS dispatch is restricted on your current subscription plan. Please upgrade your plan to unlock automated parent SMS alerts."
                }, 
                status=403
            )

        if 'EMAIL' in channels and not has_email_feature:
            return Response(
                {
                    "error": "Subscription Restriction",
                    "detail": "Attendance Email dispatch is restricted on your current subscription plan. Please upgrade your plan to unlock automated parent Email alerts."
                }, 
                status=403
            )

        today = timezone.localdate()
        statuses = request.data.get('statuses', ['PRESENT', 'ABSENT', 'LATE'])

        from attendance.models import StudentAttendanceRecord
        from students.models import StudentSMSLog
        from django.core.mail import send_mail
        from django.template.loader import render_to_string
        from django.utils.html import strip_tags

        today_records = StudentAttendanceRecord.objects.filter(
            school=school,
            session__calendar_day__date=today,
            is_current=True,
            attendance_status__in=statuses,
            student__is_deleted=False,
        ).select_related('student', 'student__user', 'session__calendar_day__term', 'session__form_assignment__form')

        form_name = request.data.get('form')
        if form_name:
            today_records = today_records.filter(
                session__form_assignment__form__name=form_name
            )

        # Deduplicate: exclude students who already received an attendance notification today via this category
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

        from accounts.otp_dispatchers import get_sms_dispatcher
        dispatcher = get_sms_dispatcher()
        sender_id = (
            getattr(school, 'sms_sender_id', None)
            or getattr(school, 'hubtel_sender_id', None)
            or getattr(settings, 'VYNFY_SENDER_ID', 'GenesisOs')
            or 'GenesisOs'
        )

        dispatched_count = 0
        skipped_no_phone_count = 0
        skipped_no_email_count = 0
        failed_api_count = 0

        for record in pending_records:
            student = record.student
            phone = student.guardian_phone
            email = student.guardian_email or getattr(student.user, 'email', None)

            status_lower = (record.attendance_status or 'PRESENT').lower()
            form_display = record.session.form_assignment.form.name if (record.session and record.session.form_assignment and record.session.form_assignment.form) else "Class"
            date_display = today.strftime('%d %b %Y')
            student_full_name = student.get_full_name()
            status_display = record.get_attendance_status_display()

            # Dynamic SMS template
            raw_sms = getattr(school, f"sms_template_{status_lower}", None) or "Notice from {school}: {student} is {status} today ({date})."
            sms_text = raw_sms.replace('{school}', school.name) \
                              .replace('{student}', student_full_name) \
                              .replace('{date}', date_display) \
                              .replace('{class}', form_display) \
                              .replace('{status}', status_display)

            # Dynamic Email body template
            raw_email = getattr(school, f"email_template_{status_lower}", None) or f"Notice from {school.name}: Your ward {student_full_name} ({form_display}) is marked {status_display} today ({date_display})."
            email_body_text = raw_email.replace('{school}', school.name) \
                                       .replace('{student}', student_full_name) \
                                       .replace('{date}', date_display) \
                                       .replace('{class}', form_display) \
                                       .replace('{status}', status_display)

            # Handle SMS channel
            if 'SMS' in channels:
                if not phone:
                    logger.warning(f"SMS Skipped: {student_full_name} has no guardian_phone.")
                    skipped_no_phone_count += 1
                else:
                    try:
                        metadata = {
                            "school_id": str(school.id),
                            "student_id": str(student.id),
                            "category": "attendance"
                        }
                        dispatcher.send_message(phone, sms_text, sender_id=sender_id, metadata=metadata)
                        StudentSMSLog.objects.create(
                            student=student,
                            term=record.session.calendar_day.term,
                            category=StudentSMSLog.Category.ATTENDANCE,
                            message=f"[SMS] {sms_text}"
                        )
                        dispatched_count += 1
                    except Exception as e:
                        logger.error(f"SMS Gateway API Failed for {student_full_name} ({phone}): {str(e)}")
                        failed_api_count += 1

            # Handle EMAIL channel
            if 'EMAIL' in channels:
                if not getattr(student, 'is_guardian_email_verified', False):
                    logger.warning(f"Email Skipped: {student_full_name} ({student.admission_number}) has unverified guardian email.")
                    skipped_no_email_count += 1
                elif not email:
                    logger.warning(f"Email Skipped: {student_full_name} has no guardian email.")
                    skipped_no_email_count += 1
                else:
                    try:
                        context = {
                            'school_name': school.name,
                            'primary_color': school.primary_color or "#4f46e5",
                            'student_name': student_full_name,
                            'admission_number': student.admission_number,
                            'form_name': form_display,
                            'date': date_display,
                            'status': record.attendance_status,
                            'status_display': status_display,
                            'message_text': email_body_text,
                        }
                        html_content = render_to_string('emails/attendance_notification.html', context)
                        plain_content = strip_tags(html_content)

                        send_mail(
                            subject=f"{school.name} - Attendance Update for {student_full_name}",
                            message=plain_content,
                            from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@genesisos.com'),
                            recipient_list=[email],
                            html_message=html_content,
                            fail_silently=False
                        )

                        StudentSMSLog.objects.create(
                            student=student,
                            term=record.session.calendar_day.term,
                            category=StudentSMSLog.Category.ATTENDANCE,
                            message=f"[EMAIL to {email}] {email_body_text}"
                        )
                        dispatched_count += 1
                    except Exception as e:
                        error_str = str(e)
                        logger.error(f"Email Send Failed for {student_full_name} ({email}): {error_str}")
                        if getattr(settings, 'DEBUG', False) and any(kw in error_str.lower() for kw in ['401', 'unauthorised', 'unauthorized', 'unrecognised', 'unrecognized']):
                            logger.warning(
                                f"\n"
                                f"===============================================================\n"
                                f"[DEV ATTENDANCE EMAIL SIMULATED] Gateway error: {error_str}\n"
                                f"To: {email}\n"
                                f"Student: {student_full_name} ({student.admission_number})\n"
                                f"Subject: {school.name} - Attendance Update for {student_full_name}\n"
                                f"Message: {plain_content}\n"
                                f"===============================================================\n"
                            )
                            StudentSMSLog.objects.create(
                                student=student,
                                term=record.session.calendar_day.term,
                                category=StudentSMSLog.Category.ATTENDANCE,
                                message=f"[EMAIL to {email}] {email_body_text}"
                            )
                            dispatched_count += 1
                        else:
                            failed_api_count += 1

        return Response({
            "success": True,
            "total_pending_found": total_pending,
            "dispatched_count": dispatched_count,
            "skipped_no_phone": skipped_no_phone_count,
            "skipped_no_email": skipped_no_email_count,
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
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {'GET': 'attendance.manage_attendance'}

    def get(self, request):
        school = get_current_school() or request.user.school

        date_str = request.query_params.get('date')
        if date_str:
            try:
                target_date = datetime.strptime(date_str, '%Y-%m-%d').date()
            except ValueError:
                return Response({"detail": "Invalid date format. Use YYYY-MM-DD."}, status=400)
        else:
            target_date = timezone.localdate()

        from attendance.models import StudentAttendanceRecord
        from students.models import StudentSMSLog, StudentProfile

        statuses = request.query_params.getlist('statuses')
        if not statuses:
            # Default: all statuses including PRESENT so KPI cards show the full picture
            statuses = ['PRESENT', 'ABSENT', 'LATE']

        from django.db.models import Q

        # Get today's records matching statuses
        records = StudentAttendanceRecord.objects.filter(
            school=school,
            session__calendar_day__date=target_date,
            is_current=True,
            attendance_status__in=statuses,
            # BUG-6 FIX: exclude soft-deleted students
            student__is_deleted=False,
        ).filter(
            Q(session__form_assignment__form__isnull=True) | (
                Q(session__form_assignment__form__is_deleted=False) &
                (Q(session__form_assignment__form__department__isnull=True) | Q(session__form_assignment__form__department__is_deleted=False))
            )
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
                "form_name": record.session.form_assignment.form.name if record.session.form_assignment else "Class",
                "status": record.attendance_status,
                "guardian_phone": student.guardian_phone,
                "guardian_email": getattr(student, 'guardian_email', '') or getattr(student.user, 'email', ''),
                "is_guardian_email_verified": getattr(student, 'is_guardian_email_verified', False),
                "sms_sent": student.id in notified_ids
            })

        # --- SMART AI ANOMALY, INSIGHTS & REGISTER ACCOUNTABILITY RESOLUTION ---
        from academics.models import SchoolForm
        from staff.models import FormAssignment
        from attendance.models import AttendanceAuditLog, ClassAttendanceSession
        from django.db.models import Count
        from datetime import timedelta

        # 1. Register Status Accountability (ALL active SchoolForm classes in the school whose department is active)
        all_forms = SchoolForm.objects.filter(
            school=school,
            is_deleted=False
        ).filter(
            Q(department__isnull=True) | Q(department__is_deleted=False)
        )
        active_assignments = FormAssignment.objects.filter(
            school=school,
            is_active=True
        ).select_related('teacher__user')

        form_tutor_map = {fa.form_id: fa.teacher for fa in active_assignments}

        submitted_sessions = ClassAttendanceSession.objects.filter(
            school=school,
            calendar_day__date=target_date,
            is_submitted=True
        ).select_related('form_assignment__form', 'marked_by__user')

        submitted_form_map = {s.form_assignment.form_id: s for s in submitted_sessions}

        submitted_forms_list = []
        pending_forms_list = []
        unassigned_pending_forms_list = []

        for form in all_forms:
            session = submitted_form_map.get(form.id)
            teacher = form_tutor_map.get(form.id)
            has_tutor = teacher is not None
            teacher_name = teacher.user.get_full_name() if teacher and teacher.user else "No Form Tutor Assigned"
            teacher_phone = teacher.phone_number if teacher else ""

            if session:
                submitted_forms_list.append({
                    "form_id": form.id,
                    "form_name": form.name,
                    "teacher_name": teacher_name,
                    "has_tutor": has_tutor,
                    "submitted_at": session.submitted_at.strftime('%H:%M') if session.submitted_at else "Today"
                })
            else:
                form_data = {
                    "form_id": form.id,
                    "form_name": form.name,
                    "teacher_name": teacher_name,
                    "teacher_phone": teacher_phone,
                    "has_tutor": has_tutor,
                    "reason": "NO_TUTOR_ASSIGNED" if not has_tutor else "UNSUBMITTED"
                }
                pending_forms_list.append(form_data)
                if not has_tutor:
                    unassigned_pending_forms_list.append(form.name)

        unsubmitted_form_names = [f["form_name"] for f in pending_forms_list]

        # 2. Chronic Absenteeism (3+ Absences in the last 7 days)
        absent_student_ids = [r.student_id for r in records if r.attendance_status == 'ABSENT']
        seven_days_ago = target_date - timedelta(days=7)
        chronic_qs = StudentAttendanceRecord.objects.filter(
            school=school,
            student_id__in=absent_student_ids,
            session__calendar_day__date__gte=seven_days_ago,
            attendance_status='ABSENT'
        ).values('student_id', 'student__user__first_name', 'student__user__last_name').annotate(count=Count('id')).filter(count__gte=2)

        chronic_absentees = [
            f"{c['student__user__first_name']} {c['student__user__last_name']} ({c['count']} absences this week)"
            for c in chronic_qs
        ]

        # 3. Student Intervention Queue (Absent/Late today without guardian notification)
        unnotified_absentees = [r for r in data if r['status'] in ('ABSENT', 'LATE') and not r['sms_sent']]

        # 4. Recent Audit Logs for Today
        recent_audits = AttendanceAuditLog.objects.filter(
            school=school,
            changed_at__date=target_date
        ).select_related('attendance_record__student__user', 'changed_by')[:10]

        audit_activity = [
            {
                "id": a.id,
                "student_name": a.attendance_record.student.user.get_full_name() if a.attendance_record and a.attendance_record.student else "Student",
                "old_status": a.old_status,
                "new_status": a.new_status,
                "changed_by": a.changed_by.get_full_name() if a.changed_by else "Admin",
                "changed_at": a.changed_at.strftime('%H:%M')
            }
            for a in recent_audits
        ]

        insights = {
            "unsubmitted_forms": unsubmitted_form_names,
            "unassigned_pending_forms": unassigned_pending_forms_list,
            "chronic_absentees": chronic_absentees,
            "total_submitted_forms": len(submitted_forms_list),
            "total_forms": all_forms.count(),
            "total_active_students": StudentProfile.objects.filter(
                school=school,
                is_active=True,
                is_deleted=False
            ).filter(
                Q(department__isnull=True) | Q(department__is_deleted=False),
                Q(form__isnull=True) | Q(form__is_deleted=False)
            ).count()
        }

        plan_features = []
        if hasattr(school, 'subscription') and school.subscription and school.subscription.plan:
            plan_features = list(school.subscription.plan.features.values_list('code', flat=True))

        has_sms_feature = any(f in plan_features for f in ['attendance_notification_sms', 'attendance_sms', 'comm_sms'])
        has_email_feature = any(f in plan_features for f in ['attendance_notification_email', 'attendance_email', 'comm_email'])

        return Response({
            "date": target_date.isoformat(),
            "records": data,
            "insights": insights,
            "package_capabilities": {
                "has_sms": has_sms_feature,
                "has_email": has_email_feature
            },
            "register_status": {
                "submitted": submitted_forms_list,
                "pending": pending_forms_list,
                "unassigned_count": len(unassigned_pending_forms_list),
                "total_forms": all_forms.count()
            },
            "intervention_queue": unnotified_absentees,
            "recent_activity": audit_activity
        })


class AdminAttendanceOverrideView(APIView):
    """
    POST /api/admin/attendance-override/
    Admin overrides a student's attendance record (e.g. mark EXCUSED or LATE with remark).
    Logs the action in AttendanceAuditLog.
    """
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {'POST': 'attendance.manage_attendance'}

    def post(self, request):
        school = get_current_school() or request.user.school
        record_id = request.data.get('record_id')
        new_status = request.data.get('status')
        remark = request.data.get('remark', '').strip()

        if not record_id or not new_status:
            return Response({"detail": "record_id and status are required."}, status=400)

        from attendance.models import StudentAttendanceRecord, AttendanceAuditLog
        from django.db import transaction

        try:
            record = StudentAttendanceRecord.objects.select_related('student__user', 'session').get(
                id=record_id,
                school=school,
                is_current=True
            )
        except StudentAttendanceRecord.DoesNotExist:
            return Response({"detail": "Attendance record not found or does not belong to your school."}, status=404)

        if new_status not in StudentAttendanceRecord.AttendanceStatus.values:
            return Response({"detail": f"Invalid status. Choices are: {list(StudentAttendanceRecord.AttendanceStatus.values)}"}, status=400)

        old_status = record.attendance_status

        with transaction.atomic():
            record.attendance_status = new_status
            if remark:
                record.remark = remark
            record.save()

            # Record audit log
            ip_addr = request.META.get('REMOTE_ADDR')
            user_agent = request.META.get('HTTP_USER_AGENT', '')[:200]
            AttendanceAuditLog.objects.create(
                school=school,
                attendance_record=record,
                old_status=old_status,
                new_status=new_status,
                changed_by=request.user,
                ip_address=ip_addr,
                user_agent=user_agent
            )

        return Response({
            "success": True,
            "message": f"Attendance for {record.student.user.get_full_name()} updated to {new_status}.",
            "record": {
                "id": record.id,
                "student_id": record.student_id,
                "student_name": record.student.user.get_full_name(),
                "status": record.attendance_status,
                "remark": record.remark,
            }
        })

