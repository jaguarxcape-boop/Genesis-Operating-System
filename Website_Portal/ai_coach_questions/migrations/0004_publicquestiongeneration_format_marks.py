from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('ai_coach_questions', '0003_publicquestiongeneration_publicquestionfeedback_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='publicquestiongeneration',
            name='question_format',
            field=models.CharField(
                choices=[('multiple_choice', 'Multiple choice'), ('subjective', 'Written response')],
                db_index=True,
                default='multiple_choice',
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='publicquestiongeneration',
            name='total_marks',
            field=models.PositiveSmallIntegerField(blank=True, null=True),
        ),
    ]
