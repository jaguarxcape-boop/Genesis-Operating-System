import re

with open('portal/models.py', 'r', encoding='utf-8') as f:
    content = f.read()

models_to_remove = [
    'SchoolCalendarDay', 'ClassAttendanceSession', 'StudentAttendanceRecord', 'AttendanceAuditLog'
]

for model in models_to_remove:
    pattern = r'class ' + model + r'\(.*?\):.*?(?=\nclass |\Z)'
    content = re.sub(pattern, '', content, flags=re.DOTALL)

# Add imports for the moved models
import_str = "from attendance.models import SchoolCalendarDay, ClassAttendanceSession, StudentAttendanceRecord, AttendanceAuditLog\n"

if "from attendance.models import" not in content:
    # Insert after last modular import
    content = content.replace(
        "from staff.models import TeacherProfile, SubjectAssignmentToTeacher, FormAssignmentToTeacher",
        "from staff.models import TeacherProfile, SubjectAssignmentToTeacher, FormAssignmentToTeacher\n" + import_str
    )

with open('portal/models.py', 'w', encoding='utf-8') as f:
    f.write(content)

print("Done stripping attendance models.")
