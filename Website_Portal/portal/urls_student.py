from django.urls import path
from django.views.generic import RedirectView

from . import views_student

app_name = 'student'

urlpatterns = [
    path('', views_student.student_dashboard, name='dashboard'),
    path(
        'dashboard/',
        RedirectView.as_view(pattern_name='student:dashboard', permanent=False),
        name='dashboard_legacy',
    ),
    path('assignments/', views_student.student_assignments, name='assignments'),
    path('profile/', views_student.student_profile, name='profile'),
    path('grades/', views_student.student_grades, name='grades'),
    path('results/', views_student.student_results, name='results'),
    path('report-card/<int:term_id>/', views_student.student_report_card, name='report_card'),
    path('change-password/', views_student.change_password, name='change_password'),
]
