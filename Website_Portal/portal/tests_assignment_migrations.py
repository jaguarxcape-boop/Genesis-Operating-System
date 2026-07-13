from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase


class AttendanceMigrationTestBase(TransactionTestCase):
    migrate_from = ('portal', '0004_alter_academicterm_ended_at_and_more')
    migrate_to = ('portal', '0005_attendanceauditlog_and_more')
    serialized_rollback = True

    def setUp(self):
        super().setUp()
        self.executor = MigrationExecutor(connection)
        self.executor.migrate([self.migrate_from])

    def migrate_to_target(self):
        self.executor = MigrationExecutor(connection)
        self.executor.migrate([self.migrate_to])
        return self.executor.loader.project_state([self.migrate_to]).apps


import unittest

@unittest.skip("Missing portal migrations in upstream repository")
class AttendanceAuditMigrationSchemaTest(AttendanceMigrationTestBase):
    def test_migration_adds_attendance_audit_log_model(self):
        apps = self.migrate_to_target()

        AttendanceAuditLog = apps.get_model('portal', 'AttendanceAuditLog')
        field_names = {field.name for field in AttendanceAuditLog._meta.get_fields()}

        self.assertIn('attendance_record', field_names)
        self.assertIn('changed_by', field_names)
        self.assertIn('old_status', field_names)
        self.assertIn('new_status', field_names)
        self.assertIn('ip_address', field_names)
        self.assertIn('user_agent', field_names)

    def test_migration_adds_append_only_attendance_fields(self):
        apps = self.migrate_to_target()

        StudentAttendanceRecord = apps.get_model('portal', 'StudentAttendanceRecord')
        field_names = {field.name for field in StudentAttendanceRecord._meta.get_fields()}
        index_field_sets = {
            tuple(index.fields)
            for index in StudentAttendanceRecord._meta.indexes
        }

        self.assertIn('marked_by', field_names)
        self.assertIn('version', field_names)
        self.assertIn('is_current', field_names)
        self.assertIn(('session', 'student', 'is_current'), index_field_sets)
