"""DRF serializers for the Communications module."""
from rest_framework import serializers

from academics.models import Department, SchoolForm
from students.models import StudentProfile

from .models import Announcement, AnnouncementDispatch, SmsCredit


class AnnouncementDispatchSerializer(serializers.ModelSerializer):
    """Per-recipient delivery record (used in delivery reports + retry)."""

    class Meta:
        model = AnnouncementDispatch
        fields = [
            "id", "recipient_name", "recipient_email", "recipient_phone",
            "student_name", "channel", "status", "error_message", "sent_at",
        ]


class AnnouncementSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(
        source="created_by.get_full_name", read_only=True, default=None
    )
    last_modified_by_name = serializers.CharField(
        source="last_modified_by.get_full_name", read_only=True, default=None
    )
    audience_forms = serializers.PrimaryKeyRelatedField(
        many=True, queryset=SchoolForm.unfiltered_objects.all(), required=False
    )
    audience_students = serializers.PrimaryKeyRelatedField(
        many=True, queryset=StudentProfile.unfiltered_objects.all(), required=False
    )
    audience_departments = serializers.PrimaryKeyRelatedField(
        many=True, queryset=Department.unfiltered_objects.all(), required=False
    )
    audience_forms_detail = serializers.SerializerMethodField()
    audience_departments_detail = serializers.SerializerMethodField()
    audience_students_detail = serializers.SerializerMethodField()
    debtor_form_name = serializers.CharField(
        source="debtor_form.name", read_only=True, default=None
    )

    class Meta:
        model = Announcement
        fields = [
            "id", "title", "body", "channels", "audience_type",
            "audience_forms", "audience_forms_detail",
            "audience_departments", "audience_departments_detail",
            "audience_students", "audience_students_detail",
            "debtor_min_balance", "debtor_form", "debtor_form_name",
            "status", "total_recipients", "total_dispatched",
            "total_delivered", "total_failed",
            "sms_cost_estimated", "sms_cost_actual",
            "sent_at", "created_at", "created_by_name", "last_modified_by_name",
        ]
        read_only_fields = [
            "status", "total_recipients", "total_dispatched",
            "total_delivered", "total_failed",
            "sms_cost_estimated", "sms_cost_actual",
            "sent_at", "created_at",
        ]

    def get_audience_forms_detail(self, obj):
        return [
            {"id": f.id, "name": f.name}
            for f in obj.audience_forms.all().only("id", "name")
        ]

    def get_audience_departments_detail(self, obj):
        return [
            {"id": d.id, "name": d.name}
            for d in obj.audience_departments.all().only("id", "name")
        ]

    def get_audience_students_detail(self, obj):
        """Lightweight student summary used by the composer picker + history list."""
        return [
            {
                "id": s.id,
                "name": s.user.get_full_name() or s.user.username,
                "admission_number": s.admission_number or "",
                "form": s.form.name if s.form else "",
                "guardian_name": s.guardian_name or "",
                "guardian_phone": s.guardian_phone or "",
            }
            for s in obj.audience_students.select_related("user", "form")
        ]

    def validate(self, attrs):
        audience_type = attrs.get(
            "audience_type", getattr(self.instance, "audience_type", None)
        )
        if "audience_students" in attrs:
            students = attrs.pop("audience_students")
            # Re-add for `save()` — an explicit [] clears stale assignments.
            attrs["audience_students"] = students
            if audience_type == Announcement.AudienceType.BY_STUDENTS:
                if not students:
                    raise serializers.ValidationError(
                        {
                            "audience_students": (
                                "Select at least one student for the 'Specific Students' audience."
                            )
                        }
                    )
                request = self.context.get("request")
                school = (
                    getattr(getattr(request, "user", None), "school", None)
                    if request
                    else None
                )
                if school is not None:
                    foreign = [s for s in students if s.school_id != school.id]
                    if foreign:
                        raise serializers.ValidationError(
                            {
                                "audience_students": (
                                    "One or more selected students do not belong to your school."
                                )
                            }
                        )
        return attrs

    def validate_channels(self, value):
        valid = {"EMAIL", "SMS"}
        value = list(value or [])
        if not value:
            raise serializers.ValidationError("At least one channel (EMAIL/SMS) is required.")
        unknown = set(value) - valid
        if unknown:
            raise serializers.ValidationError(f"Unknown channel: {', '.join(sorted(unknown))}")

        request = self.context.get("request")
        school = getattr(getattr(request, "user", None), "school", None) if request else None
        if school:
            sub = getattr(school, "subscription", None)
            if "SMS" in value and (not sub or not sub.can_send_sms):
                raise serializers.ValidationError(
                    "Your subscription plan does not include Direct SMS Blasting ('comm_sms'). Please upgrade your plan."
                )
            if "EMAIL" in value and (not sub or not sub.can_send_email):
                raise serializers.ValidationError(
                    "Your subscription plan does not include Bulk Email Broadcasting ('comm_email'). Please upgrade your plan."
                )

        return value


class SmsCreditSerializer(serializers.ModelSerializer):
    """SMS credit balance + pricing for the school."""

    class Meta:
        model = SmsCredit
        fields = [
            "balance", "total_purchased", "total_spent",
            "sms_sent_count", "sms_failed_count", "cost_per_sms",
        ]