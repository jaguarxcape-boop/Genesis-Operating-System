from decimal import Decimal

def get_student_clearance(student):
    """
    Evaluates if a student is cleared to view their academic results.
    Checks for manual administrative blocks, automated financial debt thresholds, and active severe disciplinary blocks.
    """
    # 1. Manual Block takes precedence
    if student.manual_results_block:
        return {
            'cleared': False,
            'type': 'ADMINISTRATIVE',
            'message': student.withholding_message or "Your results are withheld for administrative reasons. Please contact the administration office."
        }
    
    # 2. Disciplinary Sanction Block
    from students.models import DisciplinaryIncident
    active_severe = DisciplinaryIncident.objects.filter(
        student=student,
        is_served=False,
        severity__in=['MAJOR', 'SEVERE']
    ).exists()
    if active_severe:
        return {
            'cleared': False,
            'type': 'DISCIPLINARY',
            'message': "Your results are withheld due to outstanding severe disciplinary sanctions. Please contact the administration office."
        }
    
    # 3. Debt Check
    try:
        # Import dynamically to avoid circular imports during app initialization
        from finance.profile_models import StudentFinancialProfile
        profile = StudentFinancialProfile.objects.filter(student=student).first()
        if profile and profile.outstanding_balance > 0:
            return {
                'cleared': False,
                'type': 'FINANCIAL',
                'message': "Your results are withheld due to outstanding fee arrears. Please settle your account to view your report card.",
                'balance': profile.outstanding_balance
            }
    except ImportError:
        pass # Finance module might not be installed or enabled
        
    return {'cleared': True}
