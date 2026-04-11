from django.urls import path
from . import views_student

app_name = 'student'

urlpatterns = [
    path('dashboard/', views_student.student_dashboard, name='dashboard'),
    path('profile/', views_student.student_profile, name='profile'),
    path('grades/', views_student.student_grades, name='grades'),
    path('results/', views_student.student_results, name='results'),
]
