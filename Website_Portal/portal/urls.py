from django.urls import path, include
from django.shortcuts import render
from . import views

urlpatterns = [
    # Shared auth URLs (all roles)
    path('login/', views.PortalLoginView.as_view(), name='login'),
    path('', include('django.contrib.auth.urls')),
    path('teacher/', include(('portal.urls_teacher', 'teacher'), namespace='teacher')),
    path('student/', include(('portal.urls_student', 'student'), namespace='student')),
    
    # Unified entry point (role detection here)
    path('', views.dashboard_router, name='home'),
    path('dashboard/', views.dashboard_router, name='dashboard'),
    
    # Unified role-aware endpoints (same URL, different content per role)
    path('profile/', views.unified_profile, name='profile'),
    path('assignments/', views.unified_assignments, name='assignments'),
    path('assignments/<int:assignment_id>/', views.unified_assignment_detail, name='assignment_detail'),
    path('assignments/<int:assignment_id>/grades/', views.unified_grade_entry, name='grade_entry'),
    path('grades/', views.unified_grades, name='grades'),
    path('results/', views.unified_results, name='results'),
    path('audit-log/', views.unified_audit_log, name='audit_log'),
    
    # Legacy routes (kept for backward compatibility, will be deprecated)
    path('grades/entry/<int:assignment_id>/', views.bulk_grade_entry, name='bulk_grade_entry'),
    path('grades/success/', lambda r: render(r, 'portal/success.html'), name='bulk_grade_success'),
]
