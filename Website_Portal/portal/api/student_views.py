from .common import *

class StudentSubjectsView(APIView):
    """
    GET /api/subjects/
    Returns a list of subjects assigned to the student's current form for the active term.
    """

    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request):
        user = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "No student profile found."}, status=404)

        student = user.student_profile

        # 1. Resolve Active Context (Scoped to student institution)
        school = student.school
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
            return Response({"subjects": [], "message": "No active term set."})

        # 2. Get Current Enrollment
        current_enrollment = (
            StudentEnrollment.objects.filter(student=student, is_current=True)
            .select_related("form")
            .first()
        )

        if not current_enrollment:
            return Response({"subjects": [], "message": "No current enrollment found."})

        # 3. Fetch Subjects from Teacher Assignments
        assignments = SubjectAssignment.objects.filter(
            form=current_enrollment.form, term=active_term
        ).select_related("subject", "teacher__user")

        subjects_data = []
        seen = set()
        for a in assignments:
            if a.subject and a.subject.id not in seen:
                subjects_data.append(
                    {
                        "id": a.subject.id,
                        "name": a.subject.name,
                        "teacher": a.teacher.user.get_full_name()
                        if a.teacher and a.teacher.user
                        else "Not Assigned",
                        "category": a.subject.department.name
                        if a.subject.department
                        else "General",
                    }
                )
                seen.add(a.subject.id)

        return Response(
            {
                "subjects": subjects_data,
                "form": current_enrollment.form.name,
                "term": active_term.get_term_display(),
            }
        )


class StudentResultsView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request):
        user = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "No student profile found."}, status=404)
        student = user.student_profile

        # --- Clearance Check ---
        clearance = get_student_clearance(student)
        if not clearance["cleared"]:
            return Response(
                {
                    "years": [],
                    "withheld": True,
                    "withholding_type": clearance["type"],
                    "message": clearance["message"],
                    "balance": clearance.get("balance"),
                },
                status=403,
            )

        # Results grouped by Year -> Term
        # Filter: Only show results for terms where results_released is True
        all_grades = (
            GradeResult.objects.filter(
                student=student,
                entry_status__in=GradeResult.RELEASED_STATUSES,
                term__results_released=True,
            )
            .select_related("term__year", "subject", "assignment__teacher__user")
            .order_by("-term__year__year", "-term__id", "subject__name")
        )

        years_dict = {}
        for g in all_grades:
            year_val = g.term.year.year if g.term and g.term.year else "Unknown Year"
            if year_val not in years_dict:
                years_dict[year_val] = {"year": year_val, "terms": {}}

            term_id = g.term.id if g.term else 0
            term_name = g.term.get_term_display() if g.term else "Unknown Term"

            if term_id not in years_dict[year_val]["terms"]:
                years_dict[year_val]["terms"][term_id] = {
                    "term_id": term_id,
                    "term_name": term_name,
                    "results": [],
                }

            years_dict[year_val]["terms"][term_id]["results"].append(
                {
                    "subject": g.subject.name if g.subject else "N/A",
                    "teacher": g.assignment.teacher.user.get_full_name()
                    if g.assignment and g.assignment.teacher
                    else "N/A",
                    "total": float(g.total_score) if g.total_score else 0,
                    "grade": g.grade_letter or "N/A",
                }
            )

        # Convert dicts to lists for JSON stability
        years_list = []
        for y_key in sorted(years_dict.keys(), reverse=True):
            y_data = years_dict[y_key]
            terms_list = []
            for t_key in sorted(y_data["terms"].keys(), reverse=True):
                terms_list.append(y_data["terms"][t_key])
            y_data["terms"] = terms_list
            years_list.append(y_data)

        return Response({"years": years_list})


class StudentAttendanceView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request):
        user = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "No student profile found."}, status=404)
        student = user.student_profile
        school = student.school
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

        # Filter for active term records or provide a summary sync
        records = StudentAttendanceRecord.objects.filter(student=student)

        # If we want to sync with dashboard, we can prioritize the active term's count
        term_records = (
            records.filter(session__term=active_term) if active_term else records
        )

        attendance = [
            {
                "date": r.session.calendar_day.date
                if r.session and r.session.calendar_day
                else None,
                "status": r.get_attendance_status_display()
                if hasattr(r, "get_attendance_status_display")
                else r.attendance_status,
                "term": r.session.term.get_term_display()
                if r.session and r.session.term
                else "N/A",
            }
            for r in records.select_related(
                "session__calendar_day", "session__term"
            ).order_by("-session__calendar_day__date")
        ]
        return Response(
            {
                "attendance": attendance,
                "active_term_summary": {
                    "present": term_records.filter(attendance_status="PRESENT").count(),
                    "absent": term_records.filter(attendance_status="ABSENT").count(),
                }
                if active_term
                else None,
            }
        )


class StudentRemarksView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request):
        user = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "No student profile found."}, status=404)
        student = user.student_profile
        school = student.school

        # Group remarks by Term/Year to avoid mixed-tenant confusion
        remarks = (
            ClassTeacherRemark.objects.filter(student=student)
            .select_related("term__year", "form_assignment__teacher__user")
            .order_by("-term__year__year", "-term__id")
        )

        remark_list = [
            {
                "term": r.term.get_term_display() if r.term else "N/A",
                "year": r.term.year.year if r.term and r.term.year else "N/A",
                "remark": r.remark,
                "conduct": r.conduct_rating,
                "interest": r.interest,
                "teacher": r.form_assignment.teacher.user.get_full_name()
                if r.form_assignment
                and r.form_assignment.teacher
                and r.form_assignment.teacher.user
                else "System",
            }
            for r in remarks
        ]
        return Response({"remarks": remark_list})


from ..views_student import get_report_card_context


class StudentReportCardView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request, term_id=None):
        user = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "No student profile found."}, status=404)

        student = user.student_profile

        # If term_id is not provided, try to find an active term.
        # If no active term exists (Year is inactive), we return 404 only if the user
        # is trying to view the "current" report card.
        school = student.school
        if term_id is None:
            active_year = AcademicYear.objects.filter(
                school=school, is_active=True
            ).first()
            active_term = (
                AcademicTerm.objects.filter(
                    school=school, is_active=True, year=active_year
                ).first()
                if active_year
                else None
            )

            if not active_term:
                # Fallback: Try to find the most recent completed term for this student
                recent_grade = (
                    GradeResult.objects.filter(student=student)
                    .order_by("-term__id")
                    .first()
                )
                if recent_grade:
                    term_id = recent_grade.term_id
                else:
                    return Response(
                        {"detail": "No academic records found for this student."},
                        status=404,
                    )
            else:
                term_id = active_term.id

        term = get_object_or_404(
            AcademicTerm.objects.select_related("year"), pk=term_id, school=school
        )

        # --- Clearance Check ---
        clearance = get_student_clearance(student)
        if not clearance["cleared"]:
            return Response(
                {
                    "withheld": True,
                    "withholding_type": clearance["type"],
                    "message": clearance["message"],
                    "balance": clearance.get("balance"),
                },
                status=403,
            )

        # Resolve enrollment for this term's academic year
        enrollment = (
            student.enrollments.select_related(
                "form__department", "department", "academic_year"
            )
            .filter(academic_year=term.year)
            .order_by("-is_current", "-updated_at", "-pk")
            .first()
        )

        if enrollment is None:
            return Response(
                {"detail": "No enrollment found for this term."}, status=404
            )

        if not term.report_cards_released:
            return Response(
                {"detail": "Report cards for this term have not been released yet."},
                status=403,
            )

        # --- Clearance Check ---
        clearance = get_student_clearance(student)
        if not clearance["cleared"]:
            return Response(
                {
                    "detail": clearance["message"],
                    "withheld": True,
                    "withholding_type": clearance["type"],
                    "balance": clearance.get("balance"),
                },
                status=403,
            )

        context = get_report_card_context(student, term, enrollment)
        return Response(context)


# --- Student Profile API ---
from .api_serializers import StudentProfileSummarySerializer

from ..models import (
    AcademicYear,
    AcademicTerm,
    StudentEnrollment,
    FormAssignment,
    ClassTeacherRemark,
    StudentAttendanceRecord,
    SchoolCalendarDay,
)


class StudentProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "No student profile found."}, status=404)
        student = user.student_profile

        # Helper functions (Scoped strictly to provided student profile school)
        school = student.school

        def _active_year():
            return (
                AcademicYear.objects.filter(school=school, is_active=True)
                .order_by("-updated_at", "-pk")
                .first()
            )

        def _active_term(active_year):
            if active_year is None:
                return None
            return (
                AcademicTerm.objects.select_related("year")
                .filter(school=school, is_active=True, year=active_year)
                .order_by("-updated_at", "-pk")
                .first()
            )

        def _resolve_enrollment(student_profile, active_year=None):
            enrollments = student_profile.enrollments.select_related(
                "academic_year", "form__department", "department"
            )
            if active_year is not None:
                active_enrollment = (
                    enrollments.filter(academic_year=active_year)
                    .order_by("-is_current", "-updated_at", "-pk")
                    .first()
                )
                if active_enrollment is not None:
                    return active_enrollment
            return enrollments.order_by("-is_current", "-updated_at", "-pk").first()

        def _current_form_teacher(enrollment, active_term):
            if enrollment is None or active_term is None:
                return None
            return (
                FormAssignment.objects.select_related(
                    "teacher__user", "form__department", "term__year"
                )
                .filter(form=enrollment.form, term=active_term, is_active=True)
                .first()
            )

        def _attendance_summary(student_profile, active_term, enrollment):
            if active_term is None or enrollment is None:
                return None
            records = StudentAttendanceRecord.objects.filter(
                session__term=active_term,
                student=student_profile,
                enrollment=enrollment,
                is_current=True,
            )
            present = records.filter(
                attendance_status=StudentAttendanceRecord.AttendanceStatus.PRESENT
            ).count()
            late = records.filter(
                attendance_status=StudentAttendanceRecord.AttendanceStatus.LATE
            ).count()
            absent = records.filter(
                attendance_status=StudentAttendanceRecord.AttendanceStatus.ABSENT
            ).count()

            # Total possible days for the term
            total_possible = SchoolCalendarDay.objects.filter(
                term=active_term, day_status=SchoolCalendarDay.DayStatus.OPEN
            ).count()

            attended = present + late
            rate = (attended / total_possible * 100) if total_possible > 0 else 0

            return {
                "present": present,
                "absent": absent,
                "late": late,
                "rate": round(rate, 1),
                "total_possible": total_possible,
            }

        def _current_remark(student_profile, active_term):
            if active_term is None:
                return None
            remark = (
                ClassTeacherRemark.objects.select_related(
                    "form_assignment__teacher__user", "term__year"
                )
                .filter(student=student_profile, term=active_term)
                .first()
            )
            return remark.remark if remark else None

        active_year = _active_year()
        active_term = _active_term(active_year)
        current_enrollment = _resolve_enrollment(student, active_year)
        form_teacher_assignment = _current_form_teacher(current_enrollment, active_term)
        attendance_summary = _attendance_summary(
            student, active_term, current_enrollment
        )
        current_remark = _current_remark(student, active_term)

        # Enrollment History
        enrollment_history = []
        all_enrollments = student.enrollments.select_related(
            "academic_year", "form", "department"
        ).order_by("-academic_year__year", "-is_current")
        for enr in all_enrollments:
            enrollment_history.append(
                {
                    "year": enr.academic_year.year if enr.academic_year else "N/A",
                    "form": enr.form.name if enr.form else "N/A",
                    "department": enr.department.name if enr.department else "N/A",
                    "status": "Current" if enr.is_current else "Previous",
                }
            )

        # Form Teacher Details
        teacher_data = None
        if form_teacher_assignment:
            teacher = form_teacher_assignment.teacher
            teacher_data = {
                "name": teacher.user.get_full_name(),
                "email": teacher.user.email,
                "phone": getattr(teacher, "phone_number", "N/A"),
                "profile_picture": teacher.profile_picture.url
                if teacher.profile_picture
                else None,
            }

        data = {
            "student": {
                "id": student.id,
                "admission_number": student.admission_number,
                "full_name": user.get_full_name(),
                "email": user.email,
                "admission_date": student.admission_date,
                "gender": student.get_gender_display(),
                "nationality": student.get_nationality_display(),
                "religion": student.get_religion_display(),
                "residential_address": student.residential_address,
                "guardian_name": student.guardian_name,
                "guardian_phone": student.guardian_phone,
                "guardian_email": student.guardian_email,
                "profile_picture": student.profile_picture.url
                if student.profile_picture
                else None,
            },
            "active_year": getattr(active_year, "year", None),
            "active_term": getattr(active_term, "term", None),
            "current_enrollment": {
                "form": getattr(current_enrollment.form, "name", None)
                if current_enrollment
                else None,
                "department": getattr(current_enrollment.department, "name", None)
                if current_enrollment and current_enrollment.department
                else None,
            }
            if current_enrollment
            else None,
            "form_teacher": teacher_data,
            "enrollment_history": enrollment_history,
            "attendance_summary": attendance_summary,
            "current_remark": current_remark,
        }
        return Response(data)

    def patch(self, request):
        user = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "No student profile found."}, status=status.HTTP_404_NOT_FOUND)
        
        student = user.student_profile
        
        if 'guardian_email' in request.data:
            from django.core.validators import validate_email
            from django.core.exceptions import ValidationError
            email = request.data['guardian_email']
            if email:
                try:
                    validate_email(email)
                except ValidationError:
                    return Response({"detail": "Invalid email format."}, status=status.HTTP_400_BAD_REQUEST)
            
            student.guardian_email = email
            student.save(update_fields=['guardian_email', 'updated_at'])
            return Response({"detail": "Profile updated successfully.", "guardian_email": student.guardian_email})
            
        return Response({"detail": "No valid fields provided for update."}, status=status.HTTP_400_BAD_REQUEST)


"""
Auth API Views for the Portal REST API.

Endpoints provided:
  GET  /api/auth/me/           → Returns the logged-in user's profile + role-specific details
  POST /api/auth/logout/       → Blacklists the refresh token (client should discard access token)
  GET  /api/student/dashboard/ → Returns student dashboard data (grades, attendance, etc.)
"""



