import django.db.models.deletion
import uuid
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("learn_auth", "0003_persistence_profiles_sharing"),
    ]

    operations = [
        migrations.CreateModel(
            name="ShareReport",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("reason", models.CharField(max_length=64)),
                ("details", models.CharField(blank=True, max_length=500)),
                ("ip_prefix", models.CharField(blank=True, max_length=64)),
                ("resolved_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("share", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="reports", to="learn_auth.sharelink")),
            ],
        ),
    ]
