import sys

admin_views_path = 'portal/api/admin_views.py'
with open(admin_views_path, 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Keep lines 1 to 702
new_lines = lines[:702]

# Append the missing lines for the return Response
missing_lines = [
    "            'active_term': active_term.get_term_display(),\n",
    "            'summary': summary,\n",
    "            'deficits': rows,\n",
    "            'departments': sorted(department_map.values(), key=lambda row: row['name']),\n",
    "            'forms': sorted({row['form'] for row in rows}),\n",
    "            'filter_options': {\n",
    "                'departments': sorted(department_options.values(), key=lambda row: row['name']),\n",
    "                'forms': form_options,\n",
    "            },\n",
    "            'generated_at': timezone.now().isoformat(),\n",
    "        })\n",
    "\n"
]
new_lines.extend(missing_lines)

with open(admin_views_path, 'w', encoding='utf-8') as f:
    f.writelines(new_lines)

with open('scratch/AdminOversightDashboardView.py', 'r', encoding='utf-8') as f:
    new_class = f.read()

with open(admin_views_path, 'a', encoding='utf-8') as f:
    f.write(new_class)

print("Fixed admin_views.py")
