"""
Record teacher edits on a generated document.

The engine's output stays in `plan_data`; a teacher's rewording is stored under
`plan_data['edits']`, keyed by field path and sanitized by `lessons.richtext`
(the allowlist that strips every attribute and drops any tag that is not inline
emphasis or list structure).

These two columns are the provenance for that: which teacher last edited the
document and when, so the printed sheet can disclose that it is no longer the
AI's text alone — the same way `_ai_generated` already discloses an offline
template instead of passing it off as synthesis.

No data migration is needed: existing rows are unedited by definition, so NULL
is the correct value for both columns.
"""

from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('lessons', '0005_tenant_scope_generated_lesson_plan'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name='generatedlessonplan',
            name='edited_by',
            field=models.ForeignKey(
                blank=True,
                help_text='Teacher who last edited this document, for the printed provenance line.',
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='edited_lesson_plans',
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.AddField(
            model_name='generatedlessonplan',
            name='edited_at',
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]
