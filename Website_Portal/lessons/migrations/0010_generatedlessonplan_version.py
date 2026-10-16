from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('lessons', '0009_curriculumindicator_nb_alerts_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='generatedlessonplan',
            name='version',
            field=models.PositiveIntegerField(default=1),
        ),
    ]
