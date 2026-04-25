import sys
import os

path = 'Website_Portal/portal/api/api_views.py'
if not os.path.exists(path):
    print(f"Error: {path} not found")
    sys.exit(1)

with open(path, 'r', encoding='utf-8') as f:
    lines = f.readlines()

# 1. Patch StudentSubjectsView
start_subjects = -1
for i, line in enumerate(lines):
    if 'class StudentSubjectsView(APIView):' in line:
        start_subjects = i
        break

if start_subjects != -1:
    end_subjects = -1
    for i in range(start_subjects, len(lines)):
        if 'class StudentGradesView(APIView):' in line or 'class StudentGradesView' in lines[i]:
            end_subjects = i
            break
    
    if end_subjects != -1:
        new_subjects_body = [
            "    \"\"\"\n",
            "    GET /api/subjects/\n",
            "    Returns a list of subjects assigned to the student's current form for the active term.\n",
            "    \"\"\"\n",
            "    permission_classes = [IsAuthenticated]\n",
            "    \n",
            "    def get(self, request):\n",
            "        user = request.user\n",
            "        if not hasattr(user, 'student_profile'):\n",
            "            return Response({'detail': 'No student profile found.'}, status=404)\n",
            "        \n",
            "        student = user.student_profile\n",
            "        \n",
            "        # 1. Resolve Active Context\n",
            "        active_year = AcademicYear.objects.filter(is_active=True).first()\n",
            "        active_term = AcademicTerm.objects.filter(is_active=True, year=active_year).first() if active_year else None\n",
            "        \n",
            "        if not active_term:\n",
            "            return Response({'subjects': [], 'message': 'No active term set.'})\n",
            " \n",
            "        # 2. Get Current Enrollment\n",
            "        current_enrollment = StudentEnrollment.objects.filter(\n",
            "            student=student,\n",
            "            is_current=True\n",
            "        ).select_related('form').first()\n",
            "        \n",
            "        if not current_enrollment:\n",
            "            return Response({'subjects': [], 'message': 'No current enrollment found.'})\n",
            " \n",
            "        # 3. Fetch Subjects from Teacher Assignments\n",
            "        assignments = SubjectAssignmentToTeacher.objects.filter(\n",
            "            form=current_enrollment.form,\n",
            "            term=active_term\n",
            "        ).select_related('subject', 'teacher__user')\n",
            "        \n",
            "        subjects_data = []\n",
            "        seen = set()\n",
            "        for a in assignments:\n",
            "            if a.subject and a.subject.id not in seen:\n",
            "                subjects_data.append({\n",
            "                    'id': a.subject.id,\n",
            "                    'name': a.subject.name,\n",
            "                    'teacher': a.teacher.user.get_full_name() if a.teacher and a.teacher.user else 'Not Assigned',\n",
            "                    'category': a.subject.department.name if a.subject.department else 'General'\n",
            "                })\n",
            "                seen.add(a.subject.id)\n",
            "        \n",
            "        return Response({\n",
            "            'subjects': subjects_data,\n",
            "            'form': current_enrollment.form.name,\n",
            "            'term': active_term.get_term_display()\n",
            "        })\n",
            "\n"
        ]
        lines[start_subjects+1:end_subjects] = new_subjects_body

# 2. Patch StudentGradesView
start_grades = -1
for i, line in enumerate(lines):
    if 'class StudentGradesView(APIView):' in line:
        start_grades = i
        break

if start_grades != -1:
    end_grades = -1
    for i in range(start_grades, len(lines)):
        if 'class StudentResultsView(APIView):' in line or 'class StudentResultsView' in lines[i]:
            end_grades = i
            break
    
    if end_grades != -1:
        new_grades_body = [
            "    permission_classes = [IsAuthenticated]\n",
            "    def get(self, request):\n",
            "        user = request.user\n",
            "        if not hasattr(user, 'student_profile'):\n",
            "            return Response({'detail': 'No student profile found.'}, status=404)\n",
            "        student = user.student_profile\n",
            "        active_year = AcademicYear.objects.filter(is_active=True).order_by('-updated_at', '-pk').first()\n",
            "        active_term = AcademicTerm.objects.filter(is_active=True, year=active_year).order_by('-updated_at', '-pk').first() if active_year else None\n",
            "        \n",
            "        grades = GradeResult.objects.filter(student=student, term=active_term).select_related('subject', 'term')\n",
            "        \n",
            "        def get_remark(letter):\n",
            "            mapping = {\n",
            "                'A1': 'Excellent', 'B2': 'Very Good', 'B3': 'Good',\n",
            "                'C4': 'Credit', 'C5': 'Credit', 'C6': 'Credit',\n",
            "                'D7': 'Pass', 'E8': 'Pass', 'F9': 'Fail'\n",
            "            }\n",
            "            return mapping.get(letter, 'N/A')\n",
            "\n",
            "        grade_list = [\n",
            "            {\n",
            "                'id': g.id,\n",
            "                'subject': g.subject.name if g.subject else None,\n",
            "                'score': float(g.total_score) if g.total_score is not None else None,\n",
            "                'grade': g.grade_letter or 'N/A',\n",
            "                'remark': get_remark(g.grade_letter) if g.grade_letter else 'Pending',\n",
            "                'term': g.term.get_term_display() if g.term else None,\n",
            "                'status': g.get_entry_status_display() if hasattr(g, 'get_entry_status_display') else None,\n",
            "                'is_complete': g.entry_status == GradeResult.EntryStatus.COMPLETE\n",
            "            }\n",
            "            for g in grades\n",
            "        ]\n",
            "        return Response({'grades': grade_list})\n",
            "\n"
        ]
        lines[start_grades+1:end_grades] = new_grades_body

with open(path, 'w', encoding='utf-8', newline='') as f:
    f.writelines(lines)

print("Successfully patched api_views.py")
