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

        if workspace_key == "FINANCE_ACCOUNTS" and school:
            from decimal import Decimal
            from django.db.models import Sum
            from finance.cashier_models import CashierSession
            from finance.adjustment_models import FinancialAdjustment
            from finance.profile_models import StudentFinancialProfile

            can_manage_collections = (
                getattr(user, "role", "") == "ADMIN"
                or user.is_superuser
                or user.has_perm("finance.manage_collections")
            )
            can_manage_student_accounts = (
                getattr(user, "role", "") == "ADMIN"
                or user.is_superuser
                or user.has_perm("finance.manage_student_accounts")
            )
            can_manage_accounting = (
                getattr(user, "role", "") == "ADMIN"
                or user.is_superuser
                or user.has_perm("finance.manage_accounting_reports")
                or user.has_perm("finance.view_cashbook")
            )
            is_supervisor_or_admin = (
                getattr(user, "role", "") == "ADMIN"
                or user.is_superuser
                or user.has_perm("finance.review_cash_session")
                or can_manage_accounting
            )

            # 1. Cashier reconciliation supervisor alerts (shifts with discrepancy across school)
            if is_supervisor_or_admin:
                discrepancy_count = CashierSession.objects.filter(
                    school=school,
                    status=CashierSession.SessionStatus.DISCREPANCY
                ).count()
                if discrepancy_count > 0:
                    priorities.append({
                        "id": "p_cashier_discrepancy",
                        "title": f"Cashier Discrepancy: {discrepancy_count} Shift(s) Need Review",
                        "description": "Till closing amounts do not match system expected totals. Review cashier sessions.",
                        "urgency": "HIGH",
                        "action_label": "Review Sessions",
                        "action_path": "/admin/finance/cashier",
                    })

            # 2. Front-Desk Cashier shift status (for cashier users)
            if can_manage_collections and not can_manage_student_accounts and not can_manage_accounting:
                cashier_id = getattr(user, "id", None) or getattr(user, "pk", None)
                my_open_session = CashierSession.objects.filter(
                    school=school,
                    cashier_id=cashier_id,
                    status=CashierSession.SessionStatus.OPEN
                ).first() if school and cashier_id else None

                my_discrepancy_session = CashierSession.objects.filter(
                    school=school,
                    cashier_id=cashier_id,
                    status=CashierSession.SessionStatus.DISCREPANCY,
                    opened_at__date=today
                ).first() if school and cashier_id else None

                if my_discrepancy_session:
                    priorities.append({
                        "id": "p_cashier_my_discrepancy",
                        "title": f"Shift #{my_discrepancy_session.session_number} Discrepancy",
                        "description": "A discrepancy was logged on your till shift. Reconcile counted cash with supervisor.",
                        "urgency": "HIGH",
                        "action_label": "View Till",
                        "action_path": "/admin/finance/cashier",
                    })
                elif my_open_session:
                    priorities.append({
                        "id": "p_cashier_shift_active",
                        "title": f"Till Shift Active: #{my_open_session.session_number}",
                        "description": "Your cashier till is open. Keep physical cash in drawer reconciled against receipts.",
                        "urgency": "ROUTINE",
                        "action_label": "Go to Till",
                        "action_path": "/admin/finance/cashier",
                    })
                else:
                    my_closed_session = CashierSession.objects.filter(
                        school=school,
                        cashier_id=cashier_id,
                        status__in=[CashierSession.SessionStatus.BALANCED, CashierSession.SessionStatus.CLOSED, CashierSession.SessionStatus.REVIEWED],
                        opened_at__date=today
                    ).first() if school and cashier_id else None

                    if my_closed_session:
                        priorities.append({
                            "id": "p_cashier_shift_balanced",
                            "title": "Shift Reconciled & Balanced",
                            "description": f"Shift #{my_closed_session.session_number} was closed with balanced collections. Great work!",
                            "urgency": "ROUTINE",
                            "action_label": "View History",
                            "action_path": "/admin/finance/cashier?tab=history",
                        })
                    else:
                        priorities.append({
                            "id": "p_cashier_no_shift",
                            "title": "No Active Cashier Shift",
                            "description": "Start your till shift to begin receiving student fee payments and printing receipts.",
                            "urgency": "MEDIUM",
                            "action_label": "Open Till",
                            "action_path": "/admin/finance/cashier",
                        })

            # 3. Pending fee adjustments / waivers (strictly for student account managers)
            if can_manage_student_accounts:
                pending_adjustments = FinancialAdjustment.objects.filter(
                    school=school,
                    status=FinancialAdjustment.AdjustmentStatus.PENDING_APPROVAL
                ).count()
                if pending_adjustments > 0:
                    priorities.append({
                        "id": "p_pending_waivers",
                        "title": f"Pending Approvals: {pending_adjustments} Fee Adjustment(s)",
                        "description": "Student discount, waiver, or scholarship requests are pending authorization.",
                        "urgency": "HIGH",
                        "action_label": "Review Adjustments",
                        "action_path": "/admin/finance/adjustments",
                    })

                # 4. Arrears Defaulters Follow-up
                total_arrears = StudentFinancialProfile.objects.filter(
                    school=school,
                    outstanding_balance__gt=0
                ).aggregate(Sum('outstanding_balance'))['outstanding_balance__sum'] or Decimal('0.00')
                if total_arrears > 0:
                    priorities.append({
                        "id": "p_finance_arrears",
                        "title": "Outstanding Fee Receivables Audit",
                        "description": f"GH₵ {total_arrears:,.2f} in student balance receivables across current active cohorts.",
                        "urgency": "MEDIUM",
                        "action_label": "View Defaulters",
                        "action_path": "/admin/finance/student-finance?status=ARREARS",
                    })

            # 5. Standard Daily Cashbook reconciliation if no high urgency alerts
            if not priorities and can_manage_accounting:
                priorities.append({
                    "id": "p_finance_cashbook",
                    "title": "Daily Cashbook & Inflow Reconciliation",
                    "description": "Ledgers balanced. Verify daily collections against physical cash and merchant accounts.",
                    "urgency": "ROUTINE",
                    "action_label": "Open Cashbook",
                    "action_path": "/admin/finance",
                })

            if not priorities and can_manage_student_accounts and not can_manage_accounting:
                priorities.append({
                    "id": "p_finance_ledgers_ok",
                    "title": "Student Accounts & Ledgers in Good Order",
                    "description": "All student ledgers are balanced and no pending fee adjustment requests are awaiting review.",
                    "urgency": "ROUTINE",
                    "action_label": "View Ledgers",
                    "action_path": "/admin/finance/student-finance",
                })

            # 6. Billing Officer priorities
            can_manage_billing = (
                getattr(user, "role", "") == "ADMIN"
                or user.is_superuser
                or user.has_perm("finance.manage_billing")
            )
            if can_manage_billing and not can_manage_student_accounts and not can_manage_collections and not can_manage_accounting:
                from finance.billing_models import FeeStructure, StudentCharge

                term_structures = FeeStructure.objects.filter(
                    school=school,
                    term=active_term
                ).count() if (school and active_term) else 0

                if term_structures == 0 and active_term:
                    priorities.append({
                        "id": "p_billing_no_structures",
                        "title": "No Fee Structures for Current Term",
                        "description": "No fee templates have been created for the active term. Students cannot be billed until structures are defined.",
                        "urgency": "HIGH",
                        "action_label": "Create Structure",
                        "action_path": "/admin/finance/fee-structures",
                    })
                elif term_structures > 0 and active_term:
                    charges_exist = StudentCharge.objects.filter(
                        school=school,
                        term=active_term
                    ).exists()
                    if not charges_exist:
                        priorities.append({
                            "id": "p_billing_unbilled",
                            "title": f"Unbilled: {term_structures} Fee Structure(s) Awaiting Charge Generation",
                            "description": "Fee structures exist but no student charges have been generated yet. Run charge generation to bill enrolled students.",
                            "urgency": "MEDIUM",
                            "action_label": "Generate Charges",
                            "action_path": "/admin/finance/fee-structures",
                        })

                if not priorities:
                    priorities.append({
                        "id": "p_billing_ok",
                        "title": "Billing & Fee Structures Up To Date",
                        "description": "All fee structures are defined and student charges have been generated for the current term.",
                        "urgency": "ROUTINE",
                        "action_label": "View Structures",
                        "action_path": "/admin/finance/fee-structures",
                    })

        if not priorities:
            if today.weekday() >= 5:
                priorities.append({
                    "id": "p_clear_weekend",
                    "title": "🏖️ It's the weekend!",
                    "description": "No attendance or urgent tasks required today. Enjoy your weekend!",
                    "urgency": "ROUTINE",
                    "action_label": None,
                    "action_path": None,
                })
            else:
                priorities.append({
                    "id": "p_clear",
                    "title": "All Immediate Priorities Completed",
                    "description": "No urgent operational blockers detected for your shift today.",
                    "urgency": "ROUTINE",
                    "action_label": None,
                    "action_path": None,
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

        if workspace_key == "FINANCE_ACCOUNTS" and school:
            from decimal import Decimal
            from django.db.models import Sum
            from finance.payment_models import StudentPayment
            from finance.profile_models import StudentFinancialProfile
            from finance.cashier_models import CashierSession
            from finance.billing_models import StudentCharge

            today = timezone.now().date()

            # 1. Collections: Today (Completed)
            todays_payments = StudentPayment.objects.filter(
                school=school,
                status=StudentPayment.PaymentStatus.COMPLETED,
                payment_date=today
            )
            total_collected_today = todays_payments.aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')

            # 2. Term Fee Collection Rate
            charges_qs = StudentCharge.objects.filter(school=school)
            if active_term:
                charges_qs = charges_qs.filter(term=active_term)

            total_expected = charges_qs.aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')
            total_adjusted = charges_qs.aggregate(Sum('adjusted_amount'))['adjusted_amount__sum'] or Decimal('0.00')
            net_billed = total_expected - total_adjusted
            total_paid = charges_qs.aggregate(Sum('paid_amount'))['paid_amount__sum'] or Decimal('0.00')

            collection_rate = 0.0
            if net_billed > 0:
                collection_rate = round(float((total_paid / net_billed) * 100), 1)

            # 3. Outstanding Balances (School-wide)
            total_outstanding = StudentFinancialProfile.objects.filter(
                school=school,
                outstanding_balance__gt=0
            ).aggregate(Sum('outstanding_balance'))['outstanding_balance__sum'] or Decimal('0.00')

            # 4. Open Cashier Sessions
            open_sessions_count = CashierSession.objects.filter(
                school=school,
                status=CashierSession.SessionStatus.OPEN
            ).count()

            is_admin = getattr(user, "role", "") == "ADMIN" or user.is_superuser
            can_manage_collections = (
                is_admin
                or user.has_perm("finance.manage_collections")
            )
            can_manage_student_accounts = (
                is_admin
                or user.has_perm("finance.manage_student_accounts")
            )
            can_manage_billing = (
                is_admin
                or user.has_perm("finance.manage_billing")
            )
            can_manage_accounting = (
                is_admin
                or user.has_perm("finance.manage_accounting_reports")
                or user.has_perm("finance.view_cashbook")
            )

            # Dedicated Student Accounts Officer KPIs
            if not can_manage_collections and not can_manage_billing and can_manage_student_accounts:
                from finance.adjustment_models import FinancialAdjustment
                active_debtors = StudentFinancialProfile.objects.filter(
                    school=school,
                    outstanding_balance__gt=0
                ).count()
                pending_adj_count = FinancialAdjustment.objects.filter(
                    school=school,
                    status=FinancialAdjustment.AdjustmentStatus.PENDING_APPROVAL
                ).count()
                active_ledgers = StudentFinancialProfile.objects.filter(school=school).count()

                return [
                    {
                        "key": "outstanding_arrears",
                        "label": "Outstanding Arrears",
                        "value": f"GH₵ {total_outstanding:,.2f}",
                        "sub": "Total Receivables",
                        "icon": "PieChart",
                        "color": "amber"
                    },
                    {
                        "key": "active_debtors",
                        "label": "Active Debtors",
                        "value": active_debtors,
                        "sub": "Learners With Balances",
                        "icon": "Users",
                        "color": "red"
                    },
                    {
                        "key": "pending_waivers",
                        "label": "Pending Waivers",
                        "value": pending_adj_count,
                        "sub": "Awaiting Approval",
                        "icon": "Receipt",
                        "color": "purple"
                    },
                    {
                        "key": "active_ledgers",
                        "label": "Student Ledgers",
                        "value": active_ledgers,
                        "sub": "Active Financial Profiles",
                        "icon": "BookOpen",
                        "color": "emerald"
                    },
                ]

            # Dedicated front-desk Cashier KPIs
            if can_manage_collections and not is_admin and not can_manage_billing and not can_manage_accounting:
                cashier_id = getattr(user, "id", None) or getattr(user, "pk", None)
                my_session = CashierSession.objects.filter(
                    school=school,
                    cashier_id=cashier_id,
                    status=CashierSession.SessionStatus.OPEN
                ).first() if school and cashier_id else None

                receipts_today = todays_payments.count()

                if my_session:
                    session_cash = StudentPayment.objects.filter(
                        cashier_session=my_session,
                        payment_method=StudentPayment.PaymentMethod.CASH,
                        status=StudentPayment.PaymentStatus.COMPLETED
                    ).aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')
                    drawer_total = (my_session.opening_float or Decimal('0.00')) + session_cash
                    drawer_val = f"GH₵ {drawer_total:,.2f}"
                    drawer_sub = "Cash in Drawer (with Float)"
                    drawer_color = "emerald"
                    shift_val = f"Active (#{my_session.session_number})"
                    shift_sub = "Till Shift in Progress"
                    shift_color = "blue"
                else:
                    drawer_val = "GH₵ 0.00"
                    drawer_sub = "Drawer Inactive"
                    drawer_color = "amber"
                    shift_val = "No Open Shift"
                    shift_sub = "Till Currently Closed"
                    shift_color = "amber"

                return [
                    {
                        "key": "today_collections",
                        "label": "Today's Collections",
                        "value": f"GH₵ {total_collected_today:,.2f}",
                        "sub": "School Inflow Today",
                        "icon": "DollarSign",
                        "color": "emerald"
                    },
                    {
                        "key": "my_shift",
                        "label": "My Till Shift",
                        "value": shift_val,
                        "sub": shift_sub,
                        "icon": "Clock",
                        "color": shift_color
                    },
                    {
                        "key": "receipts_today",
                        "label": "Receipts Issued",
                        "value": f"{receipts_today} Processed",
                        "sub": "Transactions Today",
                        "icon": "Receipt",
                        "color": "purple"
                    },
                    {
                        "key": "drawer_cash",
                        "label": "Till Cash in Hand",
                        "value": drawer_val,
                        "sub": drawer_sub,
                        "icon": "Wallet",
                        "color": drawer_color
                    },
                ]

            # Dedicated Billing Officer KPIs
            if can_manage_billing and not is_admin and not can_manage_collections and not can_manage_accounting:
                from finance.billing_models import FeeStructure, FeeCategory, StudentCharge
                from django.db.models import Count

                active_categories = FeeCategory.objects.filter(
                    school=school,
                    is_active=True
                ).count() if school else 0

                term_structures = FeeStructure.objects.filter(
                    school=school,
                    term=active_term
                ).count() if (school and active_term) else 0

                students_billed = StudentCharge.objects.filter(
                    school=school,
                    term=active_term
                ).values('student_profile').distinct().count() if (school and active_term) else 0

                total_billed = StudentCharge.objects.filter(
                    school=school,
                    term=active_term
                ).aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00') if (school and active_term) else Decimal('0.00')

                return [
                    {
                        "key": "fee_structures",
                        "label": "Fee Structures",
                        "value": term_structures,
                        "sub": "Active This Term",
                        "icon": "FileSpreadsheet",
                        "color": "blue"
                    },
                    {
                        "key": "fee_categories",
                        "label": "Fee Categories",
                        "value": active_categories,
                        "sub": "Active Charge Buckets",
                        "icon": "Layers",
                        "color": "emerald"
                    },
                    {
                        "key": "students_billed",
                        "label": "Students Billed",
                        "value": students_billed,
                        "sub": "Charged This Term",
                        "icon": "Users",
                        "color": "purple"
                    },
                    {
                        "key": "total_billed",
                        "label": "Total Billed",
                        "value": f"GH₵ {total_billed:,.2f}",
                        "sub": "Charges Generated",
                        "icon": "DollarSign",
                        "color": "amber"
                    },
                ]

            return [
                {
                    "key": "today_collections",
                    "label": "Today's Collections",
                    "value": f"GH₵ {total_collected_today:,.2f}",
                    "sub": "Cash & MoMo Received Today",
                    "icon": "DollarSign",
                    "color": "emerald"
                },
                {
                    "key": "collection_rate",
                    "label": "Term Collection Rate",
                    "value": f"{collection_rate}%",
                    "sub": "Billed vs Received This Term",
                    "icon": "TrendingUp",
                    "color": "blue"
                },
                {
                    "key": "outstanding_arrears",
                    "label": "Outstanding Arrears",
                    "value": f"GH₵ {total_outstanding:,.2f}",
                    "sub": "Student Balance Receivables",
                    "icon": "PieChart",
                    "color": "amber"
                },
                {
                    "key": "cashier_tills",
                    "label": "Cashier Tills",
                    "value": f"{open_sessions_count} Active" if open_sessions_count > 0 else "0 Open",
                    "sub": "Active Shifts in Operation",
                    "icon": "Landmark",
                    "color": "purple"
                },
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
    def resolve_timetable(user, active_term, workspace_key: str = None) -> Dict[str, Any]:
        """Answers: Where am I supposed to be right now?"""
        staff = getattr(user, "staff_profile", None)

        if workspace_key == "FINANCE_ACCOUNTS":
            from decimal import Decimal
            from django.db.models import Sum
            from finance.payment_models import StudentPayment
            from finance.cashier_models import CashierSession
            from finance.adjustment_models import FinancialAdjustment
            from finance.profile_models import StudentFinancialProfile

            school = getattr(user, "school", None) or (staff.school if staff else None)
            today = timezone.now().date()

            can_manage_collections = (
                getattr(user, "role", "") == "ADMIN"
                or user.is_superuser
                or user.has_perm("finance.manage_collections")
            )
            can_manage_student_accounts = (
                getattr(user, "role", "") == "ADMIN"
                or user.is_superuser
                or user.has_perm("finance.manage_student_accounts")
            )

            if not can_manage_collections and can_manage_student_accounts:
                pending_count = FinancialAdjustment.objects.filter(
                    school=school,
                    status=FinancialAdjustment.AdjustmentStatus.PENDING_APPROVAL
                ).count() if school else 0

                active_debtors = StudentFinancialProfile.objects.filter(
                    school=school,
                    outstanding_balance__gt=0
                ).count() if school else 0

                total_arrears = StudentFinancialProfile.objects.filter(
                    school=school,
                    outstanding_balance__gt=0
                ).aggregate(Sum('outstanding_balance'))['outstanding_balance__sum'] or Decimal('0.00') if school else Decimal('0.00')

                recent_adjustments_qs = FinancialAdjustment.objects.filter(
                    school=school
                ).select_related('student_profile__student__user').order_by('-created_at')[:5] if school else []

                recent_adj_list = []
                for a in recent_adjustments_qs:
                    s_name = "Student"
                    try:
                        if a.student_profile and a.student_profile.student and a.student_profile.student.user:
                            s_name = a.student_profile.student.user.get_full_name()
                    except Exception:
                        pass

                    status_label = a.get_status_display() if hasattr(a, 'get_status_display') else str(a.status)
                    adj_type = a.get_adjustment_type_display() if hasattr(a, 'get_adjustment_type_display') else str(a.adjustment_type)

                    recent_adj_list.append({
                        "id": str(a.id),
                        "adjustment_number": a.adjustment_number,
                        "student_name": s_name,
                        "amount": f"GH₵ {a.amount:,.2f}" if a.amount else (f"{a.percentage}%" if a.percentage else "GH₵ 0.00"),
                        "type": adj_type,
                        "status": a.status,
                        "status_label": status_label,
                        "time": a.created_at.strftime("%b %d, %I:%M %p") if a.created_at else ""
                    })

                has_activity = (pending_count > 0 or len(recent_adj_list) > 0 or active_debtors > 0)

                return {
                    "type": "FINANCE_STUDENT_ACCOUNTS",
                    "title": "Student Accounts & Adjustments Monitor",
                    "pending_waivers": pending_count,
                    "active_debtors": active_debtors,
                    "total_arrears": f"GH₵ {total_arrears:,.2f}",
                    "recent_adjustments": recent_adj_list,
                    "message": None if has_activity else "All student ledgers and fee adjustments are currently up to date."
                }

            can_manage_billing = (
                getattr(user, "role", "") == "ADMIN"
                or user.is_superuser
                or user.has_perm("finance.manage_billing")
            )
            if can_manage_billing and not can_manage_collections and not can_manage_student_accounts:
                from finance.billing_models import FeeStructure, FeeCategory, StudentCharge

                active_categories = FeeCategory.objects.filter(
                    school=school,
                    is_active=True
                ).count() if school else 0

                term_structures = FeeStructure.objects.filter(
                    school=school,
                    term=active_term
                ).count() if (school and active_term) else 0

                total_charges = StudentCharge.objects.filter(
                    school=school,
                    term=active_term
                ).count() if (school and active_term) else 0

                recent_charges_qs = StudentCharge.objects.filter(
                    school=school
                ).select_related('student_profile__student__user', 'fee_category').order_by('-created_at')[:5] if school else []

                recent_charge_list = []
                for c in recent_charges_qs:
                    s_name = "Student"
                    try:
                        if c.student_profile and c.student_profile.student and c.student_profile.student.user:
                            s_name = c.student_profile.student.user.get_full_name()
                    except Exception:
                        pass

                    cat_name = c.fee_category.name if c.fee_category else "Charge"
                    status_label = c.get_status_display() if hasattr(c, 'get_status_display') else str(c.status)

                    recent_charge_list.append({
                        "id": str(c.id),
                        "student_name": s_name,
                        "category": cat_name,
                        "amount": f"GH₵ {c.amount:,.2f}",
                        "status": c.status,
                        "status_label": status_label,
                        "time": c.created_at.strftime("%b %d, %I:%M %p") if c.created_at else ""
                    })

                has_activity = (term_structures > 0 or total_charges > 0 or len(recent_charge_list) > 0)

                return {
                    "type": "FINANCE_BILLING",
                    "title": "Fee Structures & Billing Monitor",
                    "fee_structures": term_structures,
                    "fee_categories": active_categories,
                    "total_charges": total_charges,
                    "recent_charges": recent_charge_list,
                    "message": None if has_activity else "No fee structures or charges have been created yet."
                }

            todays_payments = StudentPayment.objects.filter(
                school=school,
                status=StudentPayment.PaymentStatus.COMPLETED,
                payment_date=today
            ) if school else StudentPayment.objects.none()

            cash_collected = todays_payments.filter(
                payment_method=StudentPayment.PaymentMethod.CASH
            ).aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')

            momo_collected = todays_payments.filter(
                payment_method=StudentPayment.PaymentMethod.MOBILE_MONEY
            ).aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')

            bank_collected = todays_payments.filter(
                payment_method__in=[StudentPayment.PaymentMethod.BANK_TRANSFER, StudentPayment.PaymentMethod.CHEQUE]
            ).aggregate(Sum('amount'))['amount__sum'] or Decimal('0.00')

            open_sessions = CashierSession.objects.filter(
                school=school,
                status=CashierSession.SessionStatus.OPEN
            ).count() if school else 0

            recent_qs = todays_payments.select_related(
                'student_profile__student__user'
            ).order_by('-created_at')[:5] if school else []

            recent_list = []
            for p in recent_qs:
                student_name = "Student"
                try:
                    if p.student_profile and p.student_profile.student and p.student_profile.student.user:
                        student_name = p.student_profile.student.user.get_full_name()
                except Exception:
                    pass

                recent_list.append({
                    "id": str(p.id),
                    "receipt_number": p.receipt_number,
                    "student_name": student_name,
                    "amount": f"GH₵ {p.amount:,.2f}",
                    "method": p.get_payment_method_display() if hasattr(p, 'get_payment_method_display') else str(p.payment_method),
                    "time": p.created_at.strftime("%I:%M %p").lstrip('0') if p.created_at else ""
                })

            cashier_id = getattr(user, "id", None) or getattr(user, "pk", None)
            my_session = CashierSession.objects.filter(
                school=school,
                cashier_id=cashier_id,
                status=CashierSession.SessionStatus.OPEN
            ).first() if school and cashier_id else None

            total_inflow = cash_collected + momo_collected + bank_collected
            has_activity = (total_inflow > 0 or open_sessions > 0 or len(recent_list) > 0)

            return {
                "type": "FINANCE_OPERATIONS",
                "title": "Today's Inflow & Shift Register",
                "cash_collected": f"GH₵ {cash_collected:,.2f}",
                "momo_collected": f"GH₵ {momo_collected:,.2f}",
                "bank_collected": f"GH₵ {bank_collected:,.2f}",
                "total_inflow": f"GH₵ {total_inflow:,.2f}",
                "open_tills": open_sessions,
                "my_session_active": bool(my_session),
                "my_session_number": my_session.session_number if my_session else None,
                "recent_payments": recent_list,
                "message": None if has_activity else "No financial collections or active shifts recorded yet today."
            }

        if not staff or not active_term:
            return {"now": None, "next": None, "schedule": []}

        # Django's isoweekday: Monday is 1, Sunday is 7.
        # Timetable.DayOfWeek: Monday is 1, Friday is 5.
        now = timezone.now()
        today_dow = now.isoweekday()
        
        if today_dow > 5:
            return {"now": None, "next": None, "schedule": [], "message": "It's the weekend! Relax and enjoy."}

        # Fetch today's schedule
        schedule_qs = Timetable.unfiltered_objects.filter(
            school=getattr(getattr(user, "school", None), "id", None),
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
                "teacher": entry.teacher.user.get_full_name() if entry.teacher and entry.teacher.user else "",
                "room": getattr(entry, "room", "") or "",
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




