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
            year.save()

        return True, f"Academic Year {year} has been archived."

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
            'is_safe': unlocked_terms == 0 and pending_promotions == 0,
            'blockers': {
                'unlocked_terms': unlocked_terms,
                'pending_promotions': max(0, pending_promotions)
            }
        }
