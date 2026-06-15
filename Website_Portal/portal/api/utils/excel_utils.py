import io
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side, Protection
from openpyxl.worksheet.datavalidation import DataValidation
from django.utils import timezone
from academics.models import GradingCriteria, PredefinedConductOption

def generate_assessment_template(school, assignment, students, conduct_options, mode='FORM'):
    """
    Generates a branded Excel template for grading and remarks.
    mode: 'SUBJECT' (grading), 'FORM' (legacy grading + remarks), or 'REMARKS' (remarks only)
    """
    mode = (mode or 'FORM').upper()
    wb = Workbook()
    
    # --- Styling ---
    header_fill = PatternFill(start_color="1A365D", end_color="1A365D", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True, size=12)
    locked_fill = PatternFill(start_color="F1F5F9", end_color="F1F5F9", fill_type="solid") # Light Slate
    input_fill = PatternFill(start_color="FFFFFF", end_color="FFFFFF", fill_type="solid")
    border = Border(left=Side(style='thin'), right=Side(style='thin'), top=Side(style='thin'), bottom=Side(style='thin'))
    align_center = Alignment(horizontal="center", vertical="center")
    align_left = Alignment(horizontal="left", vertical="center")

    # Get Grading Criteria for Headers
    # For subject teachers, use assignment.subject.grading_criteria if it exists
    criteria = assignment.term.grading_criteria or GradingCriteria.objects.filter(school=school, is_active=True).first()
    aliases = criteria.field_aliases if criteria else {}

    ws_grades = None
    if mode in ('SUBJECT', 'FORM'):
        # --- Setup Grading Sheet ---
        ws_grades = wb.active
        ws_grades.title = "Assessment Matrix"
        
        headers = [
            "Admission #", "Full Name", "Gender", 
            aliases.get("test_1", "Test 1"), 
            aliases.get("group_work", "Group Work"),
            aliases.get("test_2", "Test 2"),
            aliases.get("project_work", "Project Work"),
            aliases.get("exam_score", "Exam Score")
        ]
        
        # Metadata Row
        meta_type = "GRADING_SUBJECT" if mode == 'SUBJECT' else "GRADING"
        ws_grades.append(["META_TYPE", meta_type, "ASSIGN_ID", str(assignment.id), "TERM_ID", str(assignment.term.id)])
        ws_grades.row_dimensions[1].visible = False
        
        # Branded Header
        ws_grades.merge_cells('A2:H2')
        header_title = f"{school.name} - Subject Assessment ({assignment.subject.name})" if mode == 'SUBJECT' else f"{school.name} - Official Assessment Roster"
        ws_grades['A2'] = header_title
        ws_grades['A2'].font = Font(size=14, bold=True)
        ws_grades['A2'].alignment = align_center

        ws_grades.append(headers)
        for cell in ws_grades[3]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = align_center

    # --- Setup Remarks Sheet (Only for FORM mode) ---
    ws_remarks = None
    if mode in ('FORM', 'REMARKS'):
        ws_remarks = wb.create_sheet("Evaluation & Conduct") if ws_grades else wb.active
        ws_remarks.title = "Evaluation & Conduct"
        remarks_headers = ["Admission #", "Full Name", "Gender", "Conduct Rating", "Interests", "Narrative Remark"]
        
        ws_remarks.append(["META_TYPE", "REMARKS", "ASSIGN_ID", str(assignment.id), "TERM_ID", str(assignment.term.id)])
        ws_remarks.row_dimensions[1].visible = False
        
        ws_remarks.merge_cells('A2:F2')
        ws_remarks['A2'] = f"{school.name} - {assignment.form.name} Terminal Evaluation & Conduct"
        ws_remarks['A2'].font = Font(size=14, bold=True)
        ws_remarks['A2'].alignment = align_center
        
        ws_remarks.append(remarks_headers)
        for cell in ws_remarks[3]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = align_center

    # --- Populate Data ---
    sorted_students = sorted(
        students, 
        key=lambda s: (
            0 if str(s.get('gender') or '').lower() in ['female', 'f'] else 1, 
            str(s.get('student_name') or '').lower()
        )
    )

    for idx, student in enumerate(sorted_students, start=4):
        # Grade Sheet Rows
        zebra_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid") if idx % 2 == 0 else input_fill
        if ws_grades:
            ws_grades.append([
                student.get('admission_number'), 
                student.get('student_name'), 
                student.get('gender'),
                student.get('test_1') or "",
                student.get('group_work') or "",
                student.get('test_2') or "",
                student.get('project_work') or "",
                student.get('exam_score') or ""
            ])
            # Style Data Rows
            for col_idx in range(1, 9):
                cell = ws_grades.cell(row=idx, column=col_idx)
                cell.border = border
                if col_idx <= 3: # Locked columns (Adm, Name, Gender)
                    cell.fill = locked_fill
                    cell.font = Font(color="475569")
                    cell.protection = Protection(locked=True)
                else: # Input columns (Scores)
                    cell.fill = zebra_fill
                    cell.protection = Protection(locked=False)
                    cell.alignment = align_center

        if ws_remarks:
            ws_remarks.append([
                student.get('admission_number'), 
                student.get('student_name'), 
                student.get('gender'),
                student.get('conduct') or "",
                student.get('interest') or "",
                student.get('remark') or ""
            ])
            for col_idx in range(1, 7):
                cell = ws_remarks.cell(row=idx, column=col_idx)
                cell.border = border
                if col_idx <= 3:
                    cell.fill = locked_fill
                    cell.font = Font(color="475569")
                    cell.protection = Protection(locked=True)
                else:
                    cell.fill = zebra_fill
                    cell.protection = Protection(locked=False)
                    cell.alignment = align_left if col_idx == 6 else align_center

    # --- Data Validation (Conduct Dropdown - Only for FORM mode) ---
    if mode in ('FORM', 'REMARKS') and conduct_options and ws_remarks:
        conduct_list = [opt.label for opt in conduct_options]
        dv = DataValidation(type="list", formula1=f'"{",".join(conduct_list)}"', allow_blank=True)
        dv.error = 'Please select a valid conduct rating from the list.'
        dv.errorTitle = 'Invalid Rating'
        ws_remarks.add_data_validation(dv)
        dv.add(f"D4:D{4 + len(sorted_students) - 1}")

    # --- Data Validation (Numeric Scores - SUBJECT mode) ---
    if mode == 'SUBJECT' and criteria:
        score_cols = [
            ('D', criteria.test_1_max, aliases.get("test_1", "Test 1")),
            ('E', criteria.group_work_max, aliases.get("group_work", "Group Work")),
            ('F', criteria.test_2_max, aliases.get("test_2", "Test 2")),
            ('G', criteria.project_work_max, aliases.get("project_work", "Project Work")),
            ('H', criteria.exam_max, aliases.get("exam_score", "Exam Score"))
        ]
        for col_letter, max_val, field_name in score_cols:
            dv_score = DataValidation(
                type="decimal", 
                operator="between", 
                formula1=0, 
                formula2=max_val, 
                allow_blank=True
            )
            dv_score.error = f'Value must be between 0 and {max_val} for {field_name}.'
            dv_score.errorTitle = 'Invalid Entry'
            ws_grades.add_data_validation(dv_score)
            dv_score.add(f"{col_letter}4:{col_letter}{4 + len(sorted_students) - 1}")

    # Finalize Layout
    for ws in [ws_grades, ws_remarks]:
        if not ws: continue
        for col in ws.columns:
            max_length = 0
            column = col[0].column_letter
            for cell in col:
                try:
                    if len(str(cell.value)) > max_length:
                        max_length = len(cell.value)
                except:
                    pass
            adjusted_width = (max_length + 2)
            ws.column_dimensions[column].width = adjusted_width

    # --- Platform Certification Footer ---
    cert_font = Font(size=8, italic=True, color="808080")
    for ws in [ws_grades, ws_remarks]:
        if not ws: continue
        ws.append([]) # Spacer
        cert_row = ws.max_row + 1
        ws.merge_cells(f'A{cert_row}:H{cert_row}')
        ws[f'A{cert_row}'] = f"Certified by Genesis Operating System | Institutional Governance Standard v2.4 | Generated on {timezone.now().strftime('%Y-%m-%d %H:%M')}"
        ws[f'A{cert_row}'].font = cert_font
        ws[f'A{cert_row}'].alignment = Alignment(horizontal="left")

    # --- Finalize Protection & Output ---
    for ws in [ws_grades, ws_remarks]:
        if not ws: continue
        ws.protection.sheet = True
        ws.protection.password = "st-francis-safe" # Internal safety, not for high-sec encryption

    output = io.BytesIO()
    wb.save(output)
    output.seek(0)
    return output
