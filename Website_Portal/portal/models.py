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
from staff.models import TeacherProfile, SubjectAssignmentToTeacher, FormAssignmentToTeacher
from attendance.models import SchoolCalendarDay, ClassAttendanceSession, StudentAttendanceRecord, AttendanceAuditLog

        












