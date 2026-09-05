from django.db import migrations
from django.utils import timezone


def heal_orphaned_classes_and_subjects(apps, schema_editor):
    SchoolForm = apps.get_model('academics', 'SchoolForm')
    Subject = apps.get_model('academics', 'Subject')
    now = timezone.now()

    # Soft-delete SchoolForm rows whose department is soft-deleted
    SchoolForm.objects.filter(
        is_deleted=False,
        department__is_deleted=True
    ).update(is_deleted=True, deleted_at=now)

    # Soft-delete Subject rows whose department is soft-deleted
    Subject.objects.filter(
        is_deleted=False,
        department__is_deleted=True
    ).update(is_deleted=True, deleted_at=now)


def reverse_heal(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('academics', '0003_add_pass_mark_to_gradingcriteria'),
    ]

    operations = [
        migrations.RunPython(heal_orphaned_classes_and_subjects, reverse_heal),
    ]

