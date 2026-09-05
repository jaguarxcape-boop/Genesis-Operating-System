from datetime import date
from decimal import Decimal, ROUND_HALF_UP

from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils import timezone
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator, MaxValueValidator, RegexValidator

from accounts.models import User, AdminProfile
from academics.models import AcademicYear, AcademicTerm, Department, SchoolForm, Subject, GradingCriteria, Timetable, GradeResult, GradeAuditLog, ClassTeacherRemark, PredefinedConductOption
from students.models import StudentProfile, StudentEnrollment, PromotionDecision
from staff.models import StaffProfile, SubjectAssignment, FormAssignment
from attendance.models import SchoolCalendarDay, ClassAttendanceSession, StudentAttendanceRecord, AttendanceAuditLog

class TeacherAnalyticsAICache(models.Model):
	school = models.ForeignKey('accounts.School', on_delete=models.CASCADE)
	assignment_id = models.PositiveBigIntegerField()
	assignment_type = models.CharField(max_length=10)
	tone = models.CharField(max_length=30)
	input_fingerprint = models.CharField(max_length=64)
	analysis = models.JSONField()
	metadata = models.JSONField(default=dict)
	created_at = models.DateTimeField(auto_now_add=True)
	updated_at = models.DateTimeField(auto_now=True)

	class Meta:
		constraints = [
			models.UniqueConstraint(
				fields=['school', 'assignment_id', 'assignment_type', 'tone'],
				name='unique_teacher_ai_cache_scope',
			),
		]
		indexes = [
			models.Index(fields=['school', 'assignment_id', 'assignment_type']),
		]


class StudentAnalyticsAICache(models.Model):
	school = models.ForeignKey('accounts.School', on_delete=models.CASCADE)
	student_id = models.PositiveBigIntegerField()
	input_fingerprint = models.CharField(max_length=64)
	analysis = models.JSONField()
	metadata = models.JSONField(default=dict)
	created_at = models.DateTimeField(auto_now_add=True)
	updated_at = models.DateTimeField(auto_now=True)

	class Meta:
		constraints = [
			models.UniqueConstraint(
				fields=['school', 'student_id'],
				name='unique_student_ai_cache_scope',
			),
		]
		indexes = [
			models.Index(fields=['school', 'student_id']),
		]














