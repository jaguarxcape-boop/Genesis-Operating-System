from decimal import Decimal
from datetime import timedelta
from django.test import TestCase
from django.utils import timezone

from academics.models import (
    AcademicYear, AcademicTerm, Subject, GradeResult, SchoolForm,
)
from accounts.models import School, User
from portal.tenant_context import set_current_school_id, clear_current_school_id
from students.models import StudentProfile, StudentEnrollment
from portal.api.api_serializers import StudentProfileSummarySerializer


class StudentCurrentPlacementTests(TestCase):
    """
    Regression tests verifying StudentEnrollment is the authoritative source for
    a student's current form/class, and that current-placement consumers
    (current_form resolver, /auth/me/ summary serializer) do not rely on the
    legacy StudentProfile.form cache.
    """

    def setUp(self):
        self.school = School.objects.create(name="Beta Academy", abbreviation="BA", subdomain="ba")
        set_current_school_id(self.school.id)

        self.year = AcademicYear.objects.create(
            school=self.school,
            year="2024/2025",
            is_active=True,
            starts_at=timezone.now().date(),
            ended_at=timezone.now().date() + timedelta(days=365),
        )
        self.term = AcademicTerm.objects.create(
            school=self.school,
            year=self.year,
            term="FIRST_TERM",
            is_active=True,
            starts_on=self.year.starts_at,
            results_released=False,
        )

        # Previous year (historical context)
        self.prev_year = AcademicYear.objects.create(
            school=self.school,
            year="2023/2024",
            is_active=False,
            starts_at=self.year.starts_at - timedelta(days=365),
        )

        self.form1 = SchoolForm.objects.create(school=self.school, name="JHS 1", code="JHS1")
        self.form2 = SchoolForm.objects.create(school=self.school, name="JHS 2", code="JHS2")
        self.subject_math = Subject.objects.create(school=self.school, name="Mathematics")

        self.user = User.objects.create_user(
            username="student1@ba", password="password", role="STUDENT",
            first_name="Kwame", last_name="Mensah",
        )
        self.student = self.user.student_profile

    def tearDown(self):
        clear_current_school_id()

    def _set_profile_form(self, student, form):
        """Set the legacy profile.form cache WITHOUT triggering profile->enrollment sync."""
        StudentProfile.objects.filter(pk=student.pk).update(form=form)
        student.refresh_from_db()

    def _create_current_enrollment(self, form, skip_sync=True):
        """Create an is_current enrollment, optionally bypassing the enrollment->profile mirror."""
        enrollment = StudentEnrollment(
            school=self.school,
            student=self.student,
            academic_year=self.year,
            form=form,
            is_current=True,
            status=StudentEnrollment.EnrollmentStatus.ACTIVE,
        )
        if skip_sync:
            enrollment._skip_profile_sync = True
        enrollment.save()
        return enrollment

    def test_current_form_resolves_from_enrollment(self):
        """Enrollment (is_current) is authoritative even if the profile cache diverges."""
        self._set_profile_form(self.student, self.form1)  # profile claims JHS 1
        self._create_current_enrollment(self.form2)       # enrollment says JHS 2

        self.assertEqual(self.student.form_id, self.form1.id)
        self.assertEqual(self.student.current_form, self.form2)

    def test_current_form_falls_back_to_profile_without_enrollment(self):
        """No current enrollment -> fall back to the legacy profile cache."""
        self._set_profile_form(self.student, self.form1)
        self.assertIsNone(self.student.current_enrollment)
        self.assertEqual(self.student.current_form, self.form1)

    def test_current_form_prefers_current_over_historical(self):
        """Historical (non-current) enrollment must not win over the current one."""
        StudentEnrollment.objects.create(
            school=self.school,
            student=self.student,
            academic_year=self.prev_year,
            form=self.form1,
            is_current=False,
        )
        self._create_current_enrollment(self.form2)

        self.assertEqual(self.student.current_form, self.form2)

    def test_summary_serializer_uses_current_enrollment_form(self):
        """The /auth/me/ summary reports the enrollment form, not the stale profile cache."""
        self._set_profile_form(self.student, self.form1)
        self._create_current_enrollment(self.form2)

        data = StudentProfileSummarySerializer(self.student).data
        self.assertEqual(data["form_name"], "JHS 2")

    def test_bulk_finalize_query_targets_enrollment(self):
        """The enrollment-based cohort filter targets the correct form even when profile diverges."""
        # Student A: profile=JHS1, enrollment=JHS2
        self._set_profile_form(self.student, self.form1)
        enrollment_a = self._create_current_enrollment(self.form2)

        # Student B: enrollment=JHS1
        user_b = User.objects.create_user(
            username="student2@ba", password="password", role="STUDENT",
            first_name="Ama", last_name="Osei",
        )
        student_b = user_b.student_profile
        enrollment_b = StudentEnrollment.objects.create(
            school=self.school,
            student=student_b,
            academic_year=self.year,
            form=self.form1,
            is_current=True,
        )

        def _make_grade(student, enrollment):
            return GradeResult.objects.create(
                school=self.school,
                student=student,
                subject=self.subject_math,
                term=self.term,
                enrollment=enrollment,
                test_1=Decimal("10"),
                test_2=Decimal("10"),
                group_work=Decimal("10"),
                project_work=Decimal("10"),
                exam_score=Decimal("50"),
                entry_status=GradeResult.EntryStatus.COMPLETE,
            )

        grade_a = _make_grade(self.student, enrollment_a)
        _make_grade(student_b, enrollment_b)

        # Canonical (fixed) filter: enrollment form
        canonical_qs = GradeResult.objects.filter(
            term=self.term,
            subject_id=self.subject_math.id,
            enrollment__form_id=self.form2.id,
            enrollment__academic_year=self.year,
            entry_status=GradeResult.EntryStatus.COMPLETE,
        )
        self.assertEqual(list(canonical_qs.values_list("id", flat=True)), [grade_a.id])

        # Legacy (buggy) filter: student profile form — misses the form2 cohort entirely
        legacy_qs = GradeResult.objects.filter(
            term=self.term,
            subject_id=self.subject_math.id,
            student__form_id=self.form2.id,
            entry_status=GradeResult.EntryStatus.COMPLETE,
        )
        self.assertEqual(legacy_qs.count(), 0)
