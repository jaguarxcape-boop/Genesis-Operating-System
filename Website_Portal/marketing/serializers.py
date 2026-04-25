from rest_framework import serializers
from .models import InstitutionalLead

class InstitutionalLeadSerializer(serializers.ModelSerializer):
    class Meta:
        model = InstitutionalLead
        fields = ['school_name', 'institution_level', 'admin_email', 'phone_number', 'location', 'uuid', 'created_at']
        read_only_fields = ['uuid', 'created_at']
