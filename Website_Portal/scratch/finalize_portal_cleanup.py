import re

with open('portal/models.py', 'r', encoding='utf-8') as f:
    content = f.read()

models_to_remove = [
    'ClassTeacherRemark', 'GradeResult', 'GradeAuditLog'
]

for model in models_to_remove:
    pattern = r'class ' + model + r'\(.*?\):.*?(?=\nclass |\Z)'
    content = re.sub(pattern, '', content, flags=re.DOTALL)

# Finalize imports
import_str = "from academics.models import AcademicYear, AcademicTerm, Department, SchoolForm, Subject, GradingCriteria, Timetable, GradeResult, GradeAuditLog, ClassTeacherRemark\n"

# Replace the existing academics import
content = re.sub(
    r'from academics\.models import.*',
    import_str.strip(),
    content
)

with open('portal/models.py', 'w', encoding='utf-8') as f:
    f.write(content)

print("Final cleanup of portal models complete.")
