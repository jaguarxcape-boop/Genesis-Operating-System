from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('ai_coach_questions', '0005_alter_publicquestionfeedback_id_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='publicquestiongeneration',
            name='generation_feedback',
            field=models.JSONField(blank=True, default=dict, help_text='Structured count and curriculum coverage outcome'),
        ),
    ]
