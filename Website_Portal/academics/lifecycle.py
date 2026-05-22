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
            return False, "Cannot seal term: Results and Report Cards must be formally published to students first."

        # 3. Third Term Strict Progression Policy
        if term.term == 'THIRD_TERM':
            # End-of-year closure REQUIRES promotion decisions for all students
            students_count = StudentEnrollment.objects.filter(
                academic_year=term.year, 
                is_current=True, 
                status='ACTIVE'
            ).count()
            
            decided_count = PromotionDecision.objects.filter(
                from_enrollment__academic_year=term.year
            ).count()

            if decided_count < students_count:
                return False, f"Strict Progression Failure: {students_count - decided_count} students are missing promotion decisions. The Third Term cannot be sealed until every student has a defined destination for the next academic year."

            # Verify that those marked for promotion have a 'to_form' assigned
            orphaned_promotions = PromotionDecision.objects.filter(
                from_enrollment__academic_year=term.year,
                decision='PROMOTE',
                to_form__isnull=True
            ).count()
            
            if orphaned_promotions > 0:
                return False, f"Incomplete Promotion Data: {orphaned_promotions} students are marked for promotion but have no 'Next Form' assigned. Please calibrate the promotion path before sealing the term."

        with transaction.atomic():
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
            GradeResult.objects.filter(term=term).update(entry_status=GradeResult.EntryStatus.COMPLETE)

        return True, f"Term {term} has been successfully closed and locked."

    @staticmethod
    def get_deactivation_checklist(term):
        """
        Calculates institutional readiness for term closure.
        """
        # 1. Grade Integrity
        draft_grades = GradeResult.objects.filter(term=term, entry_status='DRAFT').count()
        
        # 2. Financial Pulse
        from finance.models import Transaction
        pending_payments = Transaction.objects.filter(term=term, status='PENDING').count()

        return {
            'is_safe': draft_grades == 0 and pending_payments == 0,
            'blockers': {
                'draft_grades': draft_grades,
                'pending_payments': pending_payments
            }
        }

class YearRolloverManager:
    """
    Handles high-stakes end-of-year archiving and promotions.
    """

    @staticmethod
    def archive_year(year):
        """
        Closes the entire academic year.
        """
        if year.year_status == AcademicYear.AcademicYearStatus.ARCHIVED:
            return False, "Year is already archived."

        # Strict Progression Validation: ONLY block on pending promotions
        checklist = YearRolloverManager.get_deactivation_checklist(year)
        if checklist['blockers']['pending_promotions'] > 0:
            return False, f"Strict Progression Failure: {checklist['blockers']['pending_promotions']} students are missing promotion decisions. All students must be promoted or repeated before total archiving."

        with transaction.atomic():
            # Close all terms in the year
            AcademicTerm.objects.filter(year=year).update(
                is_active=False,
                is_locked=True
            )

            # Archive the year
            year.is_active = False
            year.year_status = AcademicYear.AcademicYearStatus.ARCHIVED
            year.archived_at = timezone.now()
            year.ended_at = timezone.now().date()
            year._archiving_in_progress = True
            year.save()

        return True, f"Academic Year {year} has been archived."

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
                is_active=False,
                is_locked=True
            )

            # 2. Handle missing promotions
            # Identify current students missing decisions
            current_students_count = StudentEnrollment.objects.filter(academic_year=year, is_current=True, status='ACTIVE').count()
            decided_count = PromotionDecision.objects.filter(from_enrollment__academic_year=year).count()
            
            if decided_count < current_students_count:
                # We need a next year to generate recommendations. 
                # If none exists, we create a placeholder for the immediate next session.
                next_year = AcademicYear.objects.filter(year__gt=year.year).order_by('year').first()
                if not next_year:
                    # Construct a guess for the next year label and bounds
                    import re
                    from datetime import timedelta
                    match = re.search(r'(\d{4})/(\d{4})', year.year)
                    if match:
                        next_label = f"{int(match.group(1))+1}/{int(match.group(2))+1}"
                    else:
                        next_label = f"{timezone.now().year}/{timezone.now().year+1}"
                    
                    s_date = year.ended_at or timezone.now().date()
                    e_date = s_date + timedelta(days=365)
                    
                    next_year = AcademicYear.objects.create(
                        school=year.school,
                        year=next_label,
                        is_active=False,
                        year_status='INACTIVE',
                        starts_at=s_date,
                        ended_at=e_date
                    )
                
                YearRolloverManager.generate_recommendations(year)

            # 3. Archive the year
            year.is_active = False
            year.year_status = AcademicYear.AcademicYearStatus.ARCHIVED
            year.archived_at = timezone.now()
            year.ended_at = timezone.now().date()
            year._archiving_in_progress = True
            year.save()

        return True, f"Emergency Archival Complete: {year} is now closed and student progressions have been initialized."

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
            academic_year=year,
            is_current=True,
            status='ACTIVE'
        ).select_related('student', 'form')

        # 2. Identify the likely next year (the one after the current year being archived)
        # Assuming years are chronological or the user has created the next year record.
        next_year = AcademicYear.objects.filter(year__gt=year.year).order_by('year').first()
        if not next_year:
            return False, "Incoming Academic Year not found. Please create the next Year record first."

        count = 0
        with transaction.atomic():
            for enrollment in current_enrollments:
                # Check if a decision already exists to avoid duplicates
                if PromotionDecision.objects.filter(student=enrollment.student, from_enrollment=enrollment, to_academic_year=next_year).exists():
                    continue

                next_form = enrollment.form.next_form
                
                # Default Logic: 
                # - If next_form exists: PROMOTE
                # - If no next_form (and e.g. it's JHS 3): COMPLETE (Graduated)
                decision_type = PromotionDecision.Decision.PROMOTE if next_form else PromotionDecision.Decision.COMPLETE
                
                PromotionDecision.objects.create(
                    school=year.school,
                    student=enrollment.student,
                    from_enrollment=enrollment,
                    from_form=enrollment.form,
                    to_academic_year=next_year,
                    to_form=next_form,
                    decision=decision_type,
                    remarks="System Automated Recommendation"
                )
                count += 1

        return True, f"Generated promotion recommendations for {count} students transitioning to {next_year}."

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
            decision__in=['PROMOTE', 'REPEAT', 'COMPLETE']
        )

        count = 0
        with transaction.atomic():
            for dec in decisions:
                # 1. Idempotency Check: Does the student already have an enrollment for this target year?
                existing = StudentEnrollment.objects.filter(
                    student=dec.student,
                    academic_year=dec.to_academic_year
                ).exists()
                
                if existing:
                    dec.is_applied = True
                    dec.save()
                    continue

                # 2. Deactivate old enrollment
                StudentEnrollment.objects.filter(
                    student=dec.student,
                    is_current=True
                ).update(
                    is_current=False, 
                    status=dec.decision,
                    ended_at=timezone.now().date()
                )

                # 3. Create new enrollment (if they aren't graduating)
                if dec.decision in ['PROMOTE', 'REPEAT']:
                    StudentEnrollment.objects.create(
                        school=dec.school,
                        student=dec.student,
                        academic_year=dec.to_academic_year,
                        form=dec.to_form if dec.decision == 'PROMOTE' else dec.from_form,
                        department=dec.to_form.department if dec.decision == 'PROMOTE' else dec.from_form.department,
                        is_current=True,
                        status='ACTIVE',
                        started_at=dec.to_academic_year.starts_at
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
        # 1. Unlocked Terms check
        unlocked_terms = AcademicTerm.objects.filter(year=year, is_locked=False).count()

        # 2. Promotion check
        from students.models import StudentEnrollment, PromotionDecision
        students_count = StudentEnrollment.objects.filter(academic_year=year, is_current=True).count()
        decided_count = PromotionDecision.objects.filter(from_enrollment__academic_year=year).count()
        pending_promotions = students_count - decided_count

        return {
            'is_safe': pending_promotions == 0,
            'blockers': {
                'unlocked_terms': unlocked_terms, # Kept for UI info, but not a strict blocker for archive_year
                'pending_promotions': max(0, pending_promotions)
            }
        }
