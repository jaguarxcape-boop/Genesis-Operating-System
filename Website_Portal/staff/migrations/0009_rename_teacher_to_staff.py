# Generated manually
from django.db import migrations, models
import django.db.models.deletion

class Migration(migrations.Migration):

    dependencies = [
        ('academics', '0006_add_app_level_logical_permissions'),
        ('accounts', '0007_add_app_level_logical_permissions'),
        ('attendance', '0004_add_app_level_logical_permissions'),
        ('staff', '0008_remove_legacy_vp_permissions'),
    ]

    operations = [
        migrations.RenameModel(
            old_name='FormAssignmentToTeacher',
            new_name='FormAssignment',
        ),
        migrations.RenameModel(
            old_name='SubjectAssignmentToTeacher',
            new_name='SubjectAssignment',
        ),
        migrations.RenameModel(
            old_name='TeacherProfile',
            new_name='StaffProfile',
        ),
        migrations.AlterModelTable(
            name='staffprofile',
            table='portal_staffprofile',
        ),
        migrations.AlterModelTable(
            name='subjectassignment',
            table='portal_subjectassignment',
        ),
    ]
