from django.db.models.signals import post_save
from django.dispatch import receiver
from students.models import StudentProfile, StudentEnrollment
from academics.models import AcademicTerm
from .models import StudentLedgerAccount
from .engine import InvoiceGenerator

@receiver(post_save, sender=StudentProfile)
def ensure_student_ledger(sender, instance, created, **kwargs):
    """
    Ensures every student has a financial ledger account as soon as they are registered.
    Ghosted/Deactivated for now.
    """
    # if created:
    #     StudentLedgerAccount.objects.get_or_create(
    #         student=instance,
    #         defaults={'school': instance.school}
    #     )
    pass

@receiver(post_save, sender=StudentEnrollment)
def auto_invoice_on_enrollment(sender, instance, created, **kwargs):
    """
    Triggers instant billing for a student when they are enrolled in a form/year.
    Only applies if the enrollment is for the currently active term's academic year.
    Ghosted/Deactivated for now.
    """
    # if created and instance.status == 'ACTIVE':
    #     # Resolve active term for this school
    #     active_term = AcademicTerm.objects.filter(
    #         school=instance.school, 
    #         is_active=True
    #     ).first()
    # 
    #     # If the student is being enrolled in the academic year that matches the active term
    #     if active_term and instance.academic_year == active_term.year:
    #         InvoiceGenerator.apply_fees_to_student(
    #             student=instance.student,
    #             term=active_term,
              #   form=instance.form
    #         )
    pass
