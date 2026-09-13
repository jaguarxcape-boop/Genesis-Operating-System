"""Serializers for the portal-facing Sales API.

``SalesLeadSerializer`` lives in ``marketing.serializers`` for backward
compatibility; this module holds the new, portal-only payloads.
"""

from django.db.models import Q
from rest_framework import serializers

from accounts.models import User

from .campaign_engine import MERGE_TAGS, TOKEN_RE
from .models import (
    CampaignRecipientLog,
    InstitutionalLead,
    MarketingCampaign,
)
from .permissions import is_admin_user


class AssignableUserSerializer(serializers.ModelSerializer):
    """Lightweight directory of Sales representatives for the assignee picker."""

    full_name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "username", "first_name", "last_name", "email", "full_name", "role"]
        read_only_fields = fields

    def get_full_name(self, obj):
        parts = [obj.first_name, obj.other_names, obj.last_name]
        name = " ".join(p for p in parts if p)
        return name or obj.username


class LeadAssignSerializer(serializers.Serializer):
    """Payload for ``POST .../sales-leads/{uuid}/assign/``."""

    assigned_to = serializers.PrimaryKeyRelatedField(
        queryset=User.unfiltered_objects.filter(
            role__in=[User.Role.SALES, User.Role.ADMIN]
        ),
        allow_null=True,
        required=True,
    )


class LeadProvisionSerializer(serializers.Serializer):
    """Payload for ``POST .../sales-leads/{uuid}/provision/``."""

    reset_password = serializers.BooleanField(required=False, default=False)


class SalesProfileUpdateSerializer(serializers.Serializer):
    """Validated self-service profile update for Sales/Admin accounts.

    Kept separate from the tenant-aware ``accounts`` serializers because Sales
    accounts are platform-level (they have no ``school`` and therefore cannot
    use ``User.objects`` / the ``/api/admin/accounts/`` user endpoints).
    """

    first_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    last_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    password = serializers.CharField(required=False, allow_blank=True, write_only=True)

    def validate_email(self, value):
        if value in (None, ""):
            return None
        value = value.strip().lower()
        user = self.context["request"].user
        clash = User.unfiltered_objects.filter(email__iexact=value).exclude(pk=user.pk)
        if clash.exists():
            raise serializers.ValidationError("Another account already uses this email.")
        return value

    def validate_password(self, value):
        if not value:
            return value
        from django.contrib.auth.password_validation import validate_password

        validate_password(value, self.context["request"].user)
        return value

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        if "first_name" in validated_data:
            instance.first_name = validated_data["first_name"]
        if "last_name" in validated_data:
            instance.last_name = validated_data["last_name"]
        if "email" in validated_data:
            instance.email = validated_data["email"]
        if password:
            instance.set_password(password)
        instance.save()
        return instance


class CampaignRecipientLogSerializer(serializers.ModelSerializer):
    """Read-only per-recipient delivery record."""

    lead_name = serializers.CharField(source="lead.school_name", read_only=True)

    class Meta:
        model = CampaignRecipientLog
        fields = [
            "id", "lead_name", "phone_number", "rendered_message",
            "status", "task_id", "error_message", "sent_at",
        ]
        read_only_fields = fields

    @staticmethod
    def _mask_phone(value):
        value = str(value or "")
        if len(value) <= 4:
            return "Hidden" if value else ""
        return f"{value[:3]}****{value[-3:]}"

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not is_admin_user(user):
            data["phone_number"] = self._mask_phone(data.get("phone_number"))
            data["rendered_message"] = None
            data["task_id"] = ""
        return data


class MarketingCampaignSerializer(serializers.ModelSerializer):
    """Portal-facing campaign payload (audience is resolved at dispatch time)."""

    target_summary = serializers.CharField(read_only=True)
    progress_percent = serializers.IntegerField(read_only=True)
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = MarketingCampaign
        fields = [
            "id", "title", "sender_id", "status",
            "target_statuses", "target_lead_sources", "target_institution_levels",
            "target_lead_ids", "only_with_demo_activity", "message_template",
            "total_matched", "total_sent", "total_failed",
            "target_summary", "progress_percent", "created_by", "created_by_name",
            "created_at", "updated_at",
        ]
        read_only_fields = [
            "id", "status", "total_matched", "total_sent", "total_failed",
            "target_summary", "progress_percent", "created_by", "created_by_name",
            "created_at", "updated_at",
        ]

    def get_created_by_name(self, obj):
        if not obj.created_by:
            return None
        return obj.created_by.get_full_name() or obj.created_by.username

    def validate_title(self, value):
        value = (value or "").strip()
        if not value:
            raise serializers.ValidationError("A campaign title is required.")
        return value

    def validate_sender_id(self, value):
        value = (value or "").strip()
        if not value:
            raise serializers.ValidationError("A Sender ID is required.")
        if len(value) > 11:
            raise serializers.ValidationError("Sender IDs are limited to 11 characters.")
        if not value.isalnum():
            raise serializers.ValidationError("Sender IDs may only contain letters and numbers.")
        return value

    def validate_message_template(self, value):
        value = (value or "").strip()
        if not value:
            raise serializers.ValidationError("A message template is required.")
        return value

    def validate_target_lead_ids(self, value):
        if not value:
            return []

        cleaned = []
        for item in value:
            try:
                lead_id = int(item)
            except (TypeError, ValueError):
                raise serializers.ValidationError("Lead IDs must be integers.")
            if lead_id < 1:
                raise serializers.ValidationError("Lead IDs must be positive integers.")
            if lead_id not in cleaned:
                cleaned.append(lead_id)

        request = self.context.get("request")
        user = getattr(request, "user", None)
        if is_admin_user(user):
            return cleaned

        visible = InstitutionalLead.objects.filter(
            Q(assigned_to=user) | Q(assigned_to__isnull=True),
            pk__in=cleaned,
        ).count()
        if visible != len(cleaned):
            raise serializers.ValidationError(
                "Selected campaign leads must be visible to the current Sales user."
            )
        return cleaned

    def validate_target_statuses(self, value):
        valid = set(InstitutionalLead.StatusChoices.values)
        unknown = [item for item in (value or []) if item not in valid]
        if unknown:
            raise serializers.ValidationError(f"Unknown status(es): {', '.join(unknown)}.")
        return value or []

    def validate_target_lead_sources(self, value):
        valid = set(InstitutionalLead.LeadSourceChoices.values)
        unknown = [item for item in (value or []) if item not in valid]
        if unknown:
            raise serializers.ValidationError(f"Unknown lead source(s): {', '.join(unknown)}.")
        return value or []

    def validate_target_institution_levels(self, value):
        valid = set(InstitutionalLead.InstitutionLevelChoices.values)
        unknown = [item for item in (value or []) if item not in valid]
        if unknown:
            raise serializers.ValidationError(f"Unknown level(s): {', '.join(unknown)}.")
        return value or []

    def validate(self, attrs):
        template = attrs.get(
            "message_template",
            self.instance.message_template if self.instance is not None else "",
        )
        unknown_tags = sorted(
            {
                tag
                for tag in TOKEN_RE.findall(template or "")
                if tag.lower() not in MERGE_TAGS
            }
        )
        if unknown_tags:
            raise serializers.ValidationError(
                {
                    "message_template": (
                        "Unknown merge tag(s): "
                        + ", ".join(f"{{{tag}}}" for tag in unknown_tags)
                    )
                }
            )
        return attrs
