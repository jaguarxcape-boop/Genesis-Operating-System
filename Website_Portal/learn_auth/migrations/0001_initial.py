import django.db.models.deletion
import uuid
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="LearnAccount",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("phone_e164", models.CharField(max_length=16, unique=True)),
                ("status", models.CharField(choices=[("active", "Active"), ("suspended", "Suspended"), ("deleted", "Deleted")], default="active", max_length=16)),
                ("consent_version", models.CharField(blank=True, max_length=32)),
                ("consent_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("last_login_at", models.DateTimeField(blank=True, null=True)),
            ],
        ),
        migrations.CreateModel(
            name="LearnProfile",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("kind", models.CharField(choices=[("learner", "Learner"), ("teacher", "Teacher")], max_length=16)),
                ("display_name", models.CharField(max_length=80)),
                ("grade_level", models.CharField(blank=True, max_length=40)),
                ("subjects", models.JSONField(blank=True, default=list)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("account", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="profiles", to="learn_auth.learnaccount")),
            ],
        ),
        migrations.CreateModel(
            name="OTPChallenge",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("phone_e164", models.CharField(max_length=16)),
                ("code_hash", models.CharField(max_length=64)),
                ("purpose", models.CharField(choices=[("login", "Login")], default="login", max_length=16)),
                ("attempts", models.PositiveSmallIntegerField(default=0)),
                ("expires_at", models.DateTimeField()),
                ("resend_available_at", models.DateTimeField()),
                ("consumed_at", models.DateTimeField(blank=True, null=True)),
                ("invalidated_at", models.DateTimeField(blank=True, null=True)),
                ("ip_prefix", models.CharField(blank=True, max_length=64)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
            ],
            options={
                "indexes": [
                    models.Index(fields=["phone_e164", "created_at"], name="learn_auth__phone_e_5fd13e_idx"),
                    models.Index(fields=["expires_at"], name="learn_auth__expires_31a655_idx"),
                ],
            },
        ),
        migrations.CreateModel(
            name="LearnSession",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("token_hash", models.CharField(max_length=64, unique=True)),
                ("user_agent", models.CharField(blank=True, max_length=255)),
                ("ip_prefix", models.CharField(blank=True, max_length=64)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("last_seen_at", models.DateTimeField(auto_now=True)),
                ("expires_at", models.DateTimeField()),
                ("absolute_expires_at", models.DateTimeField()),
                ("revoked_at", models.DateTimeField(blank=True, null=True)),
                ("account", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="sessions", to="learn_auth.learnaccount")),
                ("active_profile", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to="learn_auth.learnprofile")),
            ],
        ),
        migrations.CreateModel(
            name="SMSUsageCounter",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("phone_e164", models.CharField(max_length=16)),
                ("ip_prefix", models.CharField(max_length=64, blank=True)),
                ("bucket", models.CharField(max_length=16)),
                ("count", models.PositiveIntegerField(default=0)),
                ("window_start", models.DateTimeField()),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
        ),
        migrations.CreateModel(
            name="LearnSecurityAudit",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("event", models.CharField(max_length=64)),
                ("phone_hash", models.CharField(blank=True, max_length=64)),
                ("ip_prefix", models.CharField(blank=True, max_length=64)),
                ("detail", models.CharField(blank=True, max_length=255)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("account", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="audit_events", to="learn_auth.learnaccount")),
            ],
            options={"indexes": [models.Index(fields=["event", "created_at"], name="learn_auth__event_c00061_idx")]},
        ),
        migrations.AddConstraint(
            model_name="learnprofile",
            constraint=models.UniqueConstraint(fields=("account", "kind"), name="unique_learn_profile_per_kind"),
        ),
        migrations.AddConstraint(
            model_name="smsusagecounter",
            constraint=models.UniqueConstraint(fields=("phone_e164", "ip_prefix", "bucket", "window_start"), name="unique_learn_sms_usage_window"),
        ),
    ]
