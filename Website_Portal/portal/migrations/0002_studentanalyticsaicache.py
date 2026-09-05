# Generated for StudentAnalyticsAICache

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('portal', '0001_initial'),
        ('accounts', '0008_school_email_template_absent_and_more'),
    ]

    operations = [
        migrations.CreateModel(
            name='StudentAnalyticsAICache',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('student_id', models.PositiveBigIntegerField()),
                ('input_fingerprint', models.CharField(max_length=64)),
                ('analysis', models.JSONField()),
                ('metadata', models.JSONField(default=dict)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('school', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to='accounts.school')),
            ],
            options={
                'indexes': [models.Index(fields=['school', 'student_id'], name='portal_stud_school__student_idx')],
                'constraints': [models.UniqueConstraint(fields=('school', 'student_id'), name='unique_student_ai_cache_scope')],
            },
        ),
    ]

