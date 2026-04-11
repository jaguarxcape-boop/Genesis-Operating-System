from django.shortcuts import render, get_object_or_404, redirect
from django.contrib.auth.decorators import login_required
from django.contrib import messages
from .models import User, StudentProfile, AcademicYear, GradeResult

@login_required
def student_dashboard(request):
    try:
        student = request.user.student_profile
        # Add any specific data for student dashboard here
        context = {
            'user_role': 'STUDENT',
            'student': student,
            'page_title': 'Student Dashboard',
        }
        return render(request, 'portal/student/dashboard.html', context)
    except StudentProfile.DoesNotExist:
        messages.error(request, "Student profile not found. Contact administrator.")
        return render(request, 'portal/error.html', {'message': "User has no student profile."})

@login_required
def student_profile(request):
    try:
        student = request.user.student_profile
        context = {
            'user_role': 'STUDENT',
            'student': student,
            'page_title': 'Student Profile',
        }
        return render(request, 'portal/student/profile.html', context)
    except StudentProfile.DoesNotExist:
        messages.error(request, "Student profile not found. Contact administrator.")
        return render(request, 'portal/error.html', {'message': "User has no student profile."})

@login_required
def student_grades(request):
    try:
        student = request.user.student_profile
        active_year = AcademicYear.objects.filter(is_active=True).first()
        grades = GradeResult.objects.filter(
            student=student,
            term__year=active_year,
            term__is_active=True,
            entry_status=GradeResult.EntryStatus.COMPLETE,
        ).select_related('subject', 'term') # Optimize query
        
        context = {
            'user_role': 'STUDENT',
            'student': student,
            'active_year': active_year,
            'grades': grades,
            'page_title': 'Student Grades',
        }
        return render(request, 'portal/student/grades.html', context)
    except StudentProfile.DoesNotExist:
        messages.error(request, "Student profile not found. Contact administrator.")
        return render(request, 'portal/error.html', {'message': "User has no student profile."})

@login_required
def student_results(request):
    try:
        student = request.user.student_profile
        grades = GradeResult.objects.filter(
            student=student,
            entry_status=GradeResult.EntryStatus.COMPLETE,
        ).select_related('subject', 'term').order_by('term__year__year', 'term__term') # Order for better display
        
        context = {
            'user_role': 'STUDENT',
            'student': student,
            'grades': grades,
            'page_title': 'Student Results',
        }
        return render(request, 'portal/student/results.html', context)
    except StudentProfile.DoesNotExist:
        messages.error(request, "Student profile not found. Contact administrator.")
        return render(request, 'portal/error.html', {'message': "User has no student profile."})
