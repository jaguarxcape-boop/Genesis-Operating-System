from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("learn_auth", "0001_initial"),
    ]

    operations = [
        migrations.RemoveConstraint(
            model_name="learnprofile",
            name="unique_learn_profile_per_kind",
        ),
    ]
