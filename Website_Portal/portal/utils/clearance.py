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
    
    # 2. Disciplinary Sanction Block (Ghosted/Commented out for now)
    # from students.models import DisciplinaryIncident
    # active_severe = DisciplinaryIncident.objects.filter(
    #     student=student,
    #     is_served=False,
    #     severity__in=['MAJOR', 'SEVERE']
    # ).exists()
    # if active_severe:
    #     return {
    #         'cleared': False,
    #         'type': 'DISCIPLINARY',
    #         'message': "Your results are withheld due to outstanding severe disciplinary sanctions. Please contact the administration office."
    #     }
    
    # 2. Debt Check (Automated) (Ghosted/Commented out for now)
    # # The school determines their own grace period/threshold
    # threshold = student.school.results_withholding_threshold or Decimal('0.00')
    # 
    # # Check if the student has a ledger account
    # ledger = getattr(student, 'ledger', None)
    # balance = ledger.balance if ledger else Decimal('0.00')
    # 
    # # balance < 0 means debt. We block if debt > threshold.
    # # e.g. balance = -50, threshold = 10 -> -50 < -10 is True -> Block.
    # if balance < -threshold:
    #     return {
    #         'cleared': False,
    #         'type': 'DEBT',
    #         'balance': float(abs(balance)),
    #         'message': f"Access restricted due to outstanding arrears of GH₵{abs(balance):.2f}. Please visit the accounts office."
    #     }
    
    # Disciplinary and Financial debt blocks are deactivated (ghosted) for now.
    return {'cleared': True}
