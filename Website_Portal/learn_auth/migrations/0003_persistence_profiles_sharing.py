import django.db.models.deletion
import uuid
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("learn_auth", "0002_allow_multiple_profiles"),
    ]

    operations = [
        migrations.AddField(
            model_name="learnaccount",
            name="pin_hash",
            field=models.CharField(blank=True, max_length=128),
        ),
        migrations.AddField(
            model_name="learnaccount",
            name="recovery_email",
            field=models.EmailField(blank=True, max_length=254),
        ),
        migrations.AddField(
            model_name="learnaccount",
            name="recovery_email_verified_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="learnaccount",
            name="deletion_requested_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="learnprofile",
            name="is_default",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="learnprofile",
            name="is_household_child",
            field=models.BooleanField(default=False),
        ),
        migrations.CreateModel(
            name="LearnArtifact",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("kind", models.CharField(choices=[("goal", "Goal"), ("lesson", "Lesson"), ("practice", "Practice"), ("quiz", "Quiz"), ("teacher_resource", "Teacher resource"), ("objective_draft", "Objective draft"), ("preference", "Preference")], max_length=32)),
                ("external_id", models.CharField(max_length=128)),
                ("payload", models.JSONField()),
                ("version", models.PositiveIntegerField(default=1)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("profile", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="artifacts", to="learn_auth.learnprofile")),
            ],
            options={
                "indexes": [models.Index(fields=["profile", "kind", "updated_at"], name="learn_auth__profile_5d847a_idx")],
            },
        ),
        migrations.CreateModel(
            name="ShareLink",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("token_hash", models.CharField(max_length=64, unique=True)),
                ("title", models.CharField(max_length=160)),
                ("snapshot", models.JSONField()),
                ("expires_at", models.DateTimeField(blank=True, null=True)),
                ("revoked_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("artifact", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="share_links", to="learn_auth.learnartifact")),
                ("profile", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="share_links", to="learn_auth.learnprofile")),
            ],
        ),
        migrations.AddConstraint(
            model_name="learnartifact",
            constraint=models.UniqueConstraint(fields=("profile", "kind", "external_id"), name="unique_learn_profile_artifact"),
        ),
    ]
