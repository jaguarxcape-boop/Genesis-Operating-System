from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0001_initial'),
        ('lessons', '0010_generatedlessonplan_version'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='LessonSupportNote',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('is_deleted', models.BooleanField(default=False)),
                ('deleted_at', models.DateTimeField(blank=True, null=True)),
                ('lesson_key', models.CharField(default='lesson-1', max_length=100)),
                ('note_type', models.CharField(choices=[('teacher', 'Teacher Notes'), ('learner', 'Learner Notes')], db_index=True, max_length=20)),
                ('content', models.JSONField(default=dict)),
                ('generation_context', models.JSONField(default=dict)),
                ('source_version', models.PositiveIntegerField(default=1)),
                ('version', models.PositiveIntegerField(default=1)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('generated_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='generated_lesson_support_notes', to=settings.AUTH_USER_MODEL)),
                ('lesson_plan', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='support_notes', to='lessons.generatedlessonplan')),
                ('school', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='%(class)s_records', to='accounts.school')),
            ],
            options={
                'ordering': ['lesson_key', 'note_type'],
            },
        ),
        migrations.AddConstraint(
            model_name='lessonsupportnote',
            constraint=models.UniqueConstraint(fields=('lesson_plan', 'lesson_key', 'note_type'), name='unique_support_note_per_lesson'),
        ),
    ]
