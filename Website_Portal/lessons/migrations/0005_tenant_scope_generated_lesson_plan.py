"""
Tenant-scope GeneratedLessonPlan: a lesson note belongs to the SCHOOL.

Before this migration a generated plan carried no `school` FK, so nothing tied a
note to the school that owns it. The only link was its author (`teacher`), which
is SET_NULL, so deleting a teacher account produced a plan that no school could
claim — and, because the plan endpoints were open, that any caller could read.

This migration adds the school FK plus the soft-delete columns, backfills every
existing row's school from its author, and then enforces NOT NULL.

Rows with no author cannot be attributed to any school. After this migration the
tenant manager fails closed for rows with no school, so such rows would be
permanently invisible and unowned. They are therefore removed, and every removed
primary key is printed so the deletion is visible in the deploy log rather than
silent.
"""

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


def backfill_school_from_teacher(apps, schema_editor):
    """
    Attributes each existing plan to its author's school.

    Uses the historical model, which carries a plain manager, so this sees every
    row regardless of tenant context.
    """
    GeneratedLessonPlan = apps.get_model('lessons', 'GeneratedLessonPlan')
    db_alias = schema_editor.connection.alias
    manager = GeneratedLessonPlan.objects.using(db_alias)

    attributable = manager.filter(
        teacher__isnull=False, teacher__school__isnull=False
    ).select_related('teacher')

    backfilled = 0
    for plan in attributable:
        plan.school_id = plan.teacher.school_id
        plan.save(update_fields=['school'])
        backfilled += 1

    unattributable = list(
        manager.filter(school__isnull=True).values_list('pk', flat=True)
    )
    if unattributable:
        manager.filter(pk__in=unattributable).delete()

    print(
        f'[lessons] GeneratedLessonPlan tenant backfill: {backfilled} attributed '
        f'to a school, {len(unattributable)} removed as unattributable '
        f'(pks={unattributable}).'
    )


class Migration(migrations.Migration):

    dependencies = [
        ('lessons', '0004_learner_content'),
        ('accounts', '__first__'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        # --- Expand: nullable school + soft-delete columns -------------------
        migrations.AddField(
            model_name='generatedlessonplan',
            name='school',
            field=models.ForeignKey(
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name='%(class)s_records',
                to='accounts.school',
            ),
        ),
        migrations.AddField(
            model_name='generatedlessonplan',
            name='is_deleted',
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name='generatedlessonplan',
            name='deleted_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
        # --- Backfill from the author ---------------------------------------
        migrations.RunPython(
            backfill_school_from_teacher,
            migrations.RunPython.noop,
        ),
        # --- Contract: school is required from here on ----------------------
        migrations.AlterField(
            model_name='generatedlessonplan',
            name='school',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name='%(class)s_records',
                to='accounts.school',
            ),
        ),
    ]
