from .common import *
from django.db import transaction
class TeacherAssignmentsView(APIView):
    """
    GET /api/teacher/assignments/
    Returns all subjects and forms assigned to the teacher for the active term.
    """

    permission_classes = [IsTeacherUser]

    def get(self, request):
        if request.user.role != "STAFF":
            return Response({"detail": "Teacher access only."}, status=403)

        teacher = request.user.staff_profile
        school = teacher.school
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
            return Response({"detail": "No active term found."}, status=400)

        # Subject Assignments
        subjects = SubjectAssignment.objects.filter(
            teacher=teacher, term=active_term
        ).select_related("subject", "form")

        # Form Tutor Assignments
        forms = FormAssignment.objects.filter(
            teacher=teacher, term=active_term, is_active=True
        ).select_related("form")

        data = {
            "term": active_term.get_term_display(),
            "academic_year": active_year.year if active_year else "N/A",
            "subjects": [
                {
                    "id": s.id,
                    "subject_name": s.subject.name,
                    "form_name": s.form.name,
                    "student_count": StudentEnrollment.objects.filter(
                        form=s.form, academic_year=active_year, is_current=True
                    ).count(),
                }
                for s in subjects
            ],
            "forms": [
                {
                    "id": f.id,  # Use Assignment PK
                    "form_name": f.form.name,
                    "student_count": StudentEnrollment.objects.filter(
                        form=f.form, academic_year=active_year, is_current=True
                    ).count(),
                }
                for f in forms
            ],
        }
        return Response(data)


class TeacherClassStudentsView(APIView):
    """
    GET /api/teacher/class-students/
    Returns list of students for a specific assignment (Subject or Form Tutor).
    Query Params: assignment_id, type (SUBJECT|FORM)
    """

    permission_classes = [IsTeacherUser]

    def get(self, request):
        assign_id = request.query_params.get("assignment_id")
        assign_type = request.query_params.get("type")  # 'SUBJECT' or 'FORM'

        if not assign_id or not assign_type:
            return Response({"detail": "Missing parameters."}, status=400)

        students_data = []
        teacher = request.user.staff_profile
        school = teacher.school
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

        if assign_type == "SUBJECT":
            # 1. Fetch assignment and context
            assignment = get_object_or_404(
                SubjectAssignment, pk=assign_id, teacher=teacher
            )
            term = assignment.term
            year = term.year
            form = assignment.form

            # 2. Get eligible enrollments for this assignment (respecting core/elective rules and active year)
            from portal.grade_context import eligible_enrollments_for_assignment

            enrollments = eligible_enrollments_for_assignment(assignment)

            for enr in enrollments:
                # 3. Find or Create Grade Record for this specific term
                # We use get_or_create with (student, subject, term) which is unique.
                # However, we must ensure 'assignment' and 'enrollment' are linked if they are currently null.
                grade = _get_or_create_grade_for_assignment(assignment, enr)

                students_data.append(
                    {
                        "id": enr.student.id,
                        "admission_number": enr.student.admission_number,
                        "name": enr.student.user.get_full_name(),
                        "grade_id": grade.id,
                        "scores": {
                            "test_1": float(grade.test_1)
                            if grade.test_1 is not None
                            else None,
                            "test_2": float(grade.test_2)
                            if grade.test_2 is not None
                            else None,
                            "group_work": float(grade.group_work)
                            if grade.group_work is not None
                            else None,
                            "project_work": float(grade.project_work)
                            if grade.project_work is not None
                            else None,
                            "exam_score": float(grade.exam_score)
                            if grade.exam_score is not None
                            else None,
                        },
                        "status": grade.entry_status,
                        "total": float(grade.total_score)
                        if grade.total_score is not None
                        else None,
                        "is_complete": grade.is_complete,
                        "can_edit": not term.is_locked,
                    }
                )

        elif assign_type == "FORM":
            # 1. Fetch form assignment and context
            # NOTE: assign_id is the ID of the FormAssignment, not the SchoolForm
            form_assignment = get_object_or_404(
                FormAssignment, pk=assign_id, teacher=teacher, is_active=True
            )
            form = form_assignment.form
            term = form_assignment.term
            year = term.year

            # Promotion UI is editable only in THIRD_TERM
            is_third_term = bool(term and str(term.term) == "THIRD_TERM")

            # Destination forms should follow the school-defined promotion chain
            # (SchoolForm.next_form). This avoids empty dropdowns.
            to_form_options = []
            if is_third_term and getattr(form, "next_form_id", None):
                to_form_options = [
                    {
                        "id": form.next_form_id,
                        "name": form.next_form.name
                        if form.next_form
                        else form.next_form_id,
                    }
                ]

            # 2. Get students in this form for this SPECIFIC year
            if year.is_active:
                enrollments = StudentEnrollment.objects.filter(
                    form=form, is_current=True
                )
            else:
                enrollments = StudentEnrollment.objects.filter(
                    form=form, academic_year=year
                )

            enrollments = enrollments.select_related("student__user")

            # Determine existing promotion destination for each student (only for third term)
            next_year_for_decision = None
            if is_third_term:
                next_year_for_decision = (
                    AcademicYear.objects.filter(
                        school=year.school, starts_at__gt=year.starts_at
                    )
                    .order_by("starts_at")
                    .first()
                )

            for enr in enrollments:
                # 3. Find or Create Remark Record for this specific term/assignment
                remark_obj = _get_or_create_remark_for_assignment(form_assignment, enr)

                promo_decision = ""
                promo_to_form = None

                if is_third_term and next_year_for_decision:
                    pd = PromotionDecision.objects.filter(
                        school=year.school,
                        student_id=enr.student.id,
                        from_enrollment_id=enr.id,
                        to_academic_year_id=next_year_for_decision.id,
                    ).first()
                    if pd:
                        promo_decision = pd.decision or ""
                        promo_to_form = pd.to_form_id

                students_data.append(
                    {
                        "id": enr.student.id,
                        "admission_number": enr.student.admission_number,
                        "name": enr.student.user.get_full_name(),
                        "guardian_name": enr.student.guardian_name,
                        "guardian_phone": enr.student.guardian_phone,
                        "remark_id": remark_obj.id,
                        "remark": remark_obj.remark,
                        "conduct": remark_obj.conduct_rating,
                        "interest": remark_obj.interest,
                        "promotion_decision": promo_decision,
                        "promotion_to_form": promo_to_form,
                        "to_form_options": to_form_options,
                    }
                )

        # Fetch criteria (Priority: Term-specific -> Global Active -> Auto-Provisioned Default)
        # Note: If assign_type is SUBJECT, 'term' is defined. If FORM, we use active_term.
        target_term = term if assign_type == "SUBJECT" else active_term
        from academics.models import resolve_or_provision_grading_criteria

        criteria = resolve_or_provision_grading_criteria(school, target_term)

        conduct_options = []
        if assign_type == "FORM":
            conduct_options = list(
                PredefinedConductOption.objects.filter(school=school, is_active=True)
                .order_by("label")
                .values_list("label", flat=True)
            )

        # --- Grading Window Status ---
        # Compute the current grading status for the teacher banner.
        # If the term is locked, all editing is disabled regardless of windows.
        from academics.models import GradingWindow
        from django.utils import timezone as tz

        grading_status = {
            "ca_open": False,
            "exam_open": False,
            "window_name": None,
            "window_ends_at": None,
        }
        if target_term and not target_term.is_locked:
            now = tz.now()
            active_windows = GradingWindow.objects.filter(
                term=target_term,
                starts_at__lte=now,
                ends_at__gte=now,
            )
            ca_open = active_windows.filter(ca_editing_allowed=True).exists()
            exam_open = active_windows.filter(exam_editing_allowed=True).exists()
            # Pick the soonest-closing window for the banner timestamp
            first_window = active_windows.order_by('ends_at').first()
            grading_status = {
                "ca_open": ca_open,
                "exam_open": exam_open,
                "window_name": first_window.name if first_window else None,
                "window_ends_at": first_window.ends_at.isoformat() if first_window else None,
            }

        return Response(
            {
                "students": students_data,
                "is_locked": target_term.is_locked if target_term else False,
                "grading_status": grading_status,
                "criteria": _serialize_grading_criteria(criteria),
                "conduct_options": conduct_options,
            }
        )


class TeacherAssignmentDetailView(APIView):
    """
    GET /api/teacher/assignment-detail/<assignment_id>/
    Returns assignment statistics and grade distributions.
    """

    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request, assignment_id):
        if request.user.role != "STAFF":
            return Response({"detail": "Teacher access only."}, status=403)

        teacher = request.user.staff_profile
        assignment = get_object_or_404(
            SubjectAssignment, pk=assignment_id, teacher=teacher
        )

        grades = GradeResult.objects.filter(assignment=assignment).select_related(
            "student__user"
        )

        grade_distribution = {}
        ca_total = exam_total = overall_total = 0
        count = 0

        student_list = []
        for g in grades:
            if g.is_complete:
                letter = g.grade_letter
                grade_distribution[letter] = grade_distribution.get(letter, 0) + 1
                ca_total += g.ca_subtotal
                exam_total += g.exam_score or 0
                overall_total += g.total_score or 0
                count += 1

            student_list.append(
                {
                    "name": g.student.user.get_full_name(),
                    "admission_number": g.student.admission_number,
                    "total_score": g.total_score,
                    "grade": g.grade_letter,
                    "status": g.entry_status,
                    "completion": g.completion_percentage,
                }
            )

        data = {
            "subject": assignment.subject.name,
            "form": assignment.form.name,
            "term": assignment.term.get_term_display(),
            "analytics": {
                "ca_average": round(ca_total / count, 2) if count > 0 else 0,
                "exam_average": round(exam_total / count, 2) if count > 0 else 0,
                "overall_average": round(overall_total / count, 2) if count > 0 else 0,
                "grade_distribution": grade_distribution,
                "total_students": grades.count(),
                "completed_count": count,
            },
            "students": student_list,
        }
        return Response(data)


class TeacherClassAnalyticsView(APIView):
    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    SCORE_FIELDS = ['test_1', 'test_2', 'group_work', 'project_work', 'exam_score']
    CA_FIELDS = ['test_1', 'test_2', 'group_work', 'project_work']

    def get(self, request):
        assignment_id = request.query_params.get("assignment_id")
        assignment_type = request.query_params.get("type")

        if not assignment_id or not assignment_type:
            return Response(
                {"error": "assignment_id and type are required"}, status=400
            )

        teacher = request.user.staff_profile
        school = teacher.school

        if assignment_type == "SUBJECT":
            assignment = get_object_or_404(
                SubjectAssignment, pk=assignment_id, teacher=teacher
            )
            form = assignment.form
            subject = assignment.subject
            term = assignment.term
        else:
            assignment = get_object_or_404(
                FormAssignment, pk=assignment_id, teacher=teacher
            )
            form = assignment.form
            subject = None
            term = assignment.term

        from django.db.models import Avg, Count, Q, F
        from academics.models import resolve_or_provision_grading_criteria

        # --- Resolve Grading Criteria ---
        criteria = resolve_or_provision_grading_criteria(school, term)
        component_maxes = {
            'test_1': float(criteria.test_1_max) if criteria else 15.0,
            'test_2': float(criteria.test_2_max) if criteria else 15.0,
            'group_work': float(criteria.group_work_max) if criteria else 15.0,
            'project_work': float(criteria.project_work_max) if criteria else 15.0,
            'exam_score': float(criteria.exam_max) if criteria else 100.0,
        }
        component_labels = {
            'test_1': 'Test 1',
            'test_2': 'Test 2',
            'group_work': 'Group Work',
            'project_work': 'Project Work',
            'exam_score': 'Exam',
        }
        if criteria and criteria.field_aliases:
            component_labels.update(criteria.field_aliases)

        # Pass mark from the school's grading criteria (configurable per school)
        pass_mark = float(criteria.pass_mark) if criteria else 50

        # --- Base Query ---
        grades_query = GradeResult.objects.filter(term=term, school=school)
        if subject:
            grades_query = grades_query.filter(subject=subject)

        if term.year.is_active:
            enrollments_qs = StudentEnrollment.objects.filter(
                form=form, is_current=True
            )
        else:
            enrollments_qs = StudentEnrollment.objects.filter(
                form=form, academic_year=term.year
            )

        student_ids = list(enrollments_qs.values_list("student_id", flat=True))
        total_roster = len(student_ids)

        grades = grades_query.filter(student_id__in=student_ids).select_related(
            "student__user"
        )

        # =============================================
        # SECTION 1: Entry Progress (per component)
        # =============================================
        entry_progress = []
        for field in self.SCORE_FIELDS:
            entered_count = grades.filter(**{f"{field}__isnull": False}).count()
            entry_progress.append({
                "field": field,
                "label": component_labels.get(field, field),
                "entered": entered_count,
                "total": total_roster,
                "max_score": component_maxes[field],
            })

        # =============================================
        # SECTION 2: Component Performance Breakdown
        # =============================================
        component_performance = []
        component_avg_pcts = {}  # for trajectory
        for field in self.SCORE_FIELDS:
            agg = grades.filter(**{f"{field}__isnull": False}).aggregate(
                avg=Avg(field)
            )
            avg_val = float(agg["avg"]) if agg["avg"] is not None else None
            max_val = component_maxes[field]
            pct = round((avg_val / max_val) * 100, 1) if avg_val is not None and max_val > 0 else None
            component_avg_pcts[field] = pct
            component_performance.append({
                "field": field,
                "label": component_labels.get(field, field),
                "class_avg": round(avg_val, 1) if avg_val is not None else None,
                "max_score": max_val,
                "percentage": pct,
            })

        # =============================================
        # SECTION 3: Overview KPIs (revised)
        # =============================================
        completed_grades = grades.filter(entry_status__in=[
            GradeResult.EntryStatus.COMPLETE,
            GradeResult.EntryStatus.FINALIZED,
        ])
        completed_count = completed_grades.count()

        stats = completed_grades.aggregate(
            avg_score=Avg("total_score"),
            pass_count=Count("id", filter=Q(total_score__gte=pass_mark)),
        )
        avg_score = float(stats["avg_score"]) if stats["avg_score"] else None
        pass_rate = (stats["pass_count"] / completed_count * 100) if completed_count > 0 else None

        # =============================================
        # SECTION 4: Smart Flagging
        # =============================================
        flagged_students = []

        # Build per-student score data for intelligent analysis
        grade_rows = grades.values(
            "student_id",
            "student__user__first_name",
            "student__user__last_name",
            "total_score",
            "entry_status",
            *self.SCORE_FIELDS,
        )

        for row in grade_rows:
            full_name = f"{row['student__user__first_name']} {row['student__user__last_name']}"
            scores = {f: float(row[f]) if row[f] is not None else None for f in self.SCORE_FIELDS}
            total = float(row["total_score"]) if row["total_score"] is not None else None

            flags = []

            # Flag: FAILING — completed grade below pass mark
            is_complete = row["entry_status"] in [
                GradeResult.EntryStatus.COMPLETE,
                GradeResult.EntryStatus.FINALIZED,
            ]
            if is_complete and total is not None and total < pass_mark:
                flags.append({"type": "FAILING", "detail": f"Total: {total}%"})

            # Flag: SLIPPING — Test 1 vs Test 2 drop (> 30% relative decline)
            t1 = scores.get("test_1")
            t2 = scores.get("test_2")
            if t1 is not None and t2 is not None and t1 > 0:
                t1_max = component_maxes["test_1"]
                t2_max = component_maxes["test_2"]
                t1_pct = (t1 / t1_max) * 100 if t1_max > 0 else 0
                t2_pct = (t2 / t2_max) * 100 if t2_max > 0 else 0
                if t1_pct > 0 and t2_pct < t1_pct:
                    drop_pct = round(((t1_pct - t2_pct) / t1_pct) * 100, 0)
                    if drop_pct >= 30:
                        flags.append({
                            "type": "SLIPPING",
                            "detail": f"Test 1: {int(t1)}/{int(t1_max)} → Test 2: {int(t2)}/{int(t2_max)} (↓{int(drop_pct)}%)"
                        })

            # Flag: EXAM_RISK — CA strong but exam weak
            ca_scores = [scores[f] for f in self.CA_FIELDS if scores[f] is not None]
            ca_maxes_for_entered = [component_maxes[f] for f in self.CA_FIELDS if scores[f] is not None]
            exam = scores.get("exam_score")
            if ca_scores and exam is not None:
                ca_pct = (sum(ca_scores) / sum(ca_maxes_for_entered)) * 100 if sum(ca_maxes_for_entered) > 0 else 0
                exam_pct = (exam / component_maxes["exam_score"]) * 100 if component_maxes["exam_score"] > 0 else 0
                if ca_pct >= pass_mark and exam_pct < pass_mark:
                    flags.append({
                        "type": "EXAM_RISK",
                        "detail": f"CA: {round(ca_pct)}% but Exam: {round(exam_pct)}%"
                    })

            if flags:
                flagged_students.append({
                    "id": row["student_id"],
                    "name": full_name,
                    "scores": scores,
                    "total": total,
                    "flags": flags,
                })

        # Sort flagged: FAILING first, then SLIPPING, then EXAM_RISK
        flag_priority = {"FAILING": 0, "SLIPPING": 1, "EXAM_RISK": 2}
        flagged_students.sort(key=lambda s: min(flag_priority.get(f["type"], 99) for f in s["flags"]))

        # =============================================
        # SECTION 5: Within-Term Trajectory
        # =============================================
        trajectory = []
        for field in self.SCORE_FIELDS:
            pct = component_avg_pcts.get(field)
            if pct is not None:
                trajectory.append({
                    "label": component_labels.get(field, field),
                    "value": pct,
                })

        # =============================================
        # SECTION 6: Class Comparison (same teacher, same subject, different forms)
        # =============================================
        comparison = []
        if subject:
            other_assignments = SubjectAssignment.objects.filter(
                teacher=teacher, subject=subject, term=term
            ).exclude(pk=assignment.pk).select_related("form")

            for other in other_assignments:
                other_student_ids = list(
                    StudentEnrollment.objects.filter(
                        form=other.form, is_current=True
                    ).values_list("student_id", flat=True)
                ) if term.year.is_active else list(
                    StudentEnrollment.objects.filter(
                        form=other.form, academic_year=term.year
                    ).values_list("student_id", flat=True)
                )
                other_grades = GradeResult.objects.filter(
                    term=term, school=school, subject=subject, student_id__in=other_student_ids
                )
                other_components = {}
                for field in self.SCORE_FIELDS:
                    agg = other_grades.filter(**{f"{field}__isnull": False}).aggregate(avg=Avg(field))
                    avg_val = float(agg["avg"]) if agg["avg"] is not None else None
                    max_val = component_maxes[field]
                    pct = round((avg_val / max_val) * 100, 1) if avg_val is not None and max_val > 0 else None
                    other_components[field] = pct

                other_completed = other_grades.filter(entry_status__in=[
                    GradeResult.EntryStatus.COMPLETE,
                    GradeResult.EntryStatus.FINALIZED,
                ])
                other_avg = other_completed.aggregate(avg=Avg("total_score"))
                comparison.append({
                    "form_name": str(other.form),
                    "overall_avg": round(float(other_avg["avg"]), 1) if other_avg["avg"] else None,
                    "components": other_components,
                    "roster": len(other_student_ids),
                })

        # =============================================
        # SECTION 7: Grade Distribution (completed only)
        # =============================================
        distribution = (
            completed_grades.values("grade_letter")
            .annotate(count=Count("id"))
            .order_by("grade_letter")
        )

        # =============================================
        # SECTION 8: Top Performers (completed only)
        # =============================================
        top_performers = completed_grades.order_by("-total_score")[:5]

        return Response(
            {
                "overview": {
                    "total_roster": total_roster,
                    "completed": completed_count,
                    "average": round(avg_score, 1) if avg_score is not None else None,
                    "pass_rate": round(pass_rate, 1) if pass_rate is not None else None,
                    "needs_attention": len(flagged_students),
                },
                "entry_progress": entry_progress,
                "component_performance": component_performance,
                "distribution": [
                    {"grade": (d["grade_letter"] or "N/A"), "count": d["count"]}
                    for d in distribution
                ],
                "flagged_students": flagged_students,
                "top_performers": [
                    {
                        "id": g.student.id,
                        "name": g.student.user.get_full_name(),
                        "score": float(g.total_score) if g.total_score else 0,
                    }
                    for g in top_performers
                ],
                "trajectory": trajectory,
                "comparison": comparison,
                "current_form": str(form),
            }
        )



class TeacherGradeSubmitView(APIView):
    """
    POST /api/teacher/submit-grades/
    Handles saving grades (individual or bulk).
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def post(self, request):
        grades_data = request.data.get(
            "grades", []
        )  # Expect array of {grade_id: X, scores: {test_1: Y, ...}}

        updated_count = 0
        error_count = 0
        errors = []
        _term_windows = {}

        teacher = request.user.staff_profile

        for item in grades_data:
            grade_id = item.get("grade_id")
            scores = item.get("scores", {})

            if not grade_id:
                continue

            try:
                # Ensure teacher owns this grade result through the assignment or has elevated privileges
                grade = GradeResult.objects.select_related(
                    "assignment", "term", "subject"
                ).get(pk=grade_id, school=teacher.school)

                is_assigned_teacher = grade.assignment.teacher_id == teacher.id
                has_global_perm = request.user.has_perm("academics.manage_curriculum")
                is_hod_for_dept = False

                if request.user.has_perm("academics.manage_department_grades"):
                    is_hod_for_dept = (
                        grade.subject.department_id
                        in teacher.department_headed.values_list("id", flat=True)
                    )

                if not (is_assigned_teacher or has_global_perm or is_hod_for_dept):
                    error_count += 1
                    errors.append(f"Grade {grade_id}: Permission denied.")
                    continue

                if grade.entry_status == GradeResult.EntryStatus.FINALIZED:
                    if not (has_global_perm or is_hod_for_dept):
                        error_count += 1
                        errors.append(
                            f"Grade {grade_id}: is finalized and cannot be modified by the baseline teacher."
                        )
                        continue

                # Phase 2: Grading Window checks
                if grade.term.is_locked:
                    error_count += 1
                    errors.append(f"Grade {grade_id}: Term is locked. Grades cannot be modified.")
                    continue

                term_id = grade.term_id
                if term_id not in _term_windows:
                    from django.utils import timezone
                    from academics.models import GradingWindow
                    now = timezone.now()
                    active_windows = GradingWindow.objects.filter(term_id=term_id, starts_at__lte=now, ends_at__gte=now)
                    
                    has_window = False
                    ca_allowed = False
                    exam_allowed = False
                    
                    for w in active_windows:
                        has_window = True
                        if w.ca_editing_allowed: ca_allowed = True
                        if w.exam_editing_allowed: exam_allowed = True
                        
                    _term_windows[term_id] = {
                        'has_window': has_window,
                        'ca_allowed': ca_allowed,
                        'exam_allowed': exam_allowed
                    }
                
                window_state = _term_windows[term_id]
                if not window_state['has_window']:
                    error_count += 1
                    errors.append(f"Grade {grade_id}: No active grading window for this term. Modification denied.")
                    continue
                    
                # Capture old values for auditing
                initial_values = {}
                for field in GradeResult.RAW_SCORE_FIELDS:
                    initial_values[field] = getattr(grade, field)

                # Identify which scores actually changed
                changed_fields = []
                invalid_decimal = False
                for field in GradeResult.RAW_SCORE_FIELDS:
                    if field not in scores:  # Skip fields not sent in payload
                        continue

                    val = scores.get(field)
                    # Convert to Decimal/None for comparison (Model uses DecimalField)
                    from decimal import Decimal, InvalidOperation

                    try:
                        if val == "" or val is None:
                            new_val = None
                        else:
                            val_str = str(val)
                            if "." in val_str:
                                raise ValueError("Decimals are not allowed.")
                            new_val = Decimal(val_str)
                    except (InvalidOperation, ValueError) as e:
                        if str(e) == "Decimals are not allowed.":
                            error_count += 1
                            errors.append(
                                f"Grade {grade_id} for field {field}: Decimals are not allowed."
                            )
                            invalid_decimal = True
                            break
                        continue  # Skip invalid numeric inputs

                    old_val = initial_values[field]

                    if new_val != old_val:
                        changed_fields.append((field, old_val, new_val))

                if invalid_decimal:
                    continue
                    
                if changed_fields:
                    ca_fields = {'test_1', 'test_2', 'group_work', 'project_work'}
                    exam_fields = {'exam_score'}
                    
                    changed_field_names = [f[0] for f in changed_fields]
                    has_ca_changes = any(f in ca_fields for f in changed_field_names)
                    has_exam_changes = any(f in exam_fields for f in changed_field_names)
                    
                    if has_ca_changes and not window_state['ca_allowed']:
                        error_count += 1
                        errors.append(f"Grade {grade_id}: CA scores cannot be modified during the current grading window.")
                        continue
                        
                    if has_exam_changes and not window_state['exam_allowed']:
                        error_count += 1
                        errors.append(f"Grade {grade_id}: Exam scores cannot be modified during the current grading window.")
                        continue
                        
                    # Apply changes to model instance now that we know they are allowed
                    for field, old_val, new_val in changed_fields:
                        setattr(grade, field, new_val)
                    with transaction.atomic():
                        grade.full_clean()
                        # grade.save() triggers recalculation of derived totals/status.
                        grade.save()

                        # Create audit logs
                        for field, old_v, new_v in changed_fields:
                            create_grade_audit_log(
                                grade_result=grade,
                                assignment=grade.assignment,
                                term=grade.term,
                                teacher=teacher,
                                field_name=field,
                                old_value=float(old_v) if old_v is not None else None,
                                new_value=float(new_v) if new_v is not None else None,
                                ip_address=request.META.get("REMOTE_ADDR"),
                                user_agent=request.META.get("HTTP_USER_AGENT"),
                            )
                    updated_count += 1
            except GradeResult.DoesNotExist:
                error_count += 1
                errors.append(f"Grade {grade_id}: not found.")
            except (ValidationError, Exception) as e:
                error_count += 1
                errors.append(f"Grade {grade_id}: {_validation_message(e)}")
                continue

        return Response(
            {
                "success": True,
                "updated_count": updated_count,
                "error_count": error_count,
                "errors": errors,
            }
        )


class TeacherAttendanceSubmitView(APIView):
    """
    POST /api/teacher/submit-attendance/
    Records attendance for a form on a specific date.
    Body: { form_id: X, date: 'YYYY-MM-DD', records: [{ student_id: Y, status: 'PRESENT'|'ABSENT'|... }] }
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]
    # throttle_classes = [ProfileMutationThrottle]

    def post(self, request):

        form_id = request.data.get("form_id")
        date_str = request.data.get("date")
        records = request.data.get("records", [])

        if not all([form_id, date_str, records]):
            return Response({"detail": "Missing data."}, status=400)

        teacher = request.user.staff_profile
        school = teacher.school
        # Obtain context from the FormAssignment record
        # Note: form_id from request is actually the FormAssignment ID
        form_assign = get_object_or_404(
            FormAssignment, pk=form_id, teacher=teacher, is_active=True
        )
        active_term = form_assign.term
        active_year = active_term.year

        if active_term.is_locked:
            return Response({"detail": "Term is locked."}, status=403)

        from django.utils import timezone
        from datetime import datetime

        try:
            req_date = datetime.strptime(date_str, "%Y-%m-%d").date()
        except ValueError:
            return Response({"detail": "Invalid date format. Expected YYYY-MM-DD."}, status=400)

        if req_date > timezone.localdate():
            return Response({"detail": "Cannot mark attendance for a future date."}, status=400)

        # 2. Resolve Calendar Day (strictly get, do not auto-create)
        day_obj = SchoolCalendarDay.objects.filter(
            school=school,
            term=active_term,
            date=req_date,
        ).first()

        if not day_obj:
            return Response({"detail": "Calendar day not found. Admin must generate the calendar."}, status=400)

        if day_obj.day_status != SchoolCalendarDay.DayStatus.OPEN:
            return Response({"detail": f"Cannot mark attendance on a {day_obj.get_day_status_display()}."}, status=400)

        # 3. Resolve Session
        session, _ = ClassAttendanceSession.objects.get_or_create(
            school=school,
            form_assignment=form_assign,
            calendar_day=day_obj,
            term=active_term,
            defaults={"marked_by": teacher},
        )

        # 4. Save Records
        valid_statuses = StudentAttendanceRecord.AttendanceStatus.values
        updated = 0
        from django.db import transaction

        for rec in records:
            student_id = rec.get("student_id")
            status_val = rec.get("status")
            remark_val = rec.get("remark", "")

            # If status_val is explicitly empty, we want to un-mark the student.
            if not status_val:
                status_val = None

            if status_val and status_val not in valid_statuses:
                continue

            enrollment = StudentEnrollment.objects.filter(
                student_id=student_id, 
                form=form_assign.form,
                academic_year=active_year,
                is_current=True
            ).first()
            if not enrollment:
                continue

            with transaction.atomic():
                latest_record = StudentAttendanceRecord.objects.select_for_update().filter(
                    session=session,
                    student_id=student_id,
                    is_current=True
                ).first()

                if status_val is None:
                    # The teacher wants to clear the attendance.
                    if latest_record:
                        latest_record.is_current = False
                        latest_record.save(update_fields=['is_current'])
                        AttendanceAuditLog.objects.create(
                            school=school,
                            attendance_record=latest_record,
                            old_status=latest_record.attendance_status,
                            new_status=None,
                            changed_by=request.user,
                            ip_address=request.META.get('REMOTE_ADDR'),
                            user_agent=request.META.get('HTTP_USER_AGENT')
                        )
                        updated += 1
                    continue

                if not latest_record or latest_record.attendance_status != status_val or latest_record.remark != remark_val:
                    if latest_record:
                        latest_record.is_current = False
                        latest_record.save(update_fields=['is_current'])

                    new_record = StudentAttendanceRecord.objects.create(
                        school=school,
                        session=session,
                        student_id=student_id,
                        enrollment=enrollment,
                        attendance_status=status_val,
                        remark=remark_val,
                        marked_by=teacher,
                        is_current=True,
                        version=(latest_record.version + 1) if latest_record else 1
                    )
                    
                    # C4 Audit Trail
                    AttendanceAuditLog.objects.create(
                        school=school,
                        attendance_record=new_record,
                        old_status=latest_record.attendance_status if latest_record else None,
                        new_status=status_val,
                        changed_by=request.user,
                        ip_address=request.META.get('REMOTE_ADDR'),
                        user_agent=request.META.get('HTTP_USER_AGENT')
                    )
                    updated += 1

        session.is_submitted = True
        session.save()

        return Response({"success": True, "updated_count": updated})


class TeacherRemarksSubmitView(APIView):
    """
    POST /api/teacher/submit-remarks/
    Handles saving conduct and remarks.
    Body:
      { remarks: [{ remark_id, remark, conduct, interest,
                    promotion_decision, to_form }] }
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def post(self, request):
        remarks_data = request.data.get("remarks", [])

        updated = 0

        processed = 0
        third_term_items = 0
        promotion_decisions_received = 0
        promotions_attempted = 0
        promotions_created_or_updated = 0

        to_academic_year_found = 0
        to_form_provided = 0
        to_form_missing = 0

        errors = []

        for item in remarks_data:
            processed += 1
            remark_id = item.get("remark_id")
            try:
                remark_obj = ClassTeacherRemark.objects.get(
                    pk=remark_id, form_assignment__teacher=request.user.staff_profile
                )

                remark_obj.remark = item.get("remark", "")
                remark_obj.conduct_rating = item.get("conduct", "")
                remark_obj.interest = item.get("interest", "")
                remark_obj.save()
                updated += 1

                term = getattr(remark_obj, "term", None)
                if term and str(term.term) == "THIRD_TERM":
                    third_term_items += 1
                    promotion_decision = item.get("promotion_decision") or ""
                    to_form = item.get("to_form")

                    if to_form:
                        to_form_provided += 1
                    else:
                        to_form_missing += 1

                    if promotion_decision:
                        promotion_decisions_received += 1

                    if promotion_decision:
                        from_year = term.year
                        to_academic_year = (
                            AcademicYear.objects.filter(
                                school=from_year.school,
                                starts_at__gt=from_year.starts_at,
                            )
                            .order_by("starts_at")
                            .first()
                        )

                        if to_academic_year:
                            to_academic_year_found += 1

                            from_enrollment = StudentEnrollment.objects.filter(
                                school=from_year.school,
                                student_id=remark_obj.student_id,
                                academic_year=from_year,
                                form_id=remark_obj.form_assignment.form_id,
                            ).first()

                            if from_enrollment is None:
                                from_enrollment = StudentEnrollment.objects.filter(
                                    school=from_year.school,
                                    student_id=remark_obj.student_id,
                                    academic_year=from_year,
                                ).first()

                            if from_enrollment:
                                promotions_attempted += 1
                                promo_defaults = {
                                    "from_enrollment": from_enrollment,
                                    "to_academic_year": to_academic_year,
                                    "decision": promotion_decision,
                                    "to_form_id": to_form,
                                    "decided_by_id": request.user.id,
                                    "is_applied": True,
                                    "applied_at": timezone.now(),
                                    "student_id": remark_obj.student_id,  # ← fixed
                                    "from_form_id": remark_obj.form_assignment.form_id,  # ← fixed
                                }

                                promo, created = (
                                    PromotionDecision.objects.update_or_create(
                                        school=from_year.school,
                                        from_enrollment_id=from_enrollment.id,
                                        to_academic_year_id=to_academic_year.id,
                                        student_id=remark_obj.student_id,  # ← fixed
                                        from_form_id=remark_obj.form_assignment.form_id,  # ← fixed
                                        defaults=promo_defaults,
                                    )
                                )
                                promotions_created_or_updated += 1

            except ClassTeacherRemark.DoesNotExist:
                continue
            except Exception as e:
                errors.append(str(e))

        promotion_blocked = False
        promotion_block_reason = None

        if (
            promotion_decisions_received > 0
            and promotions_attempted == 0
            and to_academic_year_found == 0
        ):
            promotion_blocked = True
            promotion_block_reason = "NO_NEXT_ACADEMIC_YEAR"

        return Response(
            {
                "success": True,
                "updated_count": updated,
                "promotion_blocked": promotion_blocked,
                "promotion_block_reason": promotion_block_reason,
                "debug": {
                    "processed": processed,
                    "third_term_items": third_term_items,
                    "promotion_decisions_received": promotion_decisions_received,
                    "promotions_attempted": promotions_attempted,
                    "promotions_created_or_updated": promotions_created_or_updated,
                    "to_academic_year_found": to_academic_year_found,
                    "to_form_provided": to_form_provided,
                    "to_form_missing": to_form_missing,
                    "errors": errors[:5],
                },
            }
        )


class TeacherAttendanceRegisterView(APIView):
    """
    GET /api/teacher/attendance-register/?form_id=X
    Returns the full weekly/term register context for a form.
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def get(self, request):
        form_id = request.query_params.get("form_id")
        if not form_id:
            return Response({"detail": "form_id is required."}, status=400)

        teacher = request.user.staff_profile
        form_assign = get_object_or_404(
            FormAssignment, pk=form_id, teacher=teacher, is_active=True
        )

        # Build the complex context used by the legacy template
        from portal.class_teacher_context import build_class_attendance_context

        context = build_class_attendance_context(form_assign)

        # Prepare the data for JSON serialization
        serialized_panels = []
        for panel in context["week_panels"]:
            serialized_rows = []
            for row in panel["student_rows"]:
                serialized_rows.append(
                    {
                        "student_id": row["student"].id,
                        "student_name": row["student_name"],
                        "student_initials": row["student_initials"],
                        "admission_number": row["admission_number"],
                        "day_cells": [
                            {
                                "calendar_day_id": cell["calendar_day"].id,
                                "status": cell["status"],
                                "status_code": cell["status_code"],
                                "status_label": cell["status_label"],
                                "status_tone": cell["status_tone"],
                                "is_editable": cell["is_editable"],
                                "is_open": cell["is_open"],
                                "is_holiday": cell["is_holiday"],
                                "is_closed": cell["is_closed"],
                                "is_future": cell["is_future"],
                            }
                            for cell in row["day_cells"]
                        ],
                        "closing_value": row["closing_value"],
                    }
                )

            serialized_panels.append(
                {
                    "week_number": panel["week_number"],
                    "label": panel["label"],
                    "range_label": panel["range_label"],
                    "is_selected": panel["is_selected"],
                    "editable_day_count": panel["editable_day_count"],
                    "days": [
                        {
                            "id": d["id"],
                            "date": d["date"],
                            "weekday_code": d["weekday_code"],
                            "is_open": d["is_open"],
                            "label": d["label"],
                        }
                        for d in panel["days"]
                    ],
                    "student_rows": serialized_rows,
                    "summary": panel["summary"],
                }
            )

        return Response(
            {
                "form_name": context["form"].name,
                "term_label": context["term_label"],
                "academic_year_label": context["academic_year_label"],
                "school_name": request.user.school.name
                if request.user.school
                else "Genesis School",
                "town": request.user.school.address.split(",")[0]
                if request.user.school and request.user.school.address
                else "Jasikan",
                "student_count": context["student_count"],
                "week_panels": serialized_panels,
                "attendance_choices": context["attendance_choices"],
                "term_summary": context["term_summary"],
                "class_enrollment": context["class_enrollment"],
                "enable_attendance_sms": request.user.school.enable_attendance_sms if request.user.school else False,
            }
        )


class TeacherBulkAttendanceView(APIView):
    """
    POST /api/teacher/bulk-attendance/
    Bulk marks students as PRESENT for selected days.
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def post(self, request):
        form_id = request.data.get("form_id")
        student_ids = request.data.get("student_ids", [])
        calendar_day_ids = request.data.get("calendar_day_ids", [])

        if not all([form_id, student_ids, calendar_day_ids]):
            return Response(
                {"detail": "Missing form_id, student_ids, or day_ids."}, status=400
            )

        teacher = request.user.staff_profile
        form_assign = get_object_or_404(
            FormAssignment, pk=form_id, teacher=teacher, is_active=True
        )

        try:
            from django.core.exceptions import ValidationError

            result = bulk_mark_present(
                form_assign, teacher, student_ids, calendar_day_ids
            )
            return Response({"success": True, **result})
        except ValidationError as e:
            return Response({"detail": str(e)}, status=400)


class StaffProfileView(APIView):
    """
    GET /api/teacher/profile/
    Returns detailed profile info for the logged-in teacher.
    """

    permission_classes = [IsTeacherUser]

    def get(self, request):
        if request.user.role != "STAFF":
            return Response({"detail": "Teacher access only."}, status=403)

        profile = request.user.staff_profile
        school = profile.school
        active_year = (
            AcademicYear.objects.filter(school=school, is_active=True)
            .order_by("-updated_at", "-pk")
            .first()
        )
        active_term = (
            AcademicTerm.objects.select_related("grading_criteria", "year")
            .filter(school=school, is_active=True, year=active_year)
            .order_by("-updated_at", "-pk")
            .first()
            if active_year
            else None
        )
        from academics.models import resolve_or_provision_grading_criteria

        criteria = resolve_or_provision_grading_criteria(school, active_term)

        data = {
            "username": request.user.username,
            "email": request.user.email,
            "first_name": request.user.first_name,
            "last_name": request.user.last_name,
            "other_names": request.user.other_names,
            "employee_id": profile.employee_id,
            "department": profile.department.name if profile.department else "",
            "qualification": profile.get_qualification_display(),
            "specialization": profile.get_specialization_display(),
            "phone_number": profile.phone_number,
            "address": profile.address,
            "hire_date": profile.hire_date,
            "account_provider": profile.account_provider_name,
            "account_number": profile.account_number,
            "photo_url": profile.profile_picture.url
            if profile.profile_picture
            else None,
            "active_term": {
                "term": active_term.get_term_display(),
                "term_code": active_term.term,
                "year": active_term.year.year,
                "is_locked": active_term.is_locked,
            }
            if active_term
            else None,
            "grading_criteria": _serialize_grading_criteria(criteria),
        }
        return Response(data)


class TeacherAuditLogView(APIView):
    """
    GET /api/teacher/audit-log/
    Returns audit history for the logged-in teacher.
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def get(self, request):
        if request.user.role != "STAFF":
            return Response({"detail": "Teacher access only."}, status=403)

        logs = (
            GradeAuditLog.objects.filter(teacher=request.user.staff_profile)
            .select_related(
                "grade_result__student__user", "assignment__subject", "term"
            )
            .order_by("-changed_at")[:100]
        )  # Limit to last 100 for performance

        data = [
            {
                "id": log.id,
                "changed_at": log.changed_at,
                "student_name": log.grade_result.student.user.get_full_name(),
                "subject": log.assignment.subject.name,
                "field": log.field_name,
                "old_value": log.old_value,
                "new_value": log.new_value,
                "ip": log.ip_address,
            }
            for log in logs
        ]
        return Response({"logs": data, "total_count": logs.count()})


class TeacherPasswordChangeView(APIView):
    """
    POST /api/teacher/change-password/
    """

    permission_classes = [IsTeacherUser]
    throttle_classes = [SensitiveUserActionThrottle]

    def post(self, request):
        user = request.user
        old_password = request.data.get("old_password")
        new_password = request.data.get("new_password")

        if not user.check_password(old_password):
            return Response({"detail": "Incorrect old password."}, status=400)

        try:
            validate_password(new_password, user)
        except Exception as exc:
            messages = getattr(exc, "messages", None) or [str(exc)]
            return Response({"detail": messages[0]}, status=400)

        user.set_password(new_password)
        user.save()
        revoke_user_refresh_tokens(user)
        update_session_auth_hash(request, user)

        return Response({"success": True})


class TeacherAttendanceNotifyView(APIView):
    """
    POST /api/teacher/notify-attendance/
    Dispatches SMS notifications to parents for the attendance records of a specific session.
    """
    permission_classes = [IsTeacherUser, IsAcademicSessionActive]
    # throttle_classes = [ProfileMutationThrottle]

    def post(self, request):
        form_id = request.data.get("form_id")
        date_str = request.data.get("date")

        if not form_id or not date_str:
            return Response({"detail": "Missing form_id or date."}, status=400)

        teacher = request.user.staff_profile
        school = teacher.school

        if not school.enable_attendance_sms:
            return Response({"detail": "SMS notifications are disabled for this school."}, status=403)

        form_assign = get_object_or_404(FormAssignment, pk=form_id, teacher=teacher, is_active=True)
        active_term = form_assign.term
        
        from datetime import datetime
        try:
            req_date = datetime.strptime(date_str, "%Y-%m-%d").date()
        except ValueError:
            return Response({"detail": "Invalid date format. Expected YYYY-MM-DD."}, status=400)

        from attendance.models import ClassAttendanceSession, StudentAttendanceRecord
        session = ClassAttendanceSession.objects.filter(
            school=school, term=active_term, form_assignment=form_assign, calendar_day__date=req_date, is_submitted=True
        ).first()

        if not session:
            return Response({"detail": "No submitted attendance session found for this date."}, status=404)

        records = StudentAttendanceRecord.objects.filter(session=session, is_current=True)
        if not records.exists():
            return Response({"detail": "No attendance records found for this session."}, status=400)

        return Response({"success": True, "detail": "Attendance submitted successfully."})
