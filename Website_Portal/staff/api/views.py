from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status
from django.shortcuts import get_object_or_404
from django.utils import timezone

from ..models import TeacherProfile, FormAssignmentToTeacher, SubjectAssignmentToTeacher
from academics.models import AcademicYear, AcademicTerm
from students.models import StudentEnrollment, StudentProfile
from portal.attendance import save_class_attendance_register, bulk_mark_present
from portal.class_teacher_context import build_class_attendance_context
from portal.api.utils.excel_utils import generate_assessment_template
import openpyxl
from portal.api.permissions import IsAcademicSessionActive


class TeacherAssignmentsView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request):
        if not hasattr(request.user, "teacher_profile"):
            return Response({"detail": "Teacher profile not found."}, status=404)

        teacher = request.user.teacher_profile
        school = teacher.school

        active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
        active_term = AcademicTerm.objects.filter(
            school=school, is_active=True, year=active_year
        ).first()

        # 1. Subject Assignments
        subject_assignments = SubjectAssignmentToTeacher.objects.filter(
            teacher=teacher, term=active_term
        ).select_related("subject", "form")

        # 2. Form Assignments (Class Teacher Roles)
        form_assignments = FormAssignmentToTeacher.objects.filter(
            teacher=teacher, term=active_term, is_active=True
        ).select_related("form")

        return Response(
            {
                "subjects": [
                    {
                        "id": a.id,
                        "subject_name": a.subject.name,
                        "form_name": a.form.name,
                        "form_id": a.form.id,
                    }
                    for a in subject_assignments
                ],
                "classes": [
                    {"id": a.id, "form_name": a.form.name, "form_id": a.form.id}
                    for a in form_assignments
                ],
                "term": active_term.get_term_display()
                if active_term
                else "No Active Term",
            }
        )


class TeacherClassStudentsView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request):
        assignment_id = request.query_params.get("assignment_id")
        assignment_type = request.query_params.get("type")  # 'SUBJECT' or 'FORM'

        if not assignment_id or not assignment_type:
            return Response(
                {"error": "assignment_id and type are required"}, status=400
            )

        teacher = request.user.teacher_profile
        school = teacher.school

        # 1. Resolve Context
        if assignment_type == "SUBJECT":
            assignment = get_object_or_404(
                SubjectAssignmentToTeacher, pk=assignment_id, teacher=teacher
            )
            form = assignment.form
            subject = assignment.subject
            term = assignment.term
        else:
            assignment = get_object_or_404(
                FormAssignmentToTeacher, pk=assignment_id, teacher=teacher
            )
            form = assignment.form
            subject = None
            term = assignment.term

        # 2. Get Criteria (with sensible defaults for new schools)
        from academics.models import GradingCriteria, GradeResult

        criteria = term.grading_criteria
        if not criteria:
            criteria = GradingCriteria.objects.filter(
                school=school, is_active=True
            ).first()

        # Fallback to standard West African defaults if nothing is set in the DB
        if criteria:
            criteria_data = {
                "id": criteria.id,
                "name": f"{subject.name if subject else 'Class'} Grading Schema",
                "ca_weightage": float(criteria.ca_weightage),
                "exam_weightage": float(criteria.exam_weightage),
                "test_1_max": float(criteria.test_1_max),
                "test_2_max": float(criteria.test_2_max),
                "group_work_max": float(criteria.group_work_max),
                "project_work_max": float(criteria.project_work_max),
                "ca_total_max": float(
                    criteria.test_1_max
                    + criteria.test_2_max
                    + criteria.group_work_max
                    + criteria.project_work_max
                ),
                "exam_max": float(criteria.exam_max),
                "total_weight": float(criteria.total_weight),
            }
        else:
            # Safe system defaults (60 CA / 40 Exam)
            criteria_data = {
                "id": "default",
                "name": "Default System Schema (60/40)",
                "ca_weightage": 50.0,
                "exam_weightage": 50.0,
                "test_1_max": 15.0,
                "test_2_max": 15.0,
                "group_work_max": 15.0,
                "project_work_max": 15.0,
                "ca_total_max": 60.0,
                "exam_max": 100.0,
                "total_weight": 100.0,
            }

        # Ensure labels exist even for defaults
        criteria_data["labels"] = {
            "test_1": "Test 1",
            "test_2": "Test 2",
            "group_work": "Group Work",
            "project_work": "Project Work",
            "exam_score": "Exam",
        }

        # 3. Get Students and their Grades/Remarks
        # IMPORTANT:
        # Teacher views must work for both active and archived terms.
        # Check alignment relative to term/year/archive state
        if term.year.is_active:
            # Active year: is_current=True is the most reliable ground-truth for current rosters
            enrollments = (
                StudentEnrollment.objects.filter(
                    form=form,
                    is_current=True,
                )
                .select_related("student__user")
                .order_by("student__user__last_name")
            )
        else:
            # Archived year: we must strictly rely on historical academic_year
            enrollments = (
                StudentEnrollment.objects.filter(
                    form=form,
                    academic_year=term.year,
                )
                .select_related("student__user")
                .order_by("student__user__last_name")
            )

        student_list = []
        for en in enrollments:
            student = en.student
            data = {
                "id": student.id,
                "name": student.user.get_full_name(),
                "admission_number": student.admission_number,
                "gender": student.gender,
            }

            if assignment_type == "SUBJECT":
                # Get existing grade row or provide a draft structure
                grade, created = GradeResult.objects.get_or_create(
                    school=school,
                    student=student,
                    subject=subject,
                    term=term,
                    defaults={"assignment": assignment, "enrollment": en},
                )
                data.update(
                    {
                        "grade_id": grade.id,
                        "status": grade.entry_status,
                        "scores": {
                            "test_1": grade.test_1,
                            "test_2": grade.test_2,
                            "group_work": grade.group_work,
                            "project_work": grade.project_work,
                            "exam_score": grade.exam_score,
                        },
                        "caSubtotal": float(grade.ca_subtotal),
                        "total": float(grade.total_score)
                        if grade.total_score
                        else None,
                    }
                )

            student_list.append(data)

        # Optional debug instrumentation to help trace empty rosters after archive.
        # Enable by adding ?debug=1 to the request (safe: only includes aggregate counts).
        debug_enabled = request.query_params.get("debug") in [
            "1",
            "true",
            "True",
            "yes",
            "YES",
        ]

        # Recompute counts (cheap) for debugging visibility into the real root cause.
        enrollment_primary_count = None
        enrollment_fallback_count = None
        if debug_enabled:
            enrollment_primary_count = StudentEnrollment.objects.filter(
                form=form,
                academic_year=term.year,
            ).count()

            enrollment_fallback_count = StudentEnrollment.objects.filter(
                form=form,
                is_current=True,
            ).count()

        return Response(
            {
                "students": student_list,
                "criteria": criteria_data,
                "is_locked": term.is_locked
                or not term.is_active
                or not term.year.is_active
                or term.year.year_status == "ARCHIVED",
                "debug_lock": {
                    "term_active": term.is_active,
                    "year_active": term.year.is_active,
                    "year_status": term.year.year_status,
                    "term_locked": getattr(term, "is_locked", False),
                },
                "debug_roster_filters": {
                    "enabled": debug_enabled,
                    "assignment_id": assignment_id,
                    "assignment_type": assignment_type,
                    "form_id": getattr(form, "id", None),
                    "term_id": getattr(term, "id", None),
                    "term_year_id": getattr(term.year, "id", None),
                    "enrollments_primary_form_and_term_year": enrollment_primary_count,
                    "enrollments_fallback_form_and_is_current": enrollment_fallback_count,
                    "enrollments_primary_example_student_ids": (
                        list(
                            StudentEnrollment.objects.filter(
                                form=form,
                                academic_year=term.year,
                            )
                            .values_list("student_id", flat=True)
                            .order_by("student_id")[:10]
                        )
                        if debug_enabled
                        else []
                    ),
                    "enrollments_fallback_example_student_ids": (
                        list(
                            StudentEnrollment.objects.filter(
                                form=form,
                                is_current=True,
                            )
                            .values_list("student_id", flat=True)
                            .order_by("student_id")[:10]
                        )
                        if debug_enabled
                        else []
                    ),
                }
                if debug_enabled
                else None,
            }
        )


class TeacherGradeSubmitView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def post(self, request):
        grades_data = request.data.get("grades", [])
        if not grades_data:
            return Response({"error": "No grade data provided"}, status=400)

        from academics.models import GradeResult

        updated_count = 0
        error_count = 0

        for item in grades_data:
            grade_id = item.get("grade_id")
            scores = item.get("scores", {})

            try:
                grade = GradeResult.objects.get(pk=grade_id, school=request.user.school)
                # Update fields
                for field, value in scores.items():
                    if hasattr(grade, field):
                        setattr(grade, field, value)

                grade.save()  # This triggers recalculate_totals() in model save
                updated_count += 1
            except Exception as e:
                print(f"Error saving grade {grade_id}: {e}")
                error_count += 1

        return Response(
            {
                "success": True,
                "updated_count": updated_count,
                "error_count": error_count,
                "detail": f"Processed {len(grades_data)} grades.",
            }
        )


class TeacherAttendanceSubmitView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def post(self, request):
        return Response({"detail": "Attendance submitted."})


class TeacherProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        teacher = request.user.teacher_profile
        return Response(
            {"name": teacher.user.get_full_name(), "employee_id": teacher.employee_id}
        )


class TeacherBulkAttendanceView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def post(self, request):
        return Response({"detail": "Bulk attendance updated."})


class TeacherClassAnalyticsView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request):
        assignment_id = request.query_params.get("assignment_id")
        assignment_type = request.query_params.get("type")

        if not assignment_id or not assignment_type:
            return Response(
                {"error": "assignment_id and type are required"}, status=400
            )

        teacher = request.user.teacher_profile
        school = teacher.school

        if assignment_type == "SUBJECT":
            assignment = get_object_or_404(
                SubjectAssignmentToTeacher, pk=assignment_id, teacher=teacher
            )
            form = assignment.form
            subject = assignment.subject
            term = assignment.term
        else:
            assignment = get_object_or_404(
                FormAssignmentToTeacher, pk=assignment_id, teacher=teacher
            )
            form = assignment.form
            subject = None
            term = assignment.term

        from academics.models import GradeResult
        from django.db.models import Avg, Count, Q

        # 1. Base Query
        grades_query = GradeResult.objects.filter(term=term, school=school)
        if subject:
            grades_query = grades_query.filter(subject=subject)

        if term.year.is_active:
            enrollments_qs = StudentEnrollment.objects.filter(form=form, is_current=True)
        else:
            enrollments_qs = StudentEnrollment.objects.filter(form=form, academic_year=term.year)

        enrollments = enrollments_qs.values_list("student_id", flat=True)
        grades = grades_query.filter(student_id__in=enrollments).select_related(
            "student__user"
        )

        # 2. Aggregates
        stats = grades.aggregate(
            avg_score=Avg("total_score"),
            pass_count=Count("id", filter=Q(total_score__gte=50)),
            total_count=Count("id"),
        )

        avg_score = float(stats["avg_score"]) if stats["avg_score"] else 0
        total_count = stats["total_count"]
        pass_rate = (stats["pass_count"] / total_count * 100) if total_count > 0 else 0

        # 3. Distribution
        distribution = (
            grades.values("grade_letter")
            .annotate(count=Count("id"))
            .order_by("grade_letter")
        )

        # 4. Student Lists
        at_risk = grades.filter(total_score__lt=50).order_by("total_score")[:10]
        top_performers = grades.order_by("-total_score")[:5]

        # 5. Trend (Same subject/form over time)
        trend = []
        if subject:
            past_grades = (
                GradeResult.objects.filter(
                    school=school, subject=subject, enrollment__form=form
                )
                .values("term__term", "term__year__year")
                .annotate(avg=Avg("total_score"))
                .order_by("term__year__starts_at", "term__id")
            )

            for pg in past_grades:
                label = f"{pg['term__term'].split('_')[0].capitalize()} {pg['term__year__year']}"
                trend.append(
                    {"label": label, "value": float(pg["avg"]) if pg["avg"] else 0}
                )

        return Response(
            {
                "overview": {
                    "average": round(avg_score, 1),
                    "pass_rate": round(pass_rate, 1),
                    "total_students": total_count,
                },
                "distribution": [
                    {"grade": (d["grade_letter"] or "N/A"), "count": d["count"]}
                    for d in distribution
                ],
                "at_risk": [
                    {
                        "id": g.student.id,
                        "name": g.student.user.get_full_name(),
                        "subject": g.subject.name if not subject else None,
                        "score": float(g.total_score) if g.total_score else 0,
                    }
                    for g in at_risk
                ],
                "top_performers": [
                    {
                        "id": g.student.id,
                        "name": g.student.user.get_full_name(),
                        "subject": g.subject.name if not subject else None,
                        "score": float(g.total_score) if g.total_score else 0,
                    }
                    for g in top_performers
                ],
                "trend": trend,
            }
        )
