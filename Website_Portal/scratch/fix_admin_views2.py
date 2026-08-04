import sys

admin_views_path = 'portal/api/admin_views.py'
with open(admin_views_path, 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Find where class AdminOversightDashboardView starts
start_idx = -1
for i, line in enumerate(lines):
    if line.startswith('class AdminOversightDashboardView(APIView):'):
        start_idx = i
        break

if start_idx == -1:
    print("Could not find class AdminOversightDashboardView")
    sys.exit(1)

new_lines = lines[:start_idx]

with open(admin_views_path, 'w', encoding='utf-8') as f:
    f.writelines(new_lines)

with open('scratch/AdminOversightDashboardView2.py', 'r', encoding='utf-8') as f:
    new_class = f.read()

with open(admin_views_path, 'a', encoding='utf-8') as f:
    f.write(new_class)

print("Replaced AdminOversightDashboardView successfully")
