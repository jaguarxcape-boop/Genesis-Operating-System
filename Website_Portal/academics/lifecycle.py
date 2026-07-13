from django.db import transaction
from django.utils import timezone
from .models import AcademicTerm, AcademicYear, GradeResult
from students.models import StudentEnrollment, PromotionDecision


class TermRolloverManager:
    """
    Handles the closure of an academic term and preparation for the next.
    """

    @staticmethod
    def close_term(term, operator_user, transition_date=None):
        """
        Officially closes and LOCKS a term.
        """
        if term.is_locked:
            return False, "Term is already locked."

        if not term.results_released or not term.report_cards_released:
            return (
                False,
                "Cannot seal term: Results and Report Cards must be formally published to students first.",
            )

        # Resolve active students for audits
        active_student_ids = list(
            StudentEnrollment.objects.filter(
                academic_year=term.year,
                is_current=True,
                status="ACTIVE",
            ).values_list("student_id", flat=True)
        )

        # 0.1 Grade Completeness Check
        incomplete_grades = (
            GradeResult.objects.filter(term=term)
            .exclude(entry_status="COMPLETE")
            .count()
        )
        if incomplete_grades > 0:
            return (
                False,
                f"Cannot seal term: There are {incomplete_grades} incomplete/draft grade entries. All grades must be marked COMPLETE first.",
            )

        # 0.2 Remarks Completeness Check
        from academics.models import ClassTeacherRemark

        expected_remarks = len(active_student_ids)
        complete_remarks = ClassTeacherRemark.objects.filter(
            term=term, status="COMPLETE"
        ).count()
        if complete_remarks < expected_remarks:
            return (
                False,
                f"Cannot seal term: Missing teacher remarks. {expected_remarks - complete_remarks} active students do not have completed remarks for this term.",
            )

        # 0.3 Attendance completeness guard (before sealing/locking)
        # Requirement: all active students must have attendance recorded for all OPEN days in this term.
        from attendance.models import StudentAttendanceRecord
        from attendance.models import SchoolCalendarDay

        open_day_ids = list(
            SchoolCalendarDay.objects.filter(
                term=term,
                day_status=SchoolCalendarDay.DayStatus.OPEN,
            ).values_list("id", flat=True)
        )

        if open_day_ids and active_student_ids:
            # Query existing attendance for (student, calendar_day)
            existing_pairs = set(
                StudentAttendanceRecord.objects.filter(
                    session__term=term,
                    student_id__in=active_student_ids,
                    session__calendar_day_id__in=open_day_ids,
                    is_current=True,
                    attendance_status__in=[
                        StudentAttendanceRecord.AttendanceStatus.PRESENT,
                        StudentAttendanceRecord.AttendanceStatus.LATE,
                        StudentAttendanceRecord.AttendanceStatus.ABSENT,
                        StudentAttendanceRecord.AttendanceStatus.MEDICAL,
                    ],
                ).values_list("student_id", "session__calendar_day_id")
            )

            missing_examples = 0
            missing_pair_sample = None
            for sid in active_student_ids:
                for did in open_day_ids:
                    if (sid, did) not in existing_pairs:
                        missing_examples += 1
                        if not missing_pair_sample:
                            missing_pair_sample = (sid, did)
                        if missing_examples >= 1:
                            break
                if missing_examples >= 1:
                    break

            if missing_examples >= 1:
                # Build a detailed breakdown grouped by teacher/class (form assignment)
                from staff.models import FormAssignmentToTeacher

                # Determine teacher assignment scope for this term
                form_assignments = FormAssignmentToTeacher.objects.filter(
                    term=term, is_active=True
                ).select_related("form", "teacher__user", "form__department")

                # Open-day attendance recorded count per (student, day)
                # We'll compute "missing count per form" as:
                #   missing_students = number of active students in that form who
                #   are missing ANY attendance record across the OPEN days.
                # Also include up to 5 examples of missing (student_id, calendar_day_id).
                missing_examples_list = []

                # Preload enrollments for this term
                enrollments_qs = StudentEnrollment.objects.filter(
                    academic_year=term.year,
                    is_current=True,
                    status="ACTIVE",
                ).select_related("form", "student__user")

                missing_by_form = {}
                for enr in enrollments_qs:
                    sid = enr.student_id
                    form_id = enr.form_id

                    # Find if student is missing attendance for any open day
                    student_missing = None
                    for did in open_day_ids:
                        if (sid, did) not in existing_pairs:
                            student_missing = did
                            break

                    if student_missing is not None:
                        missing_by_form.setdefault(form_id, 0)
                        missing_by_form[form_id] += 1
                        if len(missing_examples_list) < 5:
                            missing_examples_list.append(
                                {
                                    "student_id": sid,
                                    "calendar_day_id": student_missing,
                                }
                            )

                # Map form_id -> teacher info (choose the first assignment for that form)
                form_assignment_map = {}
                for fa in form_assignments:
                    form_assignment_map.setdefault(fa.form_id, fa)

                lines = []
                lines.append(
                    "Attendance incomplete: missing attendance records for active students in this term."
                )
                if missing_examples_list:
                    lines.append(
                        "Examples (student_id, calendar_day_id): "
                        + ", ".join(
                            [
                                f"({e['student_id']}, {e['calendar_day_id']})"
                                for e in missing_examples_list
                            ]
                        )
                    )

                # Emit per class breakdown
                for form_id, missing_count in sorted(
                    missing_by_form.items(), key=lambda x: x[1], reverse=True
                ):
                    fa = form_assignment_map.get(form_id)
                    teacher_name = "N/A"
                    if (
                        fa
                        and getattr(fa, "teacher", None)
                        and getattr(fa.teacher, "user", None)
                    ):
                        teacher_name = fa.teacher.user.get_full_name()

                    form_name = "N/A"
                    if fa and getattr(fa, "form", None):
                        form_name = fa.form.name

                    lines.append(
                        f"- Class/Form: {form_name} (form_id={form_id}) | Teacher: {teacher_name} | Missing students: {missing_count}"
                    )

                return (False, "\n".join(lines))

        # 1. Third Term Strict Progression Policy
        if term.term == "THIRD_TERM":
            students_count = StudentEnrollment.objects.filter(
                academic_year=term.year, is_current=True, status="ACTIVE"
            ).count()

            decided_count = PromotionDecision.objects.filter(
                from_enrollment__academic_year=term.year
            ).count()

            if decided_count < students_count:
                return (
                    False,
                    f"Strict Progression Failure: {students_count - decided_count} students are missing promotion decisions. The Third Term cannot be sealed until every student has a defined destination for the next academic year.",
                )

            orphaned_promotions = PromotionDecision.objects.filter(
                from_enrollment__academic_year=term.year,
                decision="PROMOTE",
                to_form__isnull=True,
            ).count()

            if orphaned_promotions > 0:
                return (
                    False,
                    f"Incomplete Promotion Data: {orphaned_promotions} students are marked for promotion but have no 'Next Form' assigned. Please calibrate the promotion path before sealing the term.",
                )

        with transaction.atomic():
            # Carry forward unserved SEVERE or MAJOR disciplinary infractions to next term (clean slate termly 1A)
            if term.term != 'THIRD_TERM':
                next_term = AcademicTerm.objects.filter(
                    year=term.year,
                    term='SECOND_TERM' if term.term == 'FIRST_TERM' else 'THIRD_TERM'
                ).first()
                if next_term:
                    from students.models import DisciplinaryIncident
                    unserved_incidents = DisciplinaryIncident.objects.filter(
                        term=term,
                        is_served=False,
                        severity__in=['MAJOR', 'SEVERE']
                    )
                    for incident in unserved_incidents:
                        incident.term = next_term
                        incident.save(update_fields=['term'])

            # 1. Update term status
            term.is_active = False
            term.is_locked = True
            if transition_date:
                term.ended_at = transition_date
            else:
                term.ended_at = timezone.now().date()
            term.save()

            # 2. Strict Locking of all grades
            # This prevents any further edits to individual grade results in this term.
            GradeResult.objects.filter(term=term).update(
                entry_status=GradeResult.EntryStatus.COMPLETE
            )

            # 3. Third-term atomic year archival:
            # if final term is being sealed, archive the year in the same transaction.
            if term.term == "THIRD_TERM":
                archive_success, archive_message, blockers = (
                    YearRolloverManager.archive_year(term.year)
                )
                if not archive_success:
                    blockers_msg = ", ".join(
                        [f"{k}={v}" for k, v in (blockers or {}).items() if v]
                    )
                    return (
                        False,
                        f"Term was not sealed because year archiving failed: {archive_message}"
                        + (f" Blockers: {blockers_msg}" if blockers_msg else ""),
                    )
                return (
                    True,
                    f"Term {term} has been successfully closed and locked. Academic Year {term.year} has also been archived.",
                )

        return True, f"Term {term} has been successfully closed and locked."

    @staticmethod
    def get_deactivation_checklist(term):
        """
        Calculates institutional readiness for term closure.
        """
        # 1. Grade Integrity
        draft_grades = GradeResult.objects.filter(
            term=term, entry_status="DRAFT"
        ).count()

        # 2. Financial Pulse
        from finance.models import Transaction

        pending_payments = Transaction.objects.filter(
            term=term, status="PENDING"
        ).count()

        return {
            "is_safe": draft_grades == 0 and pending_payments == 0,
            "blockers": {
                "draft_grades": draft_grades,
                "pending_payments": pending_payments,
            },
        }


class YearRolloverManager:
    """
    Handles high-stakes end-of-year archiving and promotions.
    """

    # Website_Portal/academics/lifecycle.py

    @staticmethod
    def seal_and_archive_third_term(year, operator=None):
        """
        Atomically seals Third Term and Archives the Year if Form 3 prerequisites pass.
        """
        from academics.models import AcademicTerm

        # 1. GUARD: Ensure this is specifically the Third Term/Form 3 scenario
        third_term = AcademicTerm.objects.filter(
            year=year, term=AcademicTerm.AcademicTermChoices.THIRD_TERM
        ).first()

        if not third_term:
            return False, "Not a Third Term year.", {}

        if third_term.is_locked:
            return False, "Third Term is already sealed.", {}

        # 2. GUARD: Run the Pre-Flight Checklist
        checklist = YearRolloverManager.get_deactivation_checklist(year)
        if not checklist["is_safe"]:
            return (
                False,
                "Pre-flight checks failed. Resolve blockers first.",
                checklist["blockers"],
            )

        # 3. ATOMIC EXECUTION
        with transaction.atomic():
            # Seal the Third Term
            third_term.is_active = False
            third_term.is_locked = True
            third_term.ended_at = timezone.now().date()
            third_term.save(update_fields=["is_active", "is_locked", "ended_at"])

            # Archive the Year
            year.is_active = False
            year.year_status = AcademicYear.AcademicYearStatus.ARCHIVED
            year.archived_at = timezone.now()
            year.save(update_fields=["is_active", "year_status", "archived_at"])

        return True, "Third Term sealed and Year archived atomically.", {}

    @staticmethod
    def archive_year(year):
        """
        Closes the entire academic year.
        Strict rule: only allow year archiving when THIRD_TERM is sealed/locked.
        """
        # Strict progression policy: year archive only after THIRD_TERM is locked
        third_term = AcademicTerm.objects.filter(
            year=year,
            term=AcademicTerm.AcademicTermChoices.THIRD_TERM,
        ).first()

        if not third_term or not third_term.is_locked:
            return (
                False,
                "Academic year can only be archived after THIRD_TERM has been sealed/locked.",
                {},
            )

        if year.year_status == AcademicYear.AcademicYearStatus.ARCHIVED:
            return False, "Year is already archived.", {}

        # Strict Progression Validation: Block on ANY missing records
        checklist = YearRolloverManager.get_deactivation_checklist(year)
        if not checklist["is_safe"]:
            blockers_msg = []
            if checklist["blockers"]["pending_promotions"] > 0:
                blockers_msg.append(
                    f"{checklist['blockers']['pending_promotions']} missing promotion decisions."
                )
            if checklist["blockers"]["invalid_promotions"] > 0:
                blockers_msg.append(
                    f"{checklist['blockers']['invalid_promotions']} invalid promotions (no destination form)."
                )
            if checklist["blockers"]["missing_next_year"] > 0:
                blockers_msg.append("No Academic Year created for the next session.")
            if checklist["blockers"]["unlocked_terms"] > 0:
                blockers_msg.append(
                    f"{checklist['blockers']['unlocked_terms']} unlocked term(s)."
                )
            if checklist["blockers"]["incomplete_grades"] > 0:
                blockers_msg.append(
                    f"{checklist['blockers']['incomplete_grades']} incomplete grade entries."
                )
            if checklist["blockers"]["missing_attendance"] > 0:
                blockers_msg.append(
                    f"{checklist['blockers']['missing_attendance']} missing or unsubmitted class attendance sessions."
                )
            if checklist["blockers"]["missing_remarks"] > 0:
                blockers_msg.append(
                    f"{checklist['blockers']['missing_remarks']} missing class teacher remarks."
                )

            return (
                False,
                "Strict Pre-Flight Check Failed. " + " ".join(blockers_msg),
                checklist["blockers"],
            )

        with transaction.atomic():
            # Close all terms in the year
            AcademicTerm.objects.filter(year=year).update(
                is_active=False, is_locked=True
            )

            # Archive the year
            year.is_active = False
            year.year_status = AcademicYear.AcademicYearStatus.ARCHIVED
            year.archived_at = timezone.now()
            # Safe fix: do not mutate year.ended_at (immutable once active).
            year._archiving_in_progress = True
            year.save()

        return True, f"Academic Year {year} has been archived.", {}

    @staticmethod
    def force_archive(year):
        """
        Emergency Archival: Force-locks everything and auto-promotes missing students.
        Used for recovering from deadlocks in setup or transitions.
        """
        if year.year_status == AcademicYear.AcademicYearStatus.ARCHIVED:
            return False, "Year is already archived."

        with transaction.atomic():
            # 1. Force Lock all terms
            AcademicTerm.objects.filter(year=year).update(
                is_active=False, is_locked=True
            )

            # 2. Handle missing promotions
            # Identify current students missing decisions
            current_students_count = StudentEnrollment.objects.filter(
                academic_year=year, is_current=True, status="ACTIVE"
            ).count()
            decided_count = PromotionDecision.objects.filter(
                from_enrollment__academic_year=year
            ).count()

            if decided_count < current_students_count:
                # We need a next year to generate recommendations.
                # If none exists, we create a placeholder for the immediate next session.
                next_year = (
                    AcademicYear.objects.filter(year__gt=year.year)
                    .order_by("year")
                    .first()
                )
                if not next_year:
                    # Construct a guess for the next year label and bounds
                    import re
                    from datetime import timedelta

                    match = re.search(r"(\d{4})/(\d{4})", year.year)
                    if match:
                        next_label = (
                            f"{int(match.group(1)) + 1}/{int(match.group(2)) + 1}"
                        )
                    else:
                        next_label = f"{timezone.now().year}/{timezone.now().year + 1}"

                    s_date = year.ended_at or timezone.now().date()
                    e_date = s_date + timedelta(days=365)

                    next_year = AcademicYear.objects.create(
                        school=year.school,
                        year=next_label,
                        is_active=False,
                        year_status="INACTIVE",
                        starts_at=s_date,
                        ended_at=e_date,
                    )

                YearRolloverManager.generate_recommendations(year)

            # 3. Archive the year
            year.is_active = False
            year.year_status = AcademicYear.AcademicYearStatus.ARCHIVED
            year.archived_at = timezone.now()
            # Safe fix: do not mutate year.ended_at (immutable once active).
            year._archiving_in_progress = True
            year.save()

        return (
            True,
            f"Emergency Archival Complete: {year} is now closed and student progressions have been initialized.",
        )

    @staticmethod
    def generate_recommendations(year):
        """
        Creates PromotionDecision stubs for all students currently enrolled in this year.
        Uses the 'next_form' field on SchoolForm as the primary destination.
        """
        from academics.models import SchoolForm
        from students.models import StudentEnrollment, PromotionDecision

        # 1. Identify all current enrollments for the year being closed
        current_enrollments = StudentEnrollment.objects.filter(
            academic_year=year, is_current=True, status="ACTIVE"
        ).select_related("student", "form")

        # 2. Identify the likely next year (the one after the current year being archived)
        # Assuming years are chronological or the user has created the next year record.
        next_year = (
            AcademicYear.objects.filter(year__gt=year.year).order_by("year").first()
        )
        if not next_year:
            return (
                False,
                "Incoming Academic Year not found. Please create the next Year record first.",
            )

        count = 0
        with transaction.atomic():
            for enrollment in current_enrollments:
                # Check if a decision already exists to avoid duplicates
                if PromotionDecision.objects.filter(
                    student=enrollment.student,
                    from_enrollment=enrollment,
                    to_academic_year=next_year,
                ).exists():
                    continue

                next_form = enrollment.form.next_form
                from django.db.models import Sum
                from students.models import DisciplinaryIncident, ConductTransaction

                has_active_severe = DisciplinaryIncident.objects.filter(
                    student=enrollment.student,
                    term__year=year,
                    is_served=False,
                    severity__in=['MAJOR', 'SEVERE']
                ).exists()

                year_demerits = ConductTransaction.objects.filter(
                    student=enrollment.student,
                    term__year=year
                ).aggregate(total=Sum('points'))['total'] or 0

                year_merits = ConductTransaction.objects.filter(
                    student=enrollment.student,
                    term__year=year,
                    points__gt=0
                ).aggregate(total=Sum('points'))['total'] or 0

                is_held = False
                if has_active_severe or year_demerits <= -50:
                    if year_merits >= 20 and year_demerits >= -52:
                        is_held = False
                        remarks = f"Promotion allowed via Merit Override (Merits: +{year_merits}, Net score: {year_demerits})"
                    else:
                        is_held = True
                        remarks = f"Held due to conduct: {year_demerits} net points or active severe infraction."
                else:
                    remarks = "System Automated Recommendation"

                if is_held:
                    decision_type = PromotionDecision.Decision.HELD_FOR_CONDUCT
                    to_form = None
                else:
                    decision_type = (
                        PromotionDecision.Decision.PROMOTE
                        if next_form
                        else PromotionDecision.Decision.COMPLETE
                    )
                    to_form = next_form

                PromotionDecision.objects.create(
                    school=year.school,
                    student=enrollment.student,
                    from_enrollment=enrollment,
                    from_form=enrollment.form,
                    to_academic_year=next_year,
                    to_form=to_form,
                    decision=decision_type,
                    remarks=remarks,
                )
                count += 1

        return (
            True,
            f"Generated promotion recommendations for {count} students transitioning to {next_year}.",
        )

    @staticmethod
    def apply_promotions(year):
        """
        Applies promotion decisions for students at the end of the year.
        Ensures idempotency by checking for existing enrollments in the destination year.
        """
        from students.models import StudentEnrollment, PromotionDecision

        decisions = PromotionDecision.objects.filter(
            to_academic_year=year,
            is_applied=False,
            decision__in=["PROMOTE", "REPEAT", "COMPLETE"],
        )

        count = 0
        with transaction.atomic():
            for dec in decisions:
                # 1. Idempotency Check: Does the student already have an enrollment for this target year?
                existing = StudentEnrollment.objects.filter(
                    student=dec.student, academic_year=dec.to_academic_year
                ).exists()

                if existing:
                    dec.is_applied = True
                    dec.save()
                    continue

                # 2. Deactivate old enrollment
                StudentEnrollment.objects.filter(
                    student=dec.student, is_current=True
                ).update(
                    is_current=False,
                    status=dec.decision,
                    ended_at=timezone.now().date(),
                )

                # 3. Create new enrollment (if they aren't graduating)
                if dec.decision in ["PROMOTE", "REPEAT"]:
                    StudentEnrollment.objects.create(
                        school=dec.school,
                        student=dec.student,
                        academic_year=dec.to_academic_year,
                        form=dec.to_form
                        if dec.decision == "PROMOTE"
                        else dec.from_form,
                        department=dec.to_form.department
                        if dec.decision == "PROMOTE"
                        else dec.from_form.department,
                        is_current=True,
                        status="ACTIVE",
                        started_at=dec.to_academic_year.starts_at,
                    )

                # 4. Mark decision as applied
                dec.is_applied = True
                dec.applied_at = timezone.now()
                dec.save()
                count += 1

        return True, f"Successfully executed transitions for {count} students."

    @staticmethod
    def get_deactivation_checklist(year):
        """
        Headmaster's Pre-Flight Check for Year Closure.
        """
        from students.models import StudentEnrollment, PromotionDecision
        from attendance.models import ClassAttendanceSession, SchoolCalendarDay
        from staff.models import FormAssignmentToTeacher
        from academics.models import AcademicTerm, GradeResult, ClassTeacherRemark

        # 1. Unlocked Terms check
        unlocked_terms = AcademicTerm.objects.filter(year=year, is_locked=False).count()

        # 2. Promotion check
        active_enrollments = StudentEnrollment.objects.filter(
            academic_year=year, is_current=True, status="ACTIVE"
        )
        students_count = active_enrollments.count()
        decided_count = PromotionDecision.objects.filter(
            from_enrollment__academic_year=year
        ).count()
        pending_promotions = max(0, students_count - decided_count)

        # 3. Invalid Promotions Check (Promoted without a destination form)
        invalid_promotions = PromotionDecision.objects.filter(
            from_enrollment__academic_year=year,
            decision="PROMOTE",
            to_form__isnull=True,
        ).count()

        # 4. Next Year Exists
        next_year_exists = AcademicYear.objects.filter(year__gt=year.year).exists()
        missing_next_year = 0 if next_year_exists else 1

        # 5. Grades Integrity Check (Missing or incomplete grades for active students)
        # Check for any DRAFT or EMPTY grades in the year
        incomplete_grades = (
            GradeResult.objects.filter(term__year=year)
            .exclude(entry_status="COMPLETE")
            .count()
        )

        # 6. Attendance Integrity Check (operationally applicable expectation)
        # IMPORTANT:
        # Allow late-joining schools (joining in THIRD_TERM) to archive the academic year
        # even if earlier terms (FIRST/SECOND) never had attendance days generated.
        #
        # We consider a term "operationally applicable" for attendance only if OPEN
        # calendar days exist for that term & school. If there are no OPEN days,
        # then attendance sessions for that term should not block year archiving.
        missing_attendance = 0
        terms = AcademicTerm.objects.filter(year=year)

        for term in terms:
            open_days_count = SchoolCalendarDay.objects.filter(
                school=year.school,
                term=term,
                day_status="OPEN",
            ).count()

            # If the term has no generated OPEN days, it is treated as non-existent
            # from an operational perspective for this school.
            if open_days_count <= 0:
                continue

            expected_sessions = ClassAttendanceSession.objects.filter(
                school=year.school,
                term=term,
            ).count()

            if expected_sessions <= 0:
                continue

            submitted_sessions = ClassAttendanceSession.objects.filter(
                school=year.school,
                term=term,
                is_submitted=True,
            ).count()

            if submitted_sessions < expected_sessions:
                missing_attendance += expected_sessions - submitted_sessions

        # 7. Remarks Integrity Check
        # Only count terms that are operationally applicable — i.e. terms where OPEN
        # calendar days were actually generated for this school. This mirrors the
        # attendance check above and prevents late-joining schools (e.g. onboarded
        # in Term 3) from being blocked by remarks expected for terms they never ran.
        applicable_terms = [
            t
            for t in terms
            if SchoolCalendarDay.objects.filter(
                school=year.school,
                term=t,
                day_status=SchoolCalendarDay.DayStatus.OPEN,
            ).exists()
        ]
        expected_remarks = students_count * len(applicable_terms)
        complete_remarks = ClassTeacherRemark.objects.filter(
            term__in=applicable_terms, status="COMPLETE"
        ).count()
        missing_remarks = max(0, expected_remarks - complete_remarks)

        # Combine blockers
        blockers = {
            "unlocked_terms": unlocked_terms,
            "pending_promotions": pending_promotions,
            "invalid_promotions": invalid_promotions,
            "missing_next_year": missing_next_year,
            "incomplete_grades": incomplete_grades,
            "missing_attendance": missing_attendance,
            "missing_remarks": missing_remarks,
        }

        is_safe = sum(blockers.values()) == 0

        return {"is_safe": is_safe, "blockers": blockers}
