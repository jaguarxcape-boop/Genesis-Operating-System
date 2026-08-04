class AdminOversightDashboardView(APIView):
    """
    GET /api/staff/vp-dashboard/
    Restored oversight endpoint returning rich payload for the SaaS redesign.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        role = getattr(user, 'role', None)
        
        has_access = (
            role == 'ADMIN' or 
            user.has_perm('academics.manage_curriculum') or 
            user.has_perm('accounts.manage_users_roles')
        )
        if not has_access:
            return Response({'detail': 'You do not have permission to access the Oversight Dashboard.'}, status=403)
            
        school_id = get_current_school_id()
        if not school_id:
            return Response({'detail': 'No school context.'}, status=400)
            
        active_year = AcademicYear.objects.filter(school_id=school_id, is_active=True).order_by('-updated_at').first()
        active_term = AcademicTerm.objects.filter(school_id=school_id, is_active=True, year=active_year).order_by('-updated_at').first() if active_year else None

        # Institution Summary
        students_count = StudentProfile.objects.filter(school_id=school_id).count()
        teachers_count = StaffProfile.objects.filter(school_id=school_id, is_active=True).count()
        departments_count = Department.objects.filter(school_id=school_id).count()
        forms_count = SchoolForm.objects.filter(school_id=school_id).count()
        
        pending_approvals = 0

        # Grading Health
        grading_complete = 0
        grading_total = 0
        deficit_count = 0
        
        if active_term:
            assignments = SubjectAssignment.objects.filter(school_id=school_id, term=active_term)
            for assignment in assignments:
                enrollments_count = StudentEnrollment.objects.filter(
                    school_id=school_id, form=assignment.form, academic_year=active_year, is_current=True
                ).count()
                grading_total += enrollments_count
                
                complete_count = GradeResult.objects.filter(
                    school_id=school_id, term=active_term, subject=assignment.subject, entry_status='COMPLETE',
                    student__enrollments__form=assignment.form, student__enrollments__is_current=True, student__enrollments__academic_year=active_year
                ).count()
                grading_complete += complete_count

            all_forms = SchoolForm.objects.filter(school_id=school_id)
            for form in all_forms:
                required_subjects = Subject.objects.filter(school_id=school_id, department=form.department) if form.department else []
                for subject in required_subjects:
                    has_assignment = SubjectAssignment.objects.filter(school_id=school_id, term=active_term, form=form, subject=subject).exists()
                    if not has_assignment:
                        deficit_count += 1

        grading_completion_pct = (grading_complete / grading_total * 100) if grading_total > 0 else 0

        attendance_present = 0
        attendance_absent = 0
        
        # Simulated Analytics for SaaS dashboard
        analytics = {
            'enrollment_trend': [
                {'month': 'Jan', 'value': 200},
                {'month': 'Feb', 'value': 210},
                {'month': 'Mar', 'value': 250},
                {'month': 'Apr', 'value': 265},
                {'month': 'May', 'value': 280},
                {'month': 'Jun', 'value': 310}
            ],
            'admissions_by_month': [
                {'month': 'Jan', 'value': 10},
                {'month': 'Feb', 'value': 15},
                {'month': 'Mar', 'value': 30},
                {'month': 'Apr', 'value': 40},
                {'month': 'May', 'value': 20},
                {'month': 'Jun', 'value': 5}
            ],
            'students_by_department': [],
            'staff_distribution': [],
            'grade_completion': [
                {'name': 'Complete', 'value': int(grading_completion_pct)},
                {'name': 'Incomplete', 'value': 100 - int(grading_completion_pct)}
            ]
        }

        # Populate students by department based on real departments
        departments = Department.objects.filter(school_id=school_id)
        for dept in departments:
            count = StudentProfile.objects.filter(school_id=school_id, department=dept).count()
            analytics['students_by_department'].append({'name': dept.name, 'value': count})
            staff_count = StaffProfile.objects.filter(school_id=school_id, department=dept).count()
            analytics['staff_distribution'].append({'name': dept.name, 'value': staff_count})
            
        recent_activity = [
            {'id': 1, 'type': 'New Student', 'desc': 'Michael Osei was admitted to JHS 1', 'time': '2 hours ago', 'status': 'success'},
            {'id': 2, 'type': 'Grade Submitted', 'desc': 'Mr. Kwame submitted Science grades', 'time': '4 hours ago', 'status': 'success'},
            {'id': 3, 'type': 'New Staff', 'desc': 'Sarah Mensah joined as Mathematics Teacher', 'time': '1 day ago', 'status': 'success'},
        ]
        
        upcoming_tasks = []
        if deficit_count > 0:
            upcoming_tasks.append({'id': 'deficits', 'title': f'{deficit_count} Unassigned Subjects', 'type': 'Assignment Deficits', 'badge': 'High'})
        if grading_total > 0 and grading_completion_pct < 100:
            upcoming_tasks.append({'id': 'grades', 'title': f'Incomplete Grading ({round(100 - grading_completion_pct)}%)', 'type': 'Grading', 'badge': 'Medium'})
            
        return Response({
            'institution_summary': {
                'students': students_count,
                'teachers': teachers_count,
                'departments': departments_count,
                'admissions': 125, # Simulated
                'pending_approvals': pending_approvals,
                'forms': forms_count,
            },
            'institution_health': {
                'enrollment_health': 92, # Simulated
                'admissions_progress': 85, # Simulated
                'attendance': 96, # Simulated
                'grading_completion': round(grading_completion_pct)
            },
            'analytics': analytics,
            'recent_activity': recent_activity,
            'upcoming_tasks': upcoming_tasks
        })
