import uuid

from django.db import migrations, models


def create_initial_version(apps, schema_editor):
    CurriculumDatasetVersion = apps.get_model('lessons', 'CurriculumDatasetVersion')
    CurriculumDatasetVersion.objects.get_or_create(singleton_key=1)


class Migration(migrations.Migration):

    dependencies = [
        ('lessons', '0016_curriculumindicator_source_page'),
    ]

    operations = [
        migrations.CreateModel(
            name='CurriculumDatasetVersion',
            fields=[
                ('singleton_key', models.PositiveSmallIntegerField(default=1, editable=False, primary_key=True, serialize=False)),
                ('version', models.UUIDField(default=uuid.uuid4, editable=False)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
        ),
        migrations.RunPython(create_initial_version, migrations.RunPython.noop),
    ]
