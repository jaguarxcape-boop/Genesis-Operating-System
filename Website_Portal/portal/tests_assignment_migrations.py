from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase


class SubjectAssignmentMigrationTestBase(TransactionTestCase):
    migrate_from = ('portal', '0006_graderesult_entry_status_and_more')
    migrate_to = ('portal', '0008_finalize_subjectassignment_normalization')
    serialized_rollback = True

    def setUp(self):
        super().setUp()
        self.executor = MigrationExecutor(connection)
        self.executor.migrate([self.migrate_from])
        self.old_apps = self.executor.loader.project_state([self.migrate_from]).apps

    def migrate_to_target(self, target=None):
        self.executor = MigrationExecutor(connection)
        target = target or self.migrate_to
        self.executor.migrate([target])
        return self.executor.loader.project_state([target]).apps


class SubjectAssignmentMigrationHappyPathTest(SubjectAssignmentMigrationTestBase):
    def setUp(self):
        super().setUp()

        Department = self.old_apps.get_model('portal', 'Department')
        SchoolForm = self.old_apps.get_model('portal', 'SchoolForm')
        AcademicYear = self.old_apps.get_model('portal', 'AcademicYear')
        AcademicTerm = self.old_apps.get_model('portal', 'AcademicTerm')
        Subject = self.old_apps.get_model('portal', 'Subject')
        User = self.old_apps.get_model('portal', 'User')
        TeacherProfile = self.old_apps.get_model('portal', 'TeacherProfile')
        StudentProfile = self.old_apps.get_model('portal', 'StudentProfile')
        SubjectAssignmentToTeacher = self.old_apps.get_model('portal', 'SubjectAssignmentToTeacher')
        GradeResult = self.old_apps.get_model('portal', 'GradeResult')
        GradeAuditLog = self.old_apps.get_model('portal', 'GradeAuditLog')

        self.department = Department.objects.create(name='Migration Department A')
        self.form_one = SchoolForm.objects.create(name='Basic 7', code='B7', department=self.department)
        self.form_two = SchoolForm.objects.create(name='Basic 8', code='B8', department=self.department)
        self.year = AcademicYear.objects.create(year='2026/2027', is_active=True)
        self.term = AcademicTerm.objects.create(year=self.year, term='FIRST_TERM', is_active=True)

        self.subject = Subject.objects.create(
            name='MATHEMATICS',
            code='MATH-MIG',
            department=self.department,
            is_core=True,
        )
        self.subject.forms.add(self.form_one, self.form_two)

        teacher_user = User.objects.create(username='migration_teacher', role='TEACHER')
        self.teacher = TeacherProfile.objects.create(user=teacher_user, department=self.department)

        student_user = User.objects.create(username='migration_student', role='STUDENT')
        self.student = StudentProfile.objects.create(
            user=student_user,
            form=self.form_two,
            department=self.department,
        )

        self.assignment = SubjectAssignmentToTeacher.objects.create(
            teacher=self.teacher,
            subject=self.subject,
            term=self.term,
        )
        self.assignment.forms.add(self.form_one, self.form_two)

        self.grade = GradeResult.objects.create(
            student=self.student,
            subject=self.subject,
            term=self.term,
        )
        self.audit_log = GradeAuditLog.objects.create(
            grade_result=self.grade,
            assignment=self.assignment,
            term=self.term,
            teacher=self.teacher,
            field_name='exam_score',
            old_value=20,
            new_value=30,
        )

    def test_multi_form_assignment_is_split_and_audit_log_repointed(self):
        apps = self.migrate_to_target()

        SubjectAssignmentToTeacher = apps.get_model('portal', 'SubjectAssignmentToTeacher')
        GradeAuditLog = apps.get_model('portal', 'GradeAuditLog')

        assignments = SubjectAssignmentToTeacher.objects.filter(
            teacher_id=self.teacher.id,
            subject_id=self.subject.id,
            term_id=self.term.id,
        ).order_by('form_id')

        self.assertEqual(assignments.count(), 2)
        self.assertEqual(
            list(assignments.values_list('form_id', flat=True)),
            [self.form_one.id, self.form_two.id],
        )

        audit_log = GradeAuditLog.objects.get(pk=self.audit_log.id)
        self.assertEqual(audit_log.form_snapshot_id, self.form_two.id)
        self.assertEqual(audit_log.assignment.form_id, self.form_two.id)
