from django.db import migrations

def migrate_existing_role_permissions(apps, schema_editor):
    Permission = apps.get_model('auth', 'Permission')
    ContentType = apps.get_model('contenttypes', 'ContentType')
    Role = apps.get_model('accounts', 'Role')

    academics_ct, _ = ContentType.objects.get_or_create(app_label='academics', model='academicyear')

    manage_academics_perm, _ = Permission.objects.get_or_create(
        codename='manage_academics',
        content_type=academics_ct,
        defaults={'name': 'Can manage academic calendar and curriculum structure'}
    )

    manage_timetables_perm, _ = Permission.objects.get_or_create(
        codename='manage_timetables',
        content_type=academics_ct,
        defaults={'name': 'Can manage timetables and assignments'}
    )

    old_calendar_perm = Permission.objects.filter(codename='manage_academic_calendar', content_type=academics_ct).first()
    old_curriculum_perm = Permission.objects.filter(codename='manage_curriculum', content_type=academics_ct).first()

    for role in Role.objects.all():
        role_perms = set(role.permissions.all())
        updated = False

        if (old_calendar_perm and old_calendar_perm in role_perms) or (old_curriculum_perm and old_curriculum_perm in role_perms):
            role.permissions.add(manage_academics_perm)
            updated = True

        staff_ct = ContentType.objects.filter(app_label='staff', model='teacherprofile').first()
        old_staff_assign_perm = Permission.objects.filter(codename='manage_staff_assignments', content_type=staff_ct).first() if staff_ct else None
        if old_staff_assign_perm and old_staff_assign_perm in role_perms:
            role.permissions.add(manage_timetables_perm)
            updated = True

def reverse_migrate_permissions(apps, schema_editor):
    pass

class Migration(migrations.Migration):

    dependencies = [
        ('academics', '0006_add_app_level_logical_permissions'),
        ('accounts', '0007_add_app_level_logical_permissions'),
    ]

    operations = [
        migrations.AlterModelOptions(
            name='academicyear',
            options={
                'ordering': ['-year'],
                'permissions': [
                    ('manage_academics', 'Can manage academic calendar and curriculum structure'),
                    ('manage_timetables', 'Can manage timetables and assignments'),
                ],
                'verbose_name_plural': 'Academic Years'
            },
        ),
        migrations.RunPython(migrate_existing_role_permissions, reverse_code=reverse_migrate_permissions),
    ]
