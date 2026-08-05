import logging
from django.db import transaction
from django.utils import timezone
from students.models import StudentProfile
from finance.billing_models import FeeStructure, StudentCharge, FeeItem
from finance.profile_models import FinancialAuditLog

logger = logging.getLogger('genesis_os_audit')

class ChargeGenerationService:
    """
    Service responsible for generating charges for a given fee structure.
    Optimized for Render Free Tier (memory efficient chunking, batch inserts).
    """

    @classmethod
    def preview_charges(cls, fee_structure_id, school):
        """
        Returns a summary of how many students will be charged and total potential charges.
        Used by the Wizard to display a preview before actual generation.
        """
        try:
            fee_structure = FeeStructure.unfiltered_objects.select_related('department', 'school_form', 'academic_year', 'term').prefetch_related('items').get(
                id=fee_structure_id, school=school
            )
        except FeeStructure.DoesNotExist:
            return {"error": "Fee structure not found."}

        from django.db.models import Sum
        if fee_structure.department:
            active_students_qs = StudentProfile.unfiltered_objects.filter(
                school=school,
                form__department=fee_structure.department,
                is_active=True
            )
            dept_name = fee_structure.department.name.replace('_', ' ').title()
            target_name = f"{dept_name} Department"
        else:
            active_students_qs = StudentProfile.unfiltered_objects.filter(
                school=school,
                form=fee_structure.school_form,
                is_active=True
            )
            target_name = fee_structure.school_form.name if fee_structure.school_form else "Unassigned Class"

        student_count = active_students_qs.count()
        items = FeeItem.unfiltered_objects.filter(fee_structure=fee_structure)
        total_items = items.count()

        total_amount_per_student = items.aggregate(total=Sum('amount'))['total'] or 0
        total_charge_amount = student_count * total_amount_per_student

        return {
            "student_count": student_count,
            "student_ids": list(active_students_qs.values_list('id', flat=True)),
            "total_items": total_items,
            "total_charge_amount": total_charge_amount,
            "academic_year": fee_structure.academic_year.year,
            "term": fee_structure.term.get_term_display(),
            "form": target_name
        }

    @classmethod
    def generate_charges_for_structure(cls, fee_structure_id, user, school, student_ids=None):
        """
        Generates StudentCharge records for all active students in the specified department or form.
        Auto-provisions StudentFinancialProfile if missing, and prevents duplicate billing.
        Memory efficient implementation using chunking and bulk_create.
        """
        try:
            fee_structure = FeeStructure.unfiltered_objects.select_related('academic_year', 'term', 'department', 'school_form').get(
                id=fee_structure_id, school=school
            )
        except FeeStructure.DoesNotExist:
            return 0, "Fee structure not found."

        items = list(FeeItem.unfiltered_objects.select_related('fee_category').filter(fee_structure=fee_structure))
        if not items:
            return 0, "Fee structure has no items."

        # Fetch students efficiently
        if fee_structure.department:
            active_students_qs = StudentProfile.unfiltered_objects.select_related('financial_profile').filter(
                school=school,
                form__department=fee_structure.department,
                is_active=True
            )
        else:
            active_students_qs = StudentProfile.unfiltered_objects.select_related('financial_profile').filter(
                school=school,
                form=fee_structure.school_form,
                is_active=True
            )

        if student_ids is not None:
            active_students_qs = active_students_qs.filter(id__in=student_ids)

        student_count = active_students_qs.count()

        charges_to_create = []
        batch_size = 2
        total_created = 0
        today = timezone.now().date()

        # Get existing charges for this term to prevent duplicates in memory
        existing_charges_set = set(
            StudentCharge.unfiltered_objects.filter(
                school=school,
                academic_year=fee_structure.academic_year,
                term=fee_structure.term
            ).values_list('student_profile_id', 'fee_category_id')
        )

        from decimal import Decimal
        from django.db.models import F
        from finance.profile_models import StudentFinancialProfile

        profile_added_amounts = {}

        with transaction.atomic():
            # Process in chunks using .iterator()
            for student in active_students_qs.iterator(chunk_size=2):
                fin_profile = getattr(student, 'financial_profile', None)
                if not fin_profile:
                    from finance.numbering import FinanceNumberingService, DocumentType
                    account_num = FinanceNumberingService.generate_number(school=school, document_type=DocumentType.ACCOUNT)
                    fin_profile, _ = StudentFinancialProfile.objects.get_or_create(
                        school=school,
                        student=student,
                        defaults={'account_number': account_num}
                    )

                fin_profile_id = fin_profile.id

                for item in items:
                    # Skip if already exists
                    if (fin_profile_id, item.fee_category_id) in existing_charges_set:
                        continue

                    charges_to_create.append(StudentCharge(
                        school=school,
                        student_profile_id=fin_profile_id,
                        fee_category=item.fee_category,
                        academic_year=fee_structure.academic_year,
                        term=fee_structure.term,
                        amount=item.amount,
                        charge_date=today,
                        status=StudentCharge.ChargeStatus.PENDING,
                        notes=f"Auto-generated from {fee_structure}"
                    ))
                    existing_charges_set.add((fin_profile_id, item.fee_category_id))
                    profile_added_amounts[fin_profile_id] = profile_added_amounts.get(fin_profile_id, Decimal('0.00')) + item.amount

                    if len(charges_to_create) >= batch_size:
                        StudentCharge.objects.bulk_create(charges_to_create, ignore_conflicts=True)
                        total_created += len(charges_to_create)
                        charges_to_create = []

            # Create remaining
            if charges_to_create:
                StudentCharge.objects.bulk_create(charges_to_create, ignore_conflicts=True)
                total_created += len(charges_to_create)

            # We need the IDs for the events, so we fetch the newly created charges.
            # Using charge_date, fee_structure, etc to scope it down.
            if total_created > 0:
                from finance.posting_engine import EventDispatcher
                from finance.posting_models import FinancialEventType
                
                # Fetch back the charges just created to emit events
                new_charges = StudentCharge.unfiltered_objects.filter(
                    school=school,
                    academic_year=fee_structure.academic_year,
                    term=fee_structure.term,
                    charge_date=today
                ).select_related('fee_category')

                for charge in new_charges.iterator(chunk_size=1000):
                    EventDispatcher.emit(
                        school=school,
                        event_type=FinancialEventType.STUDENT_CHARGE_APPLIED,
                        source_reference=f"Charge-{charge.id}",
                        payload={
                            "charge_id": str(charge.id),
                            "student_profile_id": str(charge.student_profile_id),
                            "fee_category": charge.fee_category.name,
                            "amount": str(charge.amount),
                            "description": f"Applied {charge.fee_category.name} fee"
                        },
                        performed_by=user
                    )

            # Update outstanding balances on StudentFinancialProfile
            for fin_id, added_amt in profile_added_amounts.items():
                if added_amt > 0:
                    StudentFinancialProfile.objects.filter(id=fin_id).update(
                        outstanding_balance=F('outstanding_balance') + added_amt
                    )

            # Log audit record
            if total_created > 0:
                FinancialAuditLog.objects.create(
                    school=school,
                    user=user,
                    student_profile=None,
                    action="Bulk Charge Generation",
                    previous_values={},
                    new_values={
                        "fee_structure_id": fee_structure.id,
                        "charges_created": total_created,
                        "academic_period": str(fee_structure)
                    }
                )
                logger.info(f"[ChargeEngine] Generated {total_created} charges for {fee_structure}")

        msg = None
        if total_created == 0 and student_count > 0:
            msg = f"0 new charges created. All {student_count} student(s) in this target scope already have existing charges for {fee_structure.term.get_term_display()} ({fee_structure.academic_year.year})."

        return total_created, msg
