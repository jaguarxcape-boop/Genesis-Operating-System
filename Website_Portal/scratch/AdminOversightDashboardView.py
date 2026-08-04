class AdminOversightDashboardView(APIView):
    """
    GET /api/staff/vp-dashboard/
    Restored oversight endpoint replacing the old hardcoded VP role check.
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
        teachers_count = TeacherProfile.objects.filter(school_id=school_id, is_active=True).count()
        
        pending_approvals = 0

        # Grading Health
        grading_complete = 0
        grading_total = 0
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

        grading_completion_pct = (grading_complete / grading_total * 100) if grading_total > 0 else 0

        # Assignment Deficits
        deficit_count = 0
        if active_term:
            all_forms = SchoolForm.objects.filter(school_id=school_id)
            for form in all_forms:
                required_subjects = Subject.objects.filter(school_id=school_id, department=form.department) if form.department else []
                for subject in required_subjects:
                    has_assignment = SubjectAssignment.objects.filter(school_id=school_id, term=active_term, form=form, subject=subject).exists()
                    if not has_assignment:
                        deficit_count += 1

        attendance_present = 0
        attendance_absent = 0
        
        return Response({
            'institution_summary': {
                'students': students_count,
                'teachers': teachers_count,
            },
            'grading_health': {
                'complete': grading_complete,
                'completion_pct': round(grading_completion_pct, 1),
            },
            'assignment_deficits_summary': {
                'deficit': deficit_count,
            },
            'pending_approvals': pending_approvals,
            'attendance_summary': {
                'present': attendance_present,
                'absent': attendance_absent,
            },
            'unassigned_teachers': [],
            'department_overview': []
        })
