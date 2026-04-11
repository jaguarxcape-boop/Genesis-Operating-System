"""
Teacher Portal URL Routes
=========================
Canonical route surface for the teacher portal.
All views enforce teacher-only access in their decorators.
"""

from django.urls import path
from django.views.generic import RedirectView

from . import views_teacher

app_name = 'teacher'

urlpatterns = [
    path('', views_teacher.teacher_dashboard, name='dashboard'),
    path('classes/<int:form_assignment_id>/', views_teacher.class_overview, name='class_overview'),
    path('classes/<int:form_assignment_id>/attendance/', views_teacher.class_attendance, name='class_attendance'),
    path('classes/<int:form_assignment_id>/students/', views_teacher.class_students, name='class_students'),
    path('classes/<int:form_assignment_id>/contacts/', views_teacher.class_contacts, name='class_contacts'),
    path('classes/<int:form_assignment_id>/marks/', views_teacher.class_marks, name='class_marks'),
    path('classes/<int:form_assignment_id>/remarks/', views_teacher.class_remarks, name='class_remarks'),
    path('assignments/', views_teacher.teacher_assignments, name='assignments'),
    path('assignments/<int:assignment_id>/', views_teacher.assignment_detail, name='assignment_detail'),
    path('assignments/<int:assignment_id>/grades/', views_teacher.assignment_grade_entry, name='grade_entry'),
    path(
        'assignment/<int:assignment_id>/',
        RedirectView.as_view(pattern_name='teacher:assignment_detail', permanent=False),
        name='assignment_detail_legacy',
    ),
    path(
        'assignment/<int:assignment_id>/grades/',
        RedirectView.as_view(pattern_name='teacher:grade_entry', permanent=False),
        name='grade_entry_legacy',
    ),
    path('profile/', views_teacher.teacher_profile, name='profile'),
    path('change-password/', views_teacher.change_password, name='change_password'),
    path('audit-log/', views_teacher.audit_log_view, name='audit_log'),
    path('classes/<int:form_assignment_id>/attendance/print/', views_teacher.class_attendance_print, name='class_attendance_print'),
    path('classes/<int:form_assignment_id>/attendance/bulk-present/', views_teacher.bulk_present_view, name='bulk_present'),
    path('api/assignments/<int:assignment_id>/stats/', views_teacher.grade_statistics_api, name='stats_api'),
    path(
        'api/assignment/<int:assignment_id>/stats/',
        RedirectView.as_view(pattern_name='teacher:stats_api', permanent=False),
        name='stats_api_legacy',
    ),
]
