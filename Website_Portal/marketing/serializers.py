from django.utils import timezone
from rest_framework import serializers

from accounts.models import User

from .models import InstitutionalLead, LeadActivity
from .permissions import is_admin_user
from .workflow import ADMIN_ONLY_STATUSES, assert_transition

class InstitutionalLeadSerializer(serializers.ModelSerializer):
    referral_code = serializers.CharField(write_only=True, required=False)

    class Meta:
        model = InstitutionalLead
        fields = ['school_name', 'institution_level', 'admin_email', 'phone_number', 'location', 'uuid', 'created_at', 'referral_code']
        read_only_fields = ['uuid', 'created_at']

class LeadActivitySerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source='created_by.get_full_name', read_only=True)
    lead = serializers.SlugRelatedField(
        slug_field='uuid',
        queryset=InstitutionalLead.objects.all()
    )

    class Meta:
        model = LeadActivity
        fields = ['id', 'lead', 'activity_type', 'description', 'created_by_name', 'created_at', 'next_follow_up_at']
        read_only_fields = ['id', 'created_by_name', 'created_at']

class SalesLeadSerializer(serializers.ModelSerializer):
    activities = LeadActivitySerializer(many=True, read_only=True)
    assigned_to = serializers.PrimaryKeyRelatedField(
        # Sales accounts are platform-level (often school=None), so the
        # tenant-aware ``User.objects`` manager would hide them. Use the
        # unfiltered manager and restrict to assignable roles.
        queryset=User.unfiltered_objects.filter(
            role__in=[User.Role.SALES, User.Role.ADMIN]
        ),
        required=False,
        allow_null=True,
    )
    assigned_to_name = serializers.SerializerMethodField()
    referred_by_name = serializers.SerializerMethodField()
    days_open = serializers.SerializerMethodField()
    is_overdue = serializers.SerializerMethodField()

    class Meta:
        model = InstitutionalLead
        fields = [
            'id', 'uuid', 'school_name', 'institution_level', 'admin_email',
            'phone_number', 'location', 'subdomain', 'status', 'assigned_to',
            'assigned_to_name', 'referred_by_name', 'lead_source', 'priority',
            'next_follow_up_date', 'last_contacted_date', 'created_at',
            'updated_at', 'activities', 'days_open', 'is_overdue',
            'approximate_population', 'current_system', 'pain_points',
            'modules_interested'
        ]
        read_only_fields = [
            'id', 'uuid', 'created_at', 'updated_at', 'activities',
            'assigned_to_name', 'referred_by_name', 'days_open', 'is_overdue'
        ]

    # --- computed fields -------------------------------------------------
    def _user_label(self, user):
        if not user:
            return None
        return user.get_full_name() or user.username

    def get_assigned_to_name(self, obj):
        return self._user_label(obj.assigned_to)

    def get_referred_by_name(self, obj):
        return self._user_label(obj.referred_by)

    def get_days_open(self, obj):
        if not obj.created_at:
            return 0
        return max((timezone.now() - obj.created_at).days, 0)

    def get_is_overdue(self, obj):
        return bool(
            obj.next_follow_up_date and obj.next_follow_up_date < timezone.now()
        )

    # --- validation ------------------------------------------------------
    def validate_status(self, value):
        is_admin = is_admin_user(getattr(self.context.get('request'), 'user', None))
        if self.instance is not None:
            assert_transition(self.instance.status, value, is_admin=is_admin)
        elif value in ADMIN_ONLY_STATUSES and not is_admin:
            raise serializers.ValidationError(
                "Only an administrator can create an approved lead."
            )
        return value

    def validate_assigned_to(self, value):
        """Sales reps may claim an unassigned lead, but never reassign others'."""
        user = getattr(self.context.get('request'), 'user', None)
        if is_admin_user(user):
            return value
        if value is None:
            return value
        current = self.instance.assigned_to_id if self.instance else None
        if getattr(value, 'id', None) == getattr(user, 'id', None) and current in (
            None, getattr(value, 'id', None)
        ):
            return value
        raise serializers.ValidationError(
            "Only an administrator can assign leads to another representative."
        )

    def validate_phone_number(self, value):
        value = (value or '').strip().replace(' ', '')
        if not value:
            raise serializers.ValidationError("A contact phone number is required.")
        return value
