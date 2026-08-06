import os

files = ['billing_views.py', 'student_views.py', 'cashier_views.py', 'payment_views.py']
for fname in files:
    path = os.path.join(r'c:\Users\user\Documents\GitHub\Genesis-Operating-System-master\Website_Portal\finance', fname)
    with open(path, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # Replace the function definition
    old_func = '''def _get_school(request):
    school = getattr(request, "school", None) or getattr(getattr(request, "user", None), "school", None)
    if not school:
        school_id = getattr(request, "school_id", None) or getattr(getattr(request, "user", None), "school_id", None)
        if school_id:
            from accounts.models import School
            school = School.objects.filter(id=school_id).first()
    return school'''
    
    # Add import at the top
    if 'from finance.utils import get_school_from_request' not in content:
        content = 'from finance.utils import get_school_from_request\n' + content
        
    content = content.replace(old_func, '')
    content = content.replace('_get_school(self.request)', 'get_school_from_request(self.request)')
    content = content.replace('_get_school(request)', 'get_school_from_request(request)')
    
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)
print('Done replacing _get_school!')
