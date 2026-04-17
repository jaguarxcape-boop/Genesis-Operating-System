import sys
import os

filepath = r'c:\Users\user\Documents\GitHub\St_Francis_Website_And_Portal\Website_Portal\portal\models.py'

with open(filepath, 'r', encoding='utf-8') as f:
    lines = f.readlines()

new_content = []
for line in lines:
    # 1. Update AcademicTerm
    if 'help_text="Admin-mandated freeze: prevents all grade edits (even for active terms)"' in line:
        new_content.append(line)
        new_content.append('    )\n')
        new_content.append("    grading_criteria = models.ForeignKey(\n")
        new_content.append("        'GradingCriteria', \n")
        new_content.append("        on_delete=models.SET_NULL, \n")
        new_content.append("        null=True, \n")
        new_content.append("        blank=True,\n")
        new_content.append("        related_name='terms',\n")
        new_content.append('        help_text="The grading scheme used for this term."\n')
        new_content.append('    )\n')
        # We need to skip the next line in 'lines' if it was just the closed parenthesis
        continue # Skip the current line being processed because we already handled it? No, wait.
    
    # Actually, let's do more robust replacement
    new_content.append(line)

full_text = "".join(new_content)

# Refactor AcademicTerm (Precise replacement)
target_term = """    is_locked = models.BooleanField(
        default=False,
        help_text="Admin-mandated freeze: prevents all grade edits (even for active terms)"
    )"""
replacement_term = """    is_locked = models.BooleanField(
        default=False,
        help_text="Admin-mandated freeze: prevents all grade edits (even for active terms)"
    )
    grading_criteria = models.ForeignKey(
        'GradingCriteria', 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True,
        related_name='terms',
        help_text="The grading scheme used for this term."
    )"""

full_text = full_text.replace(target_term, replacement_term)

# Refactor GradeResult Fields
target_fields = """    # --- Raw CA Components (Max 15 each with Guardrails) ---
    test_1 = models.DecimalField(
        verbose_name="Test 1 (15)", max_digits=4, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(15)],
        help_text="Max: 15"
    )
    group_work = models.DecimalField(
        verbose_name="Group Work (15)", max_digits=4, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(15)],
        help_text="Max: 15"
    )
    test_2 = models.DecimalField(
        verbose_name="Test 2 (15)", max_digits=4, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(15)],
        help_text="Max: 15"
    )
    project_work = models.DecimalField(
        verbose_name="Project Work (15)", max_digits=4, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(15)],
        help_text="Max: 15"
    )
    
    # --- Raw Exam (Max 100 with Guardrail) ---
    exam_score = models.DecimalField(
        verbose_name="Exam Score (100)", max_digits=4, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
        help_text="Max: 100"
    )"""

replacement_fields = """    # --- Raw CA Components (Flexible Max) ---
    test_1 = models.DecimalField(
        verbose_name="Test 1", max_digits=5, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(500)],
    )
    group_work = models.DecimalField(
        verbose_name="Group Work", max_digits=5, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(500)],
    )
    test_2 = models.DecimalField(
        verbose_name="Test 2", max_digits=5, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(500)],
    )
    project_work = models.DecimalField(
        verbose_name="Project Work", max_digits=5, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(500)],
    )
    
    # --- Raw Exam (Flexible Max) ---
    exam_score = models.DecimalField(
        verbose_name="Exam Score", max_digits=5, decimal_places=1, default=None, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(500)],
    )"""

full_text = full_text.replace(target_fields, replacement_fields)

# Refactor recalculate_totals
target_calc = """        self.entry_status = self.EntryStatus.COMPLETE
        self.ca_weighted = ((self.ca_subtotal / Decimal('60')) * Decimal('50')).quantize(
            Decimal('0.01'),
            rounding=ROUND_HALF_UP,
        )
        self.exam_weighted = ((self.get_decimal_score('exam_score') / Decimal('100')) * Decimal('50')).quantize(
            Decimal('0.01'),
            rounding=ROUND_HALF_UP,
        )"""

replacement_calc = """        self.entry_status = self.EntryStatus.COMPLETE
        
        # 1. Fetch Criteria (Priority: Term -> Global Active -> Hardcoded Fallback)
        criteria = None
        if self.term and self.term.grading_criteria:
            criteria = self.term.grading_criteria
        else:
            criteria = GradingCriteria.objects.filter(is_active=True).first()
            
        if not criteria:
            # Emergency Hardcoded Fallback
            ca_max = Decimal('60')
            exam_max = Decimal('100')
            ca_weight = Decimal('50')
            exam_weight = Decimal('50')
        else:
            ca_max = criteria.test_1_max + criteria.test_2_max + criteria.group_work_max + criteria.project_work_max
            exam_max = criteria.exam_max
            ca_weight = criteria.ca_weightage
            exam_weight = criteria.exam_weightage

        # 2. Weighted Calculations
        self.ca_weighted = ((self.ca_subtotal / ca_max) * ca_weight).quantize(
            Decimal('0.01'),
            rounding=ROUND_HALF_UP,
        )
        self.exam_weighted = ((self.get_decimal_score('exam_score') / exam_max) * exam_weight).quantize(
            Decimal('0.01'),
            rounding=ROUND_HALF_UP,
        )"""

full_text = full_text.replace(target_calc, replacement_calc)

with open(filepath, 'w', encoding='utf-8') as f:
    f.write(full_text)
