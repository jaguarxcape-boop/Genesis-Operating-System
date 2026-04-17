import re

with open('portal/models.py', 'r', encoding='utf-8') as f:
    content = f.read()

models_to_remove = [
    'StudentProfile', 'StudentEnrollment', 'PromotionDecision',
    'TeacherProfile', 'SubjectAssignmentToTeacher', 'FormAssignmentToTeacher'
]

for model in models_to_remove:
    pattern = r'class ' + model + r'\(.*?\):.*?(?=\nclass |\Z)'
    content = re.sub(pattern, '', content, flags=re.DOTALL)


with open('portal/models.py', 'w', encoding='utf-8') as f:
    f.write(content)

print("Done stripping.")
