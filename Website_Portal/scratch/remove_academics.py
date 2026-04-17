import re

with open('portal/models.py', 'r', encoding='utf-8') as f:
    content = f.read()

# Models to remove from portal
models_to_remove = ['AcademicYear', 'AcademicTerm', 'SchoolForm', 'Department', 'Subject', 'GradingCriteria']

for model in models_to_remove:
    # Use a regex that matches `class ModelName(models.Model):` and everything until the next class that doesn't start with space
    pattern = r'class ' + model + r'\(.*?\):.*?(?=\nclass |\Z)'
    content = re.sub(pattern, '', content, flags=re.DOTALL)

# Add imports at the top
import_str = "from academics.models import AcademicYear, AcademicTerm, Department, SchoolForm, Subject, GradingCriteria\n"

# Only add if not there
if "from academics.models import" not in content:
    content = content.replace("from accounts.models import User", "from accounts.models import User\n" + import_str)

with open('portal/models.py', 'w', encoding='utf-8') as f:
    f.write(content)

print("Done removing academics models from portal.")
