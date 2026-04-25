import io
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from django.utils import timezone
from academics.models import GradingCriteria, PredefinedConductOption

def generate_assessment_template(school, assignment, students, conduct_options, mode='FORM'):
    """
    Generates a branded Excel template for grading and remarks.
    mode: 'FORM' (includes remarks) or 'SUBJECT' (grading only)
    """
    wb = Workbook()
    
    # --- Styling ---
    header_fill = PatternFill(start_color="1A365D", end_color="1A365D", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True, size=12)
    border = Border(left=Side(style='thin'), right=Side(style='thin'), top=Side(style='thin'), bottom=Side(style='thin'))
    align_center = Alignment(horizontal="center", vertical="center")

    # --- Setup Grading Sheet ---
    ws_grades = wb.active
    ws_grades.title = "Assessment Matrix"
    
    # Get Grading Criteria for Headers
    # For subject teachers, use assignment.subject.grading_criteria if it exists
    criteria = assignment.term.grading_criteria or GradingCriteria.objects.filter(school=school, is_active=True).first()
    aliases = criteria.field_aliases if criteria else {}
    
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
    if mode == 'FORM':
        ws_remarks = wb.create_sheet("Evaluation & Conduct")
        remarks_headers = ["Admission #", "Full Name", "Gender", "Conduct Rating", "Interests", "Narrative Remark"]
        
        ws_remarks.append(["META_TYPE", "REMARKS", "ASSIGN_ID", str(assignment.id)])
        ws_remarks.row_dimensions[1].visible = False
        
        ws_remarks.merge_cells('A2:F2')
        ws_remarks['A2'] = f"{school.name} - Terminal Evaluation & Conduct"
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

    for student in sorted_students:
        ws_grades.append([
            student.get('admission_number'), 
            student.get('student_name'), 
            student.get('gender'),
            "", "", "", "", ""
        ])
        
        if ws_remarks:
            ws_remarks.append([
                student.get('admission_number'), 
                student.get('student_name'), 
                student.get('gender'),
                "", "", ""
            ])

    # --- Data Validation (Conduct Dropdown - Only for FORM mode) ---
    if mode == 'FORM' and conduct_options:
        conduct_list = [opt.label for opt in conduct_options]
        dv = DataValidation(type="list", formula1=f'"{",".join(conduct_list)}"', allow_blank=True)
        dv.error = 'Your selection is not in the list. Please select from the dropdown.'
        dv.errorTitle = 'Invalid Selection'
        ws_remarks.add_data_validation(dv)
        
        # Apply to column D (index 4) for all student rows
        start_row = 4
        end_row = start_row + len(sorted_students) - 1
        dv.add(f"D{start_row}:D{end_row}")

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

    output = io.BytesIO()
    wb.save(output)
    output.seek(0)
    return output
