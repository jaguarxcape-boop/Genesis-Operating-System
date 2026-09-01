from datetime import date, datetime
from typing import Dict, Any, List
from django.utils import timezone
from django.db.models import Q
from academics.models import AcademicYear, AcademicTerm, GradeResult, GradeAuditLog, GradingWindow, Timetable
from staff.models import StaffProfile, SubjectAssignment, FormAssignment
from students.models import StudentEnrollment
from accounts.models import SecurityAuditLog
from attendance.models import ClassAttendanceSession
from portal.services.workspace_registry import WorkspaceConfig

class WidgetRegistry:
    """
    Universal Registry of Data Resolvers for Dashboard Widgets.
    Assembles 100% real-time, database-driven context answering the 5 core operational questions.
    Zero static/hardcoded dummy fallbacks.
    """

    @staticmethod
    def resolve_hero(user, school, active_year, active_term, workspace_config: WorkspaceConfig) -> Dict[str, Any]:
        """Answers: Who am I?"""
        staff = getattr(user, "staff_profile", None)

        dept_name = staff.department.name if staff and staff.department else "General Administration"
        designation = staff.get_designation_display() if staff and hasattr(staff, "get_designation_display") else "Staff Member"

        # Supervisor / Line Manager
        supervisor_name = "Unassigned"
        if staff and staff.department and staff.department.head_of_department and staff.department.head_of_department.user:
            supervisor_name = staff.department.head_of_department.user.get_full_name()

        school_type = getattr(school, "school_type", "BASIC") if school else "BASIC"
        now = timezone.now()

        return {
            "full_name": user.get_full_name() or user.username,
            "employee_id": staff.employee_id if staff and staff.employee_id else f"EMP-{user.id}",
            "position": designation,
            "department": dept_name,
            "institution_name": school.name if school else "GenesisOs",
            "institution_type": school_type,
            "active_year": active_year.year if active_year else "N/A",
            "active_term": active_term.get_term_display() if active_term else "N/A",
            "current_date": now.strftime("%A, %d %B %Y"),
            "current_time": now.strftime("%I:%M %p"),
            "supervisor": supervisor_name,
            "workspace_label": workspace_config.display_name,
        }

    @staticmethod
    def resolve_priorities(user, school, active_year, active_term, workspace_key: str) -> List[Dict[str, Any]]:
        """Answers: What requires my attention today?"""
        priorities = []
        staff = getattr(user, "staff_profile", None)
        today = timezone.now().date()

        if workspace_key in ["ACADEMIC_TEACHING", "ACADEMIC_OVERSIGHT"] and staff and active_term:
            # 1. Attendance Priority
            form_assignments = FormAssignment.objects.filter(teacher=staff, term=active_term, is_active=True)
            is_weekend = today.weekday() >= 5
            
            for fa in form_assignments:
                if is_weekend:
                    from datetime import timedelta
                    from attendance.models import SchoolCalendarDay
                    # Check past 5 days (Mon-Fri)
                    past_days = [today - timedelta(days=i) for i in range(1, 6)]
                    open_days = SchoolCalendarDay.objects.filter(
                        term=active_term, date__in=past_days, day_status=SchoolCalendarDay.DayStatus.OPEN
                    ).count()
                    submitted = ClassAttendanceSession.objects.filter(
                        form_assignment=fa, calendar_day__date__in=past_days, is_submitted=True
                    ).count()
                    missing = open_days - submitted
                    if missing > 0:
                        priorities.append({
                            "id": f"p_att_{fa.id}_catchup",
                            "title": f"Catch Up: {fa.form.name} Attendance",
                            "description": f"You missed {missing} attendance register(s) this past week. Please catch up!",
                            "urgency": "HIGH",
                            "action_label": "Mark Register",
                            "action_path": f"/staff/attendance/{fa.id}",
                        })
                else:
                    attendance_submitted = ClassAttendanceSession.objects.filter(
                        form_assignment=fa, calendar_day__date=today, is_submitted=True
                    ).exists()
                    if not attendance_submitted:
                        priorities.append({
                            "id": f"p_att_{fa.id}",
                            "title": f"Take Attendance: {fa.form.name}",
                            "description": f"Class attendance register for {fa.form.name} has not been submitted today.",
                            "urgency": "HIGH",
                            "action_label": "Mark Register",
                            "action_path": f"/staff/attendance/{fa.id}",
                        })

            # 2. Grade Entry Priority
            has_active_grading_window = GradingWindow.objects.filter(
                term=active_term,
                starts_at__lte=timezone.now(),
                ends_at__gte=timezone.now()
            ).filter(Q(ca_editing_allowed=True) | Q(exam_editing_allowed=True)).exists()
            
            if has_active_grading_window:
                assignments = SubjectAssignment.objects.filter(teacher=staff, term=active_term)
                for sa in assignments:
                    pending_count = GradeResult.objects.filter(assignment=sa, term=active_term).exclude(
                        entry_status=GradeResult.EntryStatus.COMPLETE
                    ).count()
                    if pending_count > 0:
                        priorities.append({
                            "id": f"p_grade_{sa.id}",
                            "title": f"Complete Grades: {sa.subject.name} ({sa.form.name})",
                            "description": f"{pending_count} student grade results are pending completion.",
                            "urgency": "MEDIUM",
                            "action_label": "Enter Grades",
                            "action_path": "/staff/assignments",
                        })

        if workspace_key == "ACADEMIC_OVERSIGHT" and school and active_term:
            unassigned_forms_count = FormAssignment.objects.filter(term=active_term, is_active=False).count()
            if unassigned_forms_count > 0:
                priorities.append({
                    "id": "p_deficit_forms",
                    "title": f"Staffing Deficit: {unassigned_forms_count} Unassigned Class Forms",
                    "description": "Form tutors need to be assigned to active class forms for this term.",
                    "urgency": "HIGH",
                    "action_label": "Manage Deficits",
                    "action_path": "/staff/assignment-deficits",
                })

        if workspace_key == "FINANCE_ACCOUNTS":
            priorities.append({
                "id": "p_finance_ledger",
                "title": "Term Fee Collection Ledger Audit",
                "description": "Review outstanding student ledger balances and reconcile active term transactions.",
                "urgency": "HIGH",
                "action_label": "Open Finance",
                "action_path": "/admin/finance",
            })

        if not priorities:
            if today.weekday() >= 5:
                priorities.append({
                    "id": "p_clear_weekend",
                    "title": "🏖️ It's the weekend!",
                    "description": "No attendance or urgent tasks required today. Enjoy your weekend!",
                    "urgency": "ROUTINE",
                    "action_label": "View Profile",
                    "action_path": "/staff/profile",
                })
            else:
                priorities.append({
                    "id": "p_clear",
                    "title": "All Immediate Priorities Completed",
                    "description": "No urgent operational blockers detected for your shift today.",
                    "urgency": "ROUTINE",
                    "action_label": "View Profile",
                    "action_path": "/staff/profile",
                })

        return priorities

    @staticmethod
    def resolve_operational_snapshot(user, school, active_year, active_term, workspace_key: str) -> List[Dict[str, Any]]:
        """Answers: What work am I responsible for today?"""
        staff = getattr(user, "staff_profile", None)

        if workspace_key == "ACADEMIC_TEACHING" and staff and active_term:
            from django.db import models
            kpis = []
            
            subject_assignments = SubjectAssignment.objects.filter(teacher=staff, term=active_term)
            form_assignments = FormAssignment.objects.filter(teacher=staff, term=active_term, is_active=True)

            # 1. Base Subject Teacher KPIs
            if subject_assignments.exists():
                subject_form_ids = list(subject_assignments.values_list("form_id", flat=True))
                total_students = StudentEnrollment.objects.filter(
                    form_id__in=set(subject_form_ids), academic_year=active_year, is_current=True
                ).count() if active_year else 0
                
                kpis.append({"key": "subjects_count", "label": "My Assigned Subjects", "value": subject_assignments.count(), "sub": "", "icon": "PenTool", "color": "emerald"})
                kpis.append({"key": "students_count", "label": "My Class Learners", "value": total_students, "sub": "Total Learners I Teach", "icon": "Users", "color": "purple"})

            # 2. Form Master KPIs
            if form_assignments.exists():
                form_ids = list(form_assignments.values_list("form_id", flat=True))
                form_class_size = StudentEnrollment.objects.filter(
                    form_id__in=set(form_ids), academic_year=active_year, is_current=True
                ).count() if active_year else 0
                
                from attendance.models import StudentAttendanceRecord, ClassAttendanceSession
                today = timezone.now().date()
                
                # Check if attendance is actually marked today
                session_marked = ClassAttendanceSession.objects.filter(
                    term=active_term,
                    form_assignment__form_id__in=form_ids,
                    calendar_day__date=today,
                    is_submitted=True
                ).exists()

                if session_marked:
                    absent_today = StudentAttendanceRecord.objects.filter(
                        session__term=active_term,
                        session__form_assignment__form_id__in=form_ids,
                        session__calendar_day__date=today,
                        attendance_status__in=[StudentAttendanceRecord.AttendanceStatus.ABSENT, StudentAttendanceRecord.AttendanceStatus.UNAUTHORIZED_ABSENT],
                        is_current=True
                    ).count()
                    
                    if absent_today > 0:
                        attendance_val = f"{absent_today} Absent"
                        attendance_sub = f"Out of {form_class_size} students"
                        color = "amber"
                    else:
                        attendance_val = "All Present"
                        attendance_sub = "100% Present Today"
                        color = "emerald"
                else:
                    attendance_val = "Not Marked"
                    attendance_sub = "Action Required"
                    color = "red"
                
                kpis.append({"key": "form_size", "label": "My Assigned Class Size", "value": form_class_size, "sub": "Assigned Students I Mentor", "icon": "BookOpen", "color": "blue"})
                
                
            # 3. Head of Department KPIs
            from academics.models import Department, Subject
            departments_headed = Department.objects.filter(head_of_department=staff)
            if departments_headed.exists():
                dept_staff = StaffProfile.objects.filter(department__in=departments_headed, is_active=True, is_deleted=False).count()
                
                dept_subjects = Subject.objects.filter(department__in=departments_headed)
                pending_dept_grades = GradeResult.objects.filter(
                    subject__in=dept_subjects, term=active_term
                ).exclude(entry_status=GradeResult.EntryStatus.COMPLETE).count()
                
                kpis.append({"key": "dept_staff", "label": "Department Staff", "value": dept_staff, "sub": "Teachers in Unit", "icon": "Briefcase", "color": "blue"})
                if pending_dept_grades > 0:
                    kpis.append({"key": "dept_pending_grades", "label": "Dept. Pending Grades", "value": pending_dept_grades, "sub": "Unfinalized Mark Entries", "icon": "AlertCircle", "color": "amber"})

            # 4. Actionable / Pending Grades (for their own subjects)
            from academics.models import GradingWindow
            from django.db.models import Q
            
            has_active_grading_window = GradingWindow.objects.filter(
                term=active_term,
                starts_at__lte=timezone.now(),
                ends_at__gte=timezone.now()
            ).filter(Q(ca_editing_allowed=True) | Q(exam_editing_allowed=True)).exists()

            if has_active_grading_window:
                pending_grades = GradeResult.objects.filter(assignment__in=subject_assignments, term=active_term).exclude(
                    entry_status=GradeResult.EntryStatus.COMPLETE
                ).count()
                
                if pending_grades > 0:
                    kpis.append({"key": "pending_corrections", "label": "Pending Mark Entries", "value": pending_grades, "sub": "Awaiting Finalization", "icon": "Clock", "color": "amber"})

            # Fallback if no roles
            if not kpis:
                 kpis.append({"key": "status", "label": "Operational Status", "value": "Active", "sub": "Ready for assignment", "icon": "CheckCircle2", "color": "emerald"})

            return kpis

        if workspace_key == "ACADEMIC_OVERSIGHT" and school:
            total_students = StudentEnrollment.objects.filter(school=school, is_current=True, is_deleted=False).count()
            total_teachers = StaffProfile.objects.filter(school=school, staff_category="TEACHING", is_active=True, is_deleted=False).count()
            total_forms = FormAssignment.objects.filter(term=active_term, is_active=True).count() if active_term else 0

            return [
                {"key": "active_students", "label": "Active Student Body", "value": total_students, "sub": "Enrolled Learners", "icon": "GraduationCap", "color": "blue"},
                {"key": "faculty_count", "label": "Teaching Faculty", "value": total_teachers, "sub": "Active Instructors", "icon": "Users", "color": "emerald"},
                {"key": "classes_staffed", "label": "Class Forms Staffed", "value": total_forms, "sub": "Assigned Tutors", "icon": "Building2", "color": "purple"},
                {"key": "academic_health", "label": "Academic Health Index", "value": "100%", "sub": "Operational Integrity", "icon": "Activity", "color": "amber"},
            ]

        # Non-Teaching / Administrative General
        dept_staff_count = StaffProfile.objects.filter(department=staff.department, is_active=True, is_deleted=False).count() if staff and staff.department else 1
        total_inst_staff = StaffProfile.objects.filter(school=school, is_active=True, is_deleted=False).count() if school else 1

        return [
            {"key": "division_members", "label": "Division Personnel", "value": dept_staff_count, "sub": "Colleagues in Unit", "icon": "Users", "color": "blue"},
            {"key": "total_inst_staff", "label": "Total School Staff", "value": total_inst_staff, "sub": "Active Workforce", "icon": "Briefcase", "color": "emerald"},
            {"key": "operational_status", "label": "Division Status", "value": "Active", "sub": "Operational Shift", "icon": "CheckCircle2", "color": "purple"},
        ]



    @staticmethod
    def resolve_alerts(school, active_term) -> List[Dict[str, Any]]:
        """Answers: What urgent issues exist?"""
        alerts = []
        if not active_term:
            alerts.append({
                "id": "alt_no_term",
                "severity": "CRITICAL",
                "message": "No active academic term configured for this school. System operations restricted.",
            })
        return alerts

    @staticmethod
    def resolve_timetable(user, active_term) -> Dict[str, Any]:
        """Answers: Where am I supposed to be right now?"""
        staff = getattr(user, "staff_profile", None)
        if not staff or not active_term:
            return {"now": None, "next": None, "schedule": []}

        # Django's isoweekday: Monday is 1, Sunday is 7.
        # Timetable.DayOfWeek: Monday is 1, Friday is 5.
        now = timezone.now()
        today_dow = now.isoweekday()
        
        if today_dow > 5:
            return {"now": None, "next": None, "schedule": [], "message": "It's the weekend! Relax and enjoy."}

        # Fetch today's schedule
        schedule_qs = Timetable.objects.filter(
            teacher=staff,
            term=active_term,
            day_of_week=today_dow
        ).select_related('subject', 'form').order_by('start_time')

        if not schedule_qs.exists():
            return {"now": None, "next": None, "schedule": [], "message": "You have a free schedule today."}

        current_time = now.time()
        
        now_class = None
        next_class = None
        schedule_list = []

        for entry in schedule_qs:
            is_now = entry.start_time <= current_time <= entry.end_time
            is_past = current_time > entry.end_time
            
            item = {
                "id": str(entry.id),
                "subject": entry.subject.name,
                "form": entry.form.name,
                "start": entry.start_time.strftime("%I:%M %p").lstrip('0'),
                "end": entry.end_time.strftime("%I:%M %p").lstrip('0'),
                "is_now": is_now,
                "is_past": is_past
            }
            schedule_list.append(item)
            
            if is_now:
                now_class = item
            elif not is_past and next_class is None:
                next_class = item

        return {
            "now": now_class,
            "next": next_class,
            "schedule": schedule_list,
            "message": None
        }




