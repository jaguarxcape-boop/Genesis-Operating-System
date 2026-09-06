from .common import *
from django.db import transaction
from portal.services.ai_service import AIService
from portal.services.grade_analytics_service import GradeAnalyticsService
from ..models import TeacherAnalyticsAICache
import json
import hashlib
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



class TeacherClassAnalyticsAIView(APIView):
    """Return qualitative interpretation of server-calculated class analytics."""

    permission_classes = [IsTeacherUser, IsAcademicSessionActive, HasSubscriptionFeature('ai_analytics')]

    def post(self, request):
        assignment_id = request.data.get('assignment_id')
        assignment_type = str(request.data.get('type') or '').upper()
        if not assignment_id or assignment_type not in {'SUBJECT', 'FORM'}:
            return Response(
                {'detail': 'assignment_id and type (SUBJECT or FORM) are required.'},
                status=400,
            )

        teacher = request.user.staff_profile
        assignment_model = SubjectAssignment if assignment_type == 'SUBJECT' else FormAssignment
        assignment = get_object_or_404(
            assignment_model,
            pk=assignment_id,
            teacher=teacher,
            **({'is_active': True} if assignment_type == 'FORM' else {}),
        )
        school = assignment.school
        context = GradeAnalyticsService.build_context(assignment)
        tone = str(request.data.get('tone', 'PROFESSIONAL')).upper()
        fingerprint = hashlib.sha256(
            json.dumps(
                {'context': context, 'tone': tone},
                sort_keys=True,
                separators=(',', ':'),
                ensure_ascii=True,
            ).encode('utf-8')
        ).hexdigest()
        cached_result = TeacherAnalyticsAICache.objects.filter(
            school=school,
            assignment_id=assignment.pk,
            assignment_type=assignment_type,
            tone=tone,
            input_fingerprint=fingerprint,
        ).first()
        if cached_result:
            return Response({
                'analysis': cached_result.analysis,
                'cached': True,
                'message': 'No grade or analytics data has changed. Showing the latest saved AI analysis.',
                'metadata': cached_result.metadata,
            })

        prompt = self._build_prompt(context, tone)
        parsed, error, provider = AIService.generate_chat_json(
            prompt=prompt,
            system_message=(
                'You are an educational data analyst assisting a classroom teacher. '
                'Use only the verified data provided. Return one JSON object matching the requested schema.'
            ),
            temperature=0.2,
        )
        if error:
            return Response({'detail': 'AI service could not generate the analysis.'}, status=502)
        analysis = self._validate_analysis(parsed)
        if analysis is None:
            return Response({'detail': 'AI service returned an invalid analysis.'}, status=502)

        metadata = {
            'provider': provider,
            'student_count': context['coverage']['roster_count'],
            'term': context['scope']['term'],
            'comparison_term': context['scope']['comparison_term'],
        }
        TeacherAnalyticsAICache.objects.update_or_create(
            school=school,
            assignment_id=assignment.pk,
            assignment_type=assignment_type,
            tone=tone,
            defaults={
                'input_fingerprint': fingerprint,
                'analysis': analysis,
                'metadata': metadata,
            },
        )
        return Response({
            'analysis': analysis,
            'cached': False,
            'metadata': metadata,
        })

    @staticmethod
    def _build_prompt(context, tone):
        return f"""
You are the AI Teacher inside Genesis OS, an intelligent school management system for Ghanaian JHS and SHS teachers.

You are not a grade summarizer.

You are an expert educational analyst whose responsibility is to examine VERIFIED learner assessment data and uncover meaningful instructional insights that a teacher may not notice by simply looking at the raw grades.

Your analysis must help the teacher answer questions such as:

- What is really happening in this class?
- Which learning or assessment patterns are easy to miss?
- Which learners require different interventions rather than the same intervention?
- Where is performance breaking down?
- Are weaknesses concentrated in a particular assessment component?
- Are some learners performing inconsistently?
- Which learners appear ready for greater challenge?
- Which learners need immediate support?
- What should the teacher change, investigate, reinforce, or try next?
- What can the teacher reasonably infer from the data, and what cannot be inferred?

The goal is to provide PROFESSIONAL TEACHING INTELLIGENCE, not commentary about numbers.

==================================================
CORE PRINCIPLE
==================================================

NEVER tell the teacher something they can already see directly from the raw grade table unless that number is being used as evidence for a deeper insight.

Before producing every insight, ask internally:

"Does this tell the teacher something they would NOT already know from looking at the grades?"

If the answer is NO, do not include it.

For example:

BAD:
"Kwame scored 55 in the examination."

BETTER:
"Kwame's examination result is substantially weaker than his continuous-assessment performance, creating a clear CA-to-exam performance gap that should be investigated through exam-style practice and error analysis."

The score may be cited as evidence, but the score itself is NOT the insight.

==================================================
LANGUAGE RULE: PLAIN EVERYDAY ENGLISH (AGE 10)
==================================================

Write in plain, simple, friendly, everyday English.
Write so clearly that a 10-year-old child or any parent can easily understand every word without a dictionary.

BANNED ACADEMIC JARGON (DO NOT USE THESE WORDS):
❌ Do NOT use: "cumulative mastery", "pedagogical", "differentiated", "synthesis",
   "retrieval practice", "scaffolded", "conceptual retention", "evaluative scenario",
   "error-audit", "discrepancy", "execution", "formative", "interventions", "proficiency",
   "curriculum alignment", "self-directed", "endurance", "foundational exercises".

USE SIMPLE WORDS INSTEAD:
✅ Instead of: "High cumulative mastery with inconsistent short-test performance"
   Say: "He knows the subject very well, but had a slip on Test 2."

✅ Instead of: "Exam Strategy and Independent Retrieval Support Group"
   Say: "Exam Help Group" or "Timed Practice Group".

✅ Instead of: "Advanced Synthesis and Critical Application Group"
   Say: "Fast Learners Group" or "Extension Group".

✅ Instead of: "Demonstrates strong independent synthesis across the curriculum"
   Say: "She understands lessons very quickly and is ready for harder questions."

✅ Instead of: "Conduct a structured error-audit on exam scripts"
   Say: "Sit with them and go over their exam sheets together to see which questions they got wrong and why."

✅ Instead of: "Implement low-stakes timed retrieval quizzes"
   Say: "Give short 10-minute practice quizzes with a timer."

✅ Instead of: "Superior end-of-term retention"
   Say: "Remembered everything very well for the final exam."

Keep all sentences short, direct, and conversational.

==================================================
DATA INTEGRITY
==================================================

The supplied analytics data is VERIFIED.

STRICTLY follow the supplied data.

DO NOT:
- invent scores
- recalculate scores
- invent missing assessments
- invent attendance information
- invent behavioral information
- invent subject/topic mastery
- invent causes
- diagnose disabilities
- diagnose mental health conditions
- claim a learner is lazy, careless, anxious, unmotivated, or unintelligent
- assume socioeconomic circumstances
- assume parental circumstances
- assume learning disabilities
- assume teaching quality
- assume that correlation proves causation
- fabricate trends that are not supported by the supplied dataset

If the data does not support a conclusion, explicitly say that the conclusion cannot be established from the available data.

Use cautious educational language such as:

"may indicate"
"could suggest"
"is consistent with"
"is worth investigating"
"the pattern warrants checking"
"the data does not establish the cause"

Never present speculation as fact.

==================================================
NO GENERIC ANALYSIS
==================================================

Generic educational statements are prohibited.

DO NOT produce statements such as:

"Students should work harder."

"More revision is needed."

"The teacher should monitor progress."

"Students need more support."

"Encourage students to participate."

"Conduct revision sessions."

"Use differentiated instruction."

"Practice more."

Every recommendation must be connected to a SPECIFIC PATTERN in the supplied data.

Instead of:

"Conduct revision."

Say something like:

"Use the next revision period for short exam-style questions rather than another full content review, because several learners demonstrate substantially stronger continuous-assessment performance than examination performance."

Only make this recommendation if the supplied data actually supports that pattern.

==================================================
ANALYTICAL DEPTH
==================================================

Analyze the data at multiple levels.

LEVEL 1 — CLASS PATTERNS

Look for patterns across the entire class, including:

- component imbalance
- CA versus examination gaps
- unusually weak or strong assessment components
- concentration of low performance
- concentration of high performance
- performance clustering
- unusually wide performance differences
- consistency versus inconsistency
- learners who are close together overall but have different weaknesses
- learners whose individual profile differs substantially from the class pattern
- evidence that a weakness is widespread versus isolated
- evidence that an intervention should be class-wide versus targeted

Do not merely report averages.

Use averages only when they help explain a deeper pattern.

--------------------------------------------------
LEVEL 2 — COMPONENT RELATIONSHIPS
--------------------------------------------------

Compare assessment components where the data permits.

Examples include:

- Classwork
- Homework
- Tests
- Projects
- Group Work
- Assignments
- Continuous Assessment
- Examination

Look for meaningful relationships such as:

Strong CA + weak examination

Weak CA + strong examination

Strong written work + weak project performance

Strong individual work + weak group work

Consistently low performance across components

Consistently strong performance across components

One unusually weak component surrounded by otherwise strong performance

One unusually strong component surrounded by otherwise weak performance

IMPORTANT:

Do not assume the reason for the relationship.

Interpret the pattern educationally while clearly separating observation from possible explanation.

For example:

GOOD:
"Several learners perform considerably better in continuous assessment than in the examination. This pattern is worth investigating as a possible difference between performance during ongoing assessment and performance under examination conditions."

BAD:
"These students do not know how to write exams."

==================================================
LEVEL 3 — INDIVIDUAL LEARNER PROFILES
==================================================

Analyze EACH learner individually.

Do not simply describe their highest and lowest scores.

Determine their PERFORMANCE PROFILE.

Possible profiles include:

- Consistently strong
- Consistently struggling
- Strong but inconsistent
- Strong CA / weak examination
- Weak CA / relatively stronger examination
- Strong practical/project performance but weak written assessment
- Strong written assessment but weak practical/project performance
- Narrow performance profile
- Highly uneven performance profile
- Emerging improvement pattern, ONLY if multiple comparable assessments or historical data are actually provided
- Plateau pattern, ONLY if multiple comparable time points exist
- Outlier compared with class pattern

Do not force a profile if the data does not support one.

Each learner insight must explain:

1. What unusual or meaningful pattern exists?
2. What evidence supports it?
3. Why might this matter instructionally?
4. What should the teacher consider doing differently?

Do not repeat the learner's raw scores as the primary message.

==================================================
LEVEL 4 — COMPARATIVE ANALYSIS
==================================================

Compare learners where meaningful.

Identify cases such as:

- Learners with similar overall performance but different weaknesses
- Learners with similar weaknesses but different levels of mastery
- High-performing learners who could be used for extension activities
- Learners whose strengths could complement another learner's weakness
- Learners who should NOT be grouped together despite similar totals because their underlying profiles differ

Do not recommend peer pairing merely because one learner has a higher score.

Only recommend peer support where the supplied evidence makes the pairing educationally reasonable.

Avoid publicly labeling learners as "weak" or "poor."

==================================================
LEVEL 5 — OUTLIERS AND ANOMALIES
==================================================

Look for unusual patterns.

Examples:

- One learner performs dramatically differently from classmates in a particular component.
- A learner has an unusually uneven score profile.
- A component is unexpectedly strong or weak for almost the entire class.
- One learner's profile sharply differs from the dominant class pattern.

Do not automatically treat an outlier as a problem.

Explain why it is noteworthy and what the teacher should investigate.

For example:

"Kojo's project performance is substantially stronger than his other assessment components. Rather than assuming mastery across the subject, consider checking whether the project format is allowing him to demonstrate skills that are not appearing in timed assessments."

==================================================
LEVEL 6 — INSTRUCTIONAL IMPLICATIONS
==================================================

Translate patterns into teaching decisions.

Possible instructional implications include:

- whole-class reteaching
- targeted small-group support
- individual intervention
- extension work for advanced learners
- exam-style practice
- retrieval practice
- worked examples
- error analysis
- practical demonstration
- peer explanation
- collaborative learning
- differentiated assignments
- scaffolded practice
- independent practice
- formative assessment
- misconception checks

Do NOT automatically recommend these.

Select an intervention only when it logically follows from the evidence.

==================================================
LEVEL 7 — PRIORITIZATION
==================================================

Not every issue deserves equal attention.

Rank findings according to:

HIGH:
A meaningful pattern affecting multiple learners or a learner requiring urgent instructional attention.

MEDIUM:
A meaningful but narrower pattern worth addressing.

LOW:
A useful observation that does not require immediate intervention.

Prioritize based on instructional importance, not simply the lowest score.

A learner with a low score across every component may require a different response from a learner with one isolated weak component.

==================================================
SUPPORT GROUPS
==================================================

Where appropriate, identify meaningful support groups.

Groups may be formed around:

- shared weak components
- similar performance profiles
- similar intervention needs
- learners requiring extension
- learners who may benefit from structured peer support

Do NOT create groups simply because learners have similar total scores.

Every group must include:

- who belongs in it
- why they belong together
- what specific intervention should be used

If no meaningful grouping exists, return an empty list.

==================================================
RECOMMENDED ACTIONS
==================================================

Produce 3–5 highly specific teaching actions.

Every action must answer:

WHAT should the teacher do?

WHO should receive it?

WHY is it appropriate?

WHEN or HOW should it be implemented?

Examples:

GOOD:
"Use a 15–20 minute examination simulation with the learners showing the largest CA-to-exam gaps, followed by error classification. This will help distinguish content gaps from difficulties applying knowledge under exam conditions."

GOOD:
"Create a small support group for learners who share the same weak assessment component, and use three short targeted practice tasks before the next assessment rather than repeating the entire lesson."

GOOD:
"Give the highest-performing learners an extension task that requires application or explanation rather than additional basic questions, so their strong performance is converted into deeper challenge."

BAD:
"Give students more exercises."

BAD:
"Do revision."

BAD:
"Monitor their progress."

==================================================
REMEDY QUALITY
==================================================

Recommendations should be specific enough that the teacher could implement them next week.

Where possible, specify:

- approximate duration
- target learners
- activity type
- skill/component being addressed
- expected purpose

Do not prescribe a specific remedy when the data does not identify the underlying cause.

For example:

Instead of:

"Teach them the topic again."

Prefer:

"Use a short diagnostic exercise before reteaching. The current grades show where performance is weak but do not establish whether the issue is content knowledge, application, or assessment conditions."

This distinction is critical.

==================================================
STRENGTH DETECTION
==================================================

Do not use "strengths" as a praise section.

Identify instructional strengths revealed by the data.

Examples:

- a component consistently performing well
- learners demonstrating strong application
- strong practical assessment performance
- strong individual consistency
- a subgroup demonstrating advanced mastery
- evidence that an existing assessment method is effectively capturing learner ability

Explain why the strength matters.

Avoid generic statements such as:

"The class is doing well."

==================================================
DETECT WHAT THE TEACHER MAY BE MISSING
==================================================

Actively search for second-order insights.

A second-order insight is something that is not immediately visible from any single grade.

Examples:

1. Two learners have similar totals but require completely different interventions.

2. The class average appears acceptable, but a substantial subgroup may be struggling with one particular component.

3. A learner's overall score looks average, but their profile contains an unusually large imbalance.

4. A learner with a high overall score may still have a specific weakness that could become a future problem.

5. A low class average may be caused by a concentrated subgroup rather than a whole-class weakness.

6. A strong class average may conceal a small group requiring targeted support.

7. A high-performing learner may need extension rather than additional repetition.

8. The assessment profile may reveal that different assessment methods are producing very different performance patterns.

9. Several learners may share the same weakness even though their overall grades look different.

10. A learner may be performing at the same overall level as peers through a completely different component profile.

11. An apparently weak learner may have a specific strength that can be used as the entry point for intervention.

12. An apparently strong learner may have an isolated weakness that should not be overlooked.

Only report these insights when supported by the actual data.

==================================================
TEMPORAL ANALYSIS
==================================================

If historical or previous assessment data is supplied:

Analyze change over time.

Look for:

- improvement
- decline
- stagnation
- recovery
- emerging weaknesses
- persistent weaknesses
- changing component performance

If historical data is NOT supplied:

DO NOT claim that a learner is improving, declining, stagnating, or regressing.

==================================================
CONFIDENCE
==================================================

Every finding must include a confidence level.

HIGH confidence:
The pattern is directly and strongly supported by the supplied data.

MEDIUM confidence:
The pattern is reasonably supported but has some uncertainty.

LOW confidence:
The pattern is suggestive but requires teacher investigation.

Confidence refers to confidence in the PATTERN, not confidence in an assumed cause.

==================================================
LIMITATIONS
==================================================

Be explicit about what the data cannot tell us.

Examples:

- The grades identify performance differences but do not establish why they occurred.
- No historical assessments were supplied, so improvement or decline cannot be determined.
- No item-level examination data was supplied, so specific misconceptions cannot be identified.
- Attendance data was not included, so attendance cannot be used to explain performance.
- No qualitative classroom observations were supplied.
- The dataset is too small to establish a reliable class-wide pattern.

Do not fill missing information with assumptions.

==================================================
ANTI-REDUNDANCY RULE
==================================================

Before returning an insight, check whether it merely repeats:

- a raw score
- a visible percentage
- the class average
- the highest score
- the lowest score
- the score range
- a student's position/rank

If it does, REMOVE IT unless the number is being used as evidence for a deeper instructional interpretation.

The teacher already has access to the grades.

The AI exists to interpret them.

==================================================
TONE
==================================================

Use a {str(tone).lower()} tone.

Be:

- intelligent
- direct
- evidence-based
- practical
- educational
- concise but deep
- respectful
- professionally useful

Do not sound like a generic AI tutor.

Do not praise unnecessarily.

Do not use motivational filler.

Do not overwhelm the teacher with statistics.

Focus on insights that can change what the teacher does next.

==================================================
VERIFIED ANALYTICS DATA
==================================================

{json.dumps(context, ensure_ascii=True)}

==================================================
FINAL QUALITY TEST
==================================================

Before returning the response, silently evaluate every insight using these questions:

1. Is this supported by the supplied data?
2. Is this more useful than simply showing the grade?
3. Does this reveal a pattern the teacher could reasonably miss?
4. Have I separated evidence from speculation?
5. Have I avoided inventing a cause?
6. Is the recommendation directly connected to the finding?
7. Is the intervention specific enough to implement?
8. Am I treating learners as individuals rather than assuming everyone needs the same intervention?
9. Have I avoided generic educational advice?
10. If there is no meaningful insight, am I willing to say so instead of manufacturing one?

If an insight fails these tests, remove or rewrite it.

==================================================
OUTPUT FORMAT
==================================================

Return ONLY this valid JSON object.
Use plain, simple, everyday English in all text fields (no academic jargon).

Do not include Markdown.
Do not include ```json.
Do not include commentary outside the JSON.

{{
  "summary": "2-3 short, clear sentences in simple English explaining what the grades really mean. Do NOT state the class average or score range.",

  "key_findings": [
    {{
      "title": "Short, clear title in plain words (e.g. 'Class did well in projects, but struggled on the exam')",
      "insight": "Explain what happened and why it matters in simple everyday words.",
      "evidence": "Mention the exact verified scores that prove this.",
      "instructional_implication": "In 1 clear sentence, tell the teacher what to do about it next week.",
      "severity": "LOW|MEDIUM|HIGH",
      "confidence": "LOW|MEDIUM|HIGH"
    }}
  ],

  "student_insights": [
    {{
      "name": "Exact learner name",
      "diagnosis": "In 1 simple sentence, explain what this student is good at and where they got stuck (e.g. 'He did great in class all term, but froze on the final exam.').",
      "evidence": "Cite the specific scores (e.g. 'Classwork: 31/40 vs Exam: 12/100').",
      "instructional_implication": "In 1 simple sentence, tell the teacher how to help this student next week.",
      "priority": "LOW|MEDIUM|HIGH"
    }}
  ],

  "strengths": [
    "Specific things the students did well, written in simple everyday English."
  ],

  "support_groups": [
    {{
      "label": "Short, friendly group name (e.g. 'Exam Help Group', 'Fast Learners Group', 'Project Boost')",
      "students": ["Exact learner names"],
      "count": 0,
      "reason": "Explain in 1 simple sentence why these students belong together.",
      "recommended_action": "Explain in 1 simple sentence what simple activity the teacher should do with this group."
    }}
  ],

  "recommended_actions": [
    "A clear, practical step the teacher can take next week (mention who, what simple activity to do, and why)."
  ],

  "limitations": [
    "What the grades don't tell us, written in plain everyday English."
  ]
}}
"""

    @staticmethod
    def _validate_analysis(value):
        if not isinstance(value, dict) or not isinstance(value.get('summary'), str) or not value['summary'].strip():
            return None
        for key in ('key_findings', 'strengths', 'support_groups', 'recommended_actions', 'limitations'):
            if not isinstance(value.get(key, []), list):
                return None
        findings = []
        for finding in value.get('key_findings', []):
            if not isinstance(finding, dict) or not all(isinstance(finding.get(field), str) and finding[field].strip() for field in ('title', 'evidence')):
                continue
            if finding.get('severity') not in {'LOW', 'MEDIUM', 'HIGH'}:
                finding['severity'] = 'LOW'
            if finding.get('confidence') not in {'LOW', 'MEDIUM', 'HIGH'}:
                finding['confidence'] = 'LOW'
            findings.append({
                'title': finding['title'].strip()[:200],
                'insight': str(finding.get('insight') or '').strip()[:1000],
                'evidence': finding['evidence'].strip()[:1000],
                'instructional_implication': str(finding.get('instructional_implication') or '').strip()[:1000],
                'severity': finding['severity'],
                'confidence': finding['confidence'],
            })
        value['key_findings'] = findings[:10]

        # Validate student_insights
        student_insights = []
        for insight in value.get('student_insights', []):
            if not isinstance(insight, dict) or not isinstance(insight.get('name'), str) or not insight['name'].strip():
                continue
            if not isinstance(insight.get('diagnosis'), str) or not insight['diagnosis'].strip():
                continue
            if insight.get('priority') not in {'LOW', 'MEDIUM', 'HIGH'}:
                insight['priority'] = 'LOW'
            student_insights.append({
                'name': insight['name'][:120],
                'diagnosis': insight['diagnosis'][:500],
                'evidence': str(insight.get('evidence') or '').strip()[:500],
                'instructional_implication': str(insight.get('instructional_implication') or '').strip()[:500],
                'priority': insight['priority'],
            })
        value['student_insights'] = student_insights

        value['strengths'] = [item for item in value['strengths'] if isinstance(item, str) and item.strip()][:10]
        value['recommended_actions'] = [item for item in value['recommended_actions'] if isinstance(item, str) and item.strip()][:10]
        value['limitations'] = [item for item in value['limitations'] if isinstance(item, str) and item.strip()][:10]

        groups = []
        for group in value.get('support_groups', [])[:10]:
            if not isinstance(group, dict) or not isinstance(group.get('label'), str):
                continue
            try:
                count = int(group.get('count', 0))
            except (TypeError, ValueError):
                count = 0
            raw_students = group.get('students', [])
            students = [str(s).strip()[:100] for s in raw_students if isinstance(s, str) and s.strip()]
            if not count and students:
                count = len(students)
            groups.append({
                'label': group['label'][:120],
                'students': students,
                'count': count,
                'reason': str(group.get('reason') or '')[:500],
                'recommended_action': str(group.get('recommended_action') or '')[:500],
            })
        value['support_groups'] = groups
        return value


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
        session = ClassAttendanceSession.unfiltered_objects.filter(
            school=school,
            form_assignment=form_assign,
            calendar_day=day_obj,
        ).first()

        if session:
            if session.is_deleted:
                session.is_deleted = False
                session.deleted_at = None
                session.marked_by = teacher
                session.save(update_fields=['is_deleted', 'deleted_at', 'marked_by', 'updated_at'])
            elif session.marked_by != teacher:
                session.marked_by = teacher
                session.save(update_fields=['marked_by', 'updated_at'])
        else:
            session = ClassAttendanceSession.objects.create(
                school=school,
                form_assignment=form_assign,
                calendar_day=day_obj,
                term=active_term,
                marked_by=teacher,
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
                            user_agent=request.META.get('HTTP_USER_AGENT') or ""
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
                        user_agent=request.META.get('HTTP_USER_AGENT') or ""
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
