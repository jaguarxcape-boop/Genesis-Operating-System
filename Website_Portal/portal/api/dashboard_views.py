from .common import *
from attendance.models import get_student_attendance_counts, compute_attendance_percentage
from portal.services.workspace_resolver import WorkspaceResolver
from portal.services.dashboard_engine import DashboardEngine

class DashboardView(APIView):
    """
    GET /api/dashboard/

    Returns dashboard data based on user role:
      - STUDENT: Returns student dashboard (grades, attendance, etc.)
      - TEACHER: Returns teacher dashboard (classes, students, pending work, etc.)
      - ADMIN: Returns admin dashboard (placeholder)

    Dynamically serves different data based on the authenticated user's role.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        user_role = request.user.role
        school = getattr(request.user, "school", None)

        # 1. Institutional Isolation: Block access if no academic year is active
        # Admins are exempted so they can use the dashboard roadmap to fix the setup.
        session_status = "ACTIVE"
        term_active = True

        if school:
            # 1. Check for Active Year
            year_exists = AcademicYear.objects.filter(
                school=school, is_active=True
            ).exists()
            # 2. Check for Active Term
            term_exists = AcademicTerm.objects.filter(
                school=school, is_active=True
            ).exists()

            if not year_exists:
                session_status = "YEAR_INACTIVE"
                term_active = False
                # If NOT an admin, we block dashboard loading entirely with a clear state
                if user_role != "ADMIN":
                    return Response(
                        {
                            "detail": "The current academic year is inactive. Portal access is restricted during rollover.",
                            "session_status": "YEAR_INACTIVE",
                            "term_active": False,
                        },
                        status=status.HTTP_200_OK,
                    )  # Changed to 200 to allow the frontend to handle the state gracefully

            elif not term_exists:
                session_status = "TERM_INACTIVE"
                term_active = False
        if user_role == "STUDENT":
            response = self._get_student_dashboard(request.user)
        elif user_role == "PARENT":
            from students.models import StudentProfile
            # Security: resolve the linked ward by the parent's own email (tenant
            # manager already scopes to the parent's school). Guard against a
            # missing email so an unset address can never match unrelated rows.
            parent_email = (getattr(request.user, "email", "") or "").strip()
            student = (
                StudentProfile.objects.filter(guardian_email__iexact=parent_email).first()
                if parent_email
                else None
            )
            if not student:
                return Response(
                    {"detail": "No student profile associated with this parent email."},
                    status=status.HTTP_404_NOT_FOUND,
                )
            response = self._get_student_dashboard(request.user, parent_student=student)
        elif user_role == "STAFF":
            response = self._get_staff_dashboard(request.user)
        elif user_role == "ADMIN":
            response = self._get_admin_dashboard(request.user)
        else:
            return Response(
                {"detail": f"Unknown role: {user_role}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Inject session metadata for frontend behavior wiring
        if isinstance(response.data, dict):
            response.data["session_status"] = session_status
            response.data["term_active"] = term_active

        return response

    def _get_student_dashboard(self, user, parent_student=None):
        """Build student dashboard data using current system models"""
        try:
            if parent_student:
                student = parent_student
            else:
                student = StudentProfile.objects.get(user=user)
        except StudentProfile.DoesNotExist:
            return Response({"detail": "Student profile not found."}, status=404)

        # 1. Resolve Active Context (Scoped strictly to the institutional tenant)
        school = student.school

        # Resolve Ledger Balance (Finance module disabled)
        ledger_balance = 0.0

        active_year = (
            AcademicYear.objects.filter(school=school, is_active=True)
            .order_by("-updated_at", "-pk")
            .first()
        )
        active_term = (
            AcademicTerm.objects.filter(school=school, is_active=True, year=active_year)
            .order_by("-updated_at", "-pk")
            .first()
            if active_year
            else None
        )

        # 2. Get Current Enrollment
        current_enrollment = (
            StudentEnrollment.objects.filter(student=student, is_current=True)
            .select_related("form", "academic_year")
            .first()
        )

        if not current_enrollment:
            current_form = "Not Enrolled"
            form_teacher_name = "N/A"
        else:
            current_form = (
                current_enrollment.form.name if current_enrollment.form else "N/A"
            )
            # Find class teacher for this form and term
            teacher_assignment = (
                FormAssignment.objects.filter(
                    form=current_enrollment.form, term=active_term, is_active=True
                )
                .select_related("teacher__user")
                .first()
            )
            form_teacher_name = (
                teacher_assignment.teacher.user.get_full_name()
                if teacher_assignment
                else "Not Assigned"
            )

        # 3. Stats Calculations
        # Average grade (using latest results)
        avg_grade = None
        if active_term and active_term.results_released:
            avg_grade_agg = GradeResult.objects.filter(
                student=student,
                term=active_term,
                entry_status__in=GradeResult.RELEASED_STATUSES,
            ).aggregate(avg=Avg("total_score"))
            avg_grade = avg_grade_agg["avg"]  # Distinguish 0.0 from None

        # 4. Historical Trend Calculation
        # Look for the immediate previous term to calculate performance delta
        prev_avg_grade = None
        if active_term:
            # Term order logic: THIRD_TERM -> SECOND_TERM -> FIRST_TERM
            term_order = {
                "THIRD_TERM": "SECOND_TERM",
                "SECOND_TERM": "FIRST_TERM",
                "FIRST_TERM": None,
            }
            prev_term_choice = term_order.get(active_term.term)

            # If FIRST_TERM, look for THIRD_TERM of the previous academic year
            lookup_term = None
            if prev_term_choice:
                lookup_term = AcademicTerm.objects.filter(
                    school=school, year=active_year, term=prev_term_choice
                ).first()
            else:
                prev_year = (
                    AcademicYear.objects.filter(
                        school=school, starts_at__lt=active_year.starts_at
                    )
                    .order_by("-starts_at")
                    .first()
                )
                if prev_year:
                    lookup_term = AcademicTerm.objects.filter(
                        school=school, year=prev_year, term="THIRD_TERM"
                    ).first()

            if lookup_term:
                prev_avg_grade = GradeResult.objects.filter(
                    student=student,
                    term=lookup_term,
                    entry_status__in=GradeResult.RELEASED_STATUSES,
                ).aggregate(avg=Avg("total_score"))["avg"]

        # Calculate delta
        trend_value = None
        if avg_grade is not None and prev_avg_grade is not None and prev_avg_grade > 0:
            trend_value = float(((avg_grade - prev_avg_grade) / prev_avg_grade) * 100)

        # Attendance Percentage (canonical rule: attended / open school days)
        attendance_counts = get_student_attendance_counts(student, active_term)
        attendance_percentage = compute_attendance_percentage(
            attendance_counts["attended_days"], attendance_counts["open_days"]
        )

        # Subjects count and status
        subjects_recorded = 0
        subjects_completed = 0
        wip_count = 0
        if active_term and active_term.results_released:
            grade_results = GradeResult.objects.filter(
                student=student, term=active_term
            )
            subjects_recorded = grade_results.count()
            subjects_completed = grade_results.filter(
                entry_status__in=GradeResult.RELEASED_STATUSES
            ).count()
            wip_count = subjects_recorded - subjects_completed

        # Total assigned subjects for this form
        total_assigned = 0
        academic_level = "Scholar"
        if current_enrollment and active_term:
            total_assigned = SubjectAssignment.objects.filter(
                form=current_enrollment.form, term=active_term
            ).count()
            if current_enrollment.form.department:
                academic_level = current_enrollment.form.department.name
            elif "JHS" in current_enrollment.form.name.upper():
                academic_level = "Junior High School"
            elif (
                "Primary" in current_enrollment.form.name.upper()
                or "Class" in current_enrollment.form.name.upper()
            ):
                academic_level = "Primary School"

        # Class teacher remark
        term_remark = None
        if active_term and active_term.results_released:
            remark_obj = ClassTeacherRemark.objects.filter(
                student=student, term=active_term
            ).first()
            term_remark = remark_obj.remark if remark_obj else None

        # Conduct Points calculation
        from students.models import ConductTransaction, DisciplinaryIncident
        from students.serializers import DisciplinaryIncidentSerializer, ConductTransactionSerializer
        
        term_conduct_score = 0
        conduct_grade = 'Excellent (A)'
        conduct_remark = "Exemplary conduct and discipline demonstrated throughout the term."
        promotion_status = "Promoted"
        incidents_data = []
        merits_data = []
        
        if active_term:
            term_conduct_score = ConductTransaction.objects.filter(
                student=student,
                term=active_term
            ).aggregate(total=Sum('points'))['total'] or 0
            
            if term_conduct_score >= 0:
                conduct_grade = 'Excellent (A)'
                conduct_remark = "Exemplary conduct and discipline demonstrated throughout the term."
            elif term_conduct_score >= -5:
                conduct_grade = 'Very Good (B)'
                conduct_remark = "Good behavior with minor lapses."
            elif term_conduct_score >= -15:
                conduct_grade = 'Satisfactory (C)'
                conduct_remark = "Satisfactory behavior, but needs improvement in certain areas."
            else:
                conduct_grade = 'Needs Improvement (F)'
                conduct_remark = "Conduct is unsatisfactory. Immediate corrective action required."
                
            has_active_severe = DisciplinaryIncident.objects.filter(
                student=student,
                term__year=active_term.year,
                is_served=False,
                severity__in=['MAJOR', 'SEVERE']
            ).exists()
            
            year_demerits = ConductTransaction.objects.filter(
                student=student,
                term__year=active_term.year
            ).aggregate(total=Sum('points'))['total'] or 0
            
            year_merits = ConductTransaction.objects.filter(
                student=student,
                term__year=active_term.year,
                points__gt=0
            ).aggregate(total=Sum('points'))['total'] or 0
            
            is_held = False
            if has_active_severe or year_demerits <= -50:
                if year_merits >= 20 and year_demerits >= -52:
                    is_held = False
                else:
                    is_held = True
                    
            if is_held:
                promotion_status = "Held for Conduct"
            elif year_demerits <= -40:
                promotion_status = "Borderline / Pending Review"
            else:
                promotion_status = "Promoted"
                
            incidents_qs = DisciplinaryIncident.objects.filter(student=student, term=active_term)
            incidents_data = DisciplinaryIncidentSerializer(incidents_qs, many=True).data
            
            merits_qs = ConductTransaction.objects.filter(student=student, term=active_term, points__gt=0)
            merits_data = ConductTransactionSerializer(merits_qs, many=True).data

        # Recent grades (last 5) - only from released terms
        recent_grades_qs = (
            GradeResult.objects.filter(
                student=student,
                entry_status__in=GradeResult.RELEASED_STATUSES,
                term__results_released=True,
            )
            .select_related("term", "subject")
            .order_by("-term__year__year", "-term__id", "-id")[:5]
        )

        recent_grades = [
            {
                "subject": g.subject.name if g.subject else "N/A",
                "score": float(g.total_score) if g.total_score else 0,
                "term": g.term.get_term_display() if g.term else "N/A",
            }
            for g in recent_grades_qs
        ]

        return Response(
            {
                "role": "STUDENT",
                "active_year": active_year.year if active_year else "N/A",
                "active_term": active_term.get_term_display() if active_term else "N/A",
                "active_term_id": active_term.id if active_term else None,
                "is_term_locked": active_term.is_locked if active_term else False,
                "results_released": active_term.results_released
                if active_term
                else False,
                "report_cards_released": active_term.report_cards_released
                if active_term
                else False,
                "current_form": current_form,
                "academic_level": academic_level,
                "form_teacher": {
                    "name": form_teacher_name,
                    "email": teacher_assignment.teacher.user.email
                    if teacher_assignment
                    else None,
                    "avatar": teacher_assignment.teacher.profile_picture.url
                    if teacher_assignment and teacher_assignment.teacher.profile_picture
                    else None,
                },
                "avg_grade": round(float(avg_grade), 1)
                if avg_grade is not None
                else None,
                "performance_trend": round(trend_value, 1)
                if trend_value is not None
                else None,
                "attendance_percentage": round(float(attendance_percentage), 1),
                "ledger_balance": ledger_balance,
                "subjects_completed": subjects_completed,
                "subjects_total": total_assigned or subjects_recorded,
                "work_in_progress_count": wip_count,
                "recent_grades": recent_grades,
                "term_remark": term_remark,
                "attendance_summary": {
                    "present": attendance_counts["present"],
                    "absent": attendance_counts["absent"],
                },
                "conduct": {
                    "score": term_conduct_score,
                    "grade": conduct_grade,
                    "remark": conduct_remark,
                    "promotion_status": promotion_status,
                    "incidents": incidents_data,
                    "merits": merits_data
                }
            }
        )

    def _get_staff_dashboard(self, user):
        """Build universal staff dashboard using DashboardEngine"""
        data = DashboardEngine.build_dashboard_response(user)
        return Response(data)

    def _get_administrative_dashboard(self, user, staff_profile, resolved):
        school = staff_profile.school
        active_year = AcademicYear.objects.filter(school=school, is_active=True).first() if school else None
        active_term = AcademicTerm.objects.filter(school=school, is_active=True, year=active_year).first() if active_year else None

        from students.models import StudentEnrollment
        student_count = StudentEnrollment.objects.filter(school=school, is_current=True, is_deleted=False).count() if school else 0
        staff_count = StaffProfile.objects.filter(school=school, is_active=True, is_deleted=False).count() if school else 0

        dept_staff_count = 0
        if staff_profile.department:
            dept_staff_count = StaffProfile.objects.filter(department=staff_profile.department, is_active=True, is_deleted=False).count()

        return Response({
            "role": "STAFF",
            "workspace": resolved.workspace_type,
            "staff_category": resolved.staff_category,
            "designation": resolved.designation,
            "primary_role_label": resolved.primary_role_label,
            "capabilities": resolved.capabilities,
            "profile": {
                "full_name": user.get_full_name() or user.username,
                "employee_id": staff_profile.employee_id or f"STAFF-{staff_profile.id}",
                "email": user.email,
                "hire_date": staff_profile.hire_date.strftime("%Y-%m-%d") if staff_profile.hire_date else None,
            },
            "department": resolved.department_data or {
                "name": "General Administration",
                "category": "ADMINISTRATIVE",
                "category_display": "Administrative",
                "head_of_department_name": "Unassigned"
            },
            "institution": {
                "school_name": school.name if school else "Genesis School",
                "active_year": active_year.year if active_year else "N/A",
                "active_term": active_term.get_term_display() if active_term else "N/A",
                "student_count": student_count,
                "staff_count": staff_count,
                "department_staff_count": dept_staff_count,
            },
            "quick_actions": [
                {"id": "profile", "label": "My Profile", "icon": "User", "path": "/staff/profile"},
                {"id": "support", "label": "Help Hub", "icon": "HelpCircle", "path": "/staff/help"},
            ]
        })

    def _get_teacher_dashboard(self, user, staff_profile, resolved):
        # 1. Resolve Active Context (Scoped to teacher institution)
        school = staff_profile.school
        active_year = (
            AcademicYear.objects.filter(school=school, is_active=True)
            .order_by("-updated_at", "-pk")
            .first()
        )
        active_term = (
            AcademicTerm.objects.filter(school=school, is_active=True, year=active_year)
            .order_by("-updated_at", "-pk")
            .first()
            if active_year
            else None
        )

        if not active_term:
            return Response({"detail": "No active term set."}, status=400)

        # 2. Form Tutor Assignments
        form_assignments = FormAssignment.objects.filter(
            teacher=staff_profile, term=active_term, is_active=True
        ).select_related("form")

        form_tutor_data = [
            {"id": fa.id, "form_id": fa.form_id, "name": fa.form.name}
            for fa in form_assignments
        ]

        # 3. Subject Teacher Assignments
        subject_assignments = SubjectAssignment.objects.filter(
            teacher=staff_profile, term=active_term
        ).select_related("subject", "form")

        # 4. Stats Calculations
        tutor_student_ids = set(
            StudentEnrollment.objects.filter(
                form_id__in=[f["form_id"] for f in form_tutor_data],
                academic_year=active_year,
                is_current=True,
            ).values_list("student_id", flat=True)
        )

        subject_form_ids = [sa.form_id for sa in subject_assignments]
        subject_student_ids = set(
            StudentEnrollment.objects.filter(
                form_id__in=subject_form_ids, academic_year=active_year, is_current=True
            ).values_list("student_id", flat=True)
        )

        total_students = len(tutor_student_ids.union(subject_student_ids))

        pending_grades_count = (
            GradeResult.objects.filter(
                assignment__in=subject_assignments, term=active_term
            )
            .exclude(entry_status=GradeResult.EntryStatus.COMPLETE)
            .count()
        )

        dashboard_data = {
            "role": "STAFF",
            "workspace": resolved.workspace_type,
            "staff_category": resolved.staff_category,
            "designation": resolved.designation,
            "primary_role_label": resolved.primary_role_label,
            "capabilities": resolved.capabilities,
            "active_year": active_year.year if active_year else "N/A",
            "active_term": active_term.get_term_display() if active_term else "N/A",
            "classes_count": len(form_tutor_data),
            "subjects_count": subject_assignments.count(),
            "students_count": total_students,
            "pending_corrections": pending_grades_count,
            "form_tutor_assignments": [
                {
                    "id": fa.id,
                    "name": fa.form.name,
                    "department": fa.form.department.name
                    if fa.form.department
                    else "N/A",
                    "active_students": StudentEnrollment.objects.filter(
                        form=fa.form, academic_year=active_year, is_current=True
                    ).count(),
                    "subjects_this_term": SubjectAssignment.objects.filter(
                        form=fa.form, term=active_term
                    ).count(),
                    "marks_stats": {
                        "finalized": GradeResult.objects.filter(
                            enrollment__form=fa.form,
                            term=active_term,
                            entry_status=GradeResult.EntryStatus.COMPLETE,
                        ).count(),
                        "draft": GradeResult.objects.filter(
                            enrollment__form=fa.form,
                            term=active_term,
                            entry_status=GradeResult.EntryStatus.IN_PROGRESS,
                        ).count(),
                        "pending": GradeResult.objects.filter(
                            enrollment__form=fa.form,
                            term=active_term,
                            entry_status=GradeResult.EntryStatus.EMPTY,
                        ).count(),
                    },
                    "missing_guardian_count": StudentEnrollment.objects.filter(
                        form=fa.form, academic_year=active_year, is_current=True
                    )
                    .filter(
                        Q(student__guardian_name__isnull=True)
                        | Q(student__guardian_name="")
                        | Q(student__guardian_phone__isnull=True)
                        | Q(student__guardian_phone="")
                    )
                    .count(),
                    "today_attendance_marked": ClassAttendanceSession.objects.filter(
                        form_assignment=fa, calendar_day__date=timezone.now().date()
                    )
                    .filter(is_submitted=True)
                    .exists(),
                }
                for fa in form_assignments
            ],
            "subject_assignments": [
                {"id": sa.id, "subject": sa.subject.name, "form": sa.form.name}
                for sa in subject_assignments
            ],
        }

        return Response(dashboard_data)

    def _get_admin_dashboard(self, user):
        """Build admin dashboard data with Granular Readiness Algorithm"""
        school = user.school
        if not school:
            # Fallback context check
            from ..tenant_context import get_current_school

            school = get_current_school()

        # 1. Base Counts
        count_students = StudentProfile.objects.filter(school=school).count()
        count_teachers = StaffProfile.objects.filter(school=school).count()
        count_forms = SchoolForm.objects.filter(school=school).filter(
            Q(department__isnull=True) | Q(department__is_deleted=False)
        ).count()
        count_enrollments = StudentEnrollment.objects.filter(school=school).count()

        # 2. Roadmap Components (The 7 Pillars)
        active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
        active_term = AcademicTerm.objects.filter(
            year__school=school, is_active=True
        ).first()

        # Pillar 1: Institutional Foundation
        id_ready = bool(school.motto)
        logo_ready = bool(school.logo)
        contact_ready = bool(
            school.phone_number or school.contact_email or school.address
        )

        # Pillar 2: Temporal Infrastructure
        year_ready = AcademicYear.unfiltered_objects.filter(school=school).exists()
        term_ready = AcademicTerm.unfiltered_objects.filter(
            year__school=school
        ).exists()
        calendar_ready = (
            SchoolCalendarDay.objects.filter(term=active_term).exists()
            if active_term
            else False
        )

        # Pillar 3: Academic Structure
        depts_ready = Department.objects.filter(school=school).exists()
        forms_ready = count_forms > 0
        subjects_ready = Subject.objects.filter(school=school).exists()

        # Pillar 4: Governance & Faculty
        staff_ready = count_teachers > 0
        hods_ready = Department.objects.filter(
            school=school, head_of_department__isnull=False
        ).exists()
        tutors_ready = FormAssignment.unfiltered_objects.filter(
            term__year__school=school, is_active=True
        ).exists()

        # Pillar 5: Operational Protocols
        grading_ready = GradingCriteria.objects.filter(school=school).exists()
        mapping_ready = (
            Subject.objects.filter(school=school, forms__isnull=False)
            .distinct()
            .exists()
        )
        assignments_ready = SubjectAssignment.unfiltered_objects.filter(
            term__year__school=school
        ).exists()

        # Pillar 6: Financial Architecture (Finance module disabled)
        fee_cats_ready = True
        fee_structs_ready = True

        # Pillar 7: Population & Engagement
        students_ready = count_students > 0
        enrollment_ready = count_enrollments > 0

        # 3. Roadmap Synthesis (For Frontend Checklist)
        roadmap = {
            "id_ready": id_ready,
            "logo_ready": logo_ready,
            "contact_ready": contact_ready,
            "year_ready": year_ready,
            "term_ready": term_ready,
            "calendar_ready": calendar_ready,
            "depts_ready": depts_ready,
            "forms_ready": forms_ready,
            "subjects_ready": subjects_ready,
            "staff_ready": staff_ready,
            "hods_ready": hods_ready,
            "tutors_ready": tutors_ready,
            "grading_ready": grading_ready,
            "mapping_ready": mapping_ready,
            "assignments_ready": assignments_ready,
            "fee_cats_ready": fee_cats_ready,
            "fee_structs_ready": fee_structs_ready,
            "students_ready": students_ready,
            "enrollment_ready": enrollment_ready,
            "structural_ready": depts_ready and forms_ready,
            "temporal_ready": year_ready and term_ready,
            "curriculum_ready": subjects_ready,
        }

        # Calculate score based on atomic pillars
        atomic_keys = [
            "id_ready",
            "contact_ready",
            "year_ready",
            "term_ready",
            "depts_ready",
            "forms_ready",
            "subjects_ready",
            "staff_ready",
            "grading_ready",
            "fee_structs_ready",
            "students_ready",
        ]
        score = int(sum(roadmap[k] for k in atomic_keys) / len(atomic_keys) * 100)

        # Add convenience aggregate keys for sequence grouping
        roadmap.update(
            {
                "identity_ready": id_ready and logo_ready and contact_ready,
                "population_ready": enrollment_ready,
            }
        )

        # 5. Rollover Specific Intelligence
        # Find students from the PREVIOUS year who need decisions
        last_year = (
            AcademicYear.objects.filter(school=school, is_active=False)
            .order_by("-year")
            .first()
        )
        pending_promotions = 0
        if last_year:
            enrolled_last_year = StudentEnrollment.objects.filter(
                academic_year=last_year, is_current=False
            ).values_list("student_id", flat=True)
            decided_ids = PromotionDecision.objects.filter(
                from_enrollment__academic_year=last_year
            ).values_list("student_id", flat=True)
            pending_promotions = len(set(enrolled_last_year) - set(decided_ids))

        # Financial Arrears Summary (Finance module disabled)
        unsettled_arrears = 0

        # 6. Suggested Tasks (Strategic Core)
        tasks = []
        if not term_ready:
            tasks.append(
                {
                    "id": "setup_calendar",
                    "label": "Configure Academic Calendar",
                    "path": "/admin/academics?tab=calendar",
                }
            )
        if pending_promotions > 0:
            tasks.append(
                {
                    "id": "promote_students",
                    "label": f"Promote {pending_promotions} Students",
                    "path": "/admin/lifecycle?tab=promotions",
                }
            )
        if not fee_structs_ready:
            tasks.append(
                {
                    "id": "setup_fees",
                    "label": "Define New Fee Structures",
                    "path": "/admin/finance?tab=setup",
                }
            )
        if unsettled_arrears < 0:
            tasks.append(
                {
                    "id": "carry_arrears",
                    "label": "Perform Financial Rollover",
                    "path": "/admin/finance?tab=rollover",
                }
            )

        unsubmitted_teachers_count = 0
        total_unrecorded_grades = 0

        if active_term:

            # Get all subject assignments to teachers for this term
            assignments = SubjectAssignment.objects.filter(school=school, term=active_term)
            
            # Get current enrollments
            enrollments = StudentEnrollment.objects.filter(
                school=school, 
                academic_year=active_term.year, 
                is_current=True
            )
            
            unsubmitted_teachers = set()
            for assignment in assignments:
                form_students = enrollments.filter(form=assignment.form)
                student_count = form_students.count()
                if student_count == 0:
                    continue
                
                # Get existing COMPLETE grades
                complete_grades_count = GradeResult.objects.filter(
                    school=school,
                    term=active_term,
                    subject=assignment.subject,
                    student__in=[e.student_id for e in form_students],
                    entry_status='COMPLETE'
                ).count()
                
                unrecorded_in_assignment = student_count - complete_grades_count
                if unrecorded_in_assignment > 0:
                    total_unrecorded_grades += unrecorded_in_assignment
                    unsubmitted_teachers.add(assignment.teacher_id)
            
            unsubmitted_teachers_count = len(unsubmitted_teachers)

        # Build attendance_today metrics
        today = timezone.localdate()
        from attendance.models import ClassAttendanceSession, StudentAttendanceRecord
        from students.models import StudentSMSLog
        
        forms_submitted = ClassAttendanceSession.objects.filter(
            school=school, 
            calendar_day__date=today, 
            is_submitted=True
        ).count()
        
        today_records = StudentAttendanceRecord.objects.filter(
            school=school, 
            session__calendar_day__date=today, 
            is_current=True
        )
        present_count = today_records.filter(attendance_status='PRESENT').count()
        absent_count = today_records.filter(attendance_status='ABSENT').count()
        late_count = today_records.filter(attendance_status='LATE').count()
        
        # Calculate pending notifications (Absent & Late) where no SMS log exists for today
        pending_records = today_records.filter(attendance_status__in=['ABSENT', 'LATE'])
        # Find students who already received an SMS for ATTENDANCE today
        notified_student_ids = StudentSMSLog.objects.filter(
            student__school=school,
            category=StudentSMSLog.Category.ATTENDANCE,
            sent_at__date=today
        ).values_list('student_id', flat=True)
        
        pending_notifications = pending_records.exclude(student_id__in=notified_student_ids).count()

        attendance_today = {
            "date": today.isoformat(),
            "total_forms": count_forms,
            "forms_submitted": forms_submitted,
            "present": present_count,
            "absent": absent_count,
            "late": late_count,
            "pending_notifications": pending_notifications
        }

        dashboard_data = {
            "role": "ADMIN",
            "readiness_score": score,
            "active_year": active_year.year if active_year else None,
            "active_term": active_term.get_term_display() if active_term else None,
            "counts": {
                "total_students": count_students,
                "total_teachers": count_teachers,
                "total_enrollments": count_enrollments,
                "total_forms": count_forms,
                "pending_promotions": pending_promotions,
                "unsettled_arrears": float(abs(unsettled_arrears)),
                "unsubmitted_teachers": unsubmitted_teachers_count,
                "unrecorded_grades": total_unrecorded_grades,
            },
            "roadmap": roadmap,
            "tasks": tasks,
            "loading": False,
            "attendance_today": attendance_today,
        }

        return Response(dashboard_data)


# --- Teacher Portal API Views ---



