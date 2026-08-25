from rest_framework import serializers
from .models import InstitutionalLead, LeadActivity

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
    
    class Meta:
        model = InstitutionalLead
        fields = [
            'uuid', 'school_name', 'institution_level', 'admin_email', 
            'phone_number', 'location', 'status', 'assigned_to', 
            'lead_source', 'priority', 'next_follow_up_date', 
            'last_contacted_date', 'created_at', 'activities',
            'approximate_population', 'current_system', 'pain_points', 'modules_interested'
        ]
        read_only_fields = ['uuid', 'created_at', 'activities']

    def validate_status(self, value):
        request = self.context.get('request')
        if value == InstitutionalLead.StatusChoices.APPROVED:
            if request and hasattr(request.user, 'role') and request.user.role == 'SALES':
                raise serializers.ValidationError("Sales representatives cannot approve/onboard tenants directly. This requires Root Admin authorization.")
        return value
