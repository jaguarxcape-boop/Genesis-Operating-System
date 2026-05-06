from rest_framework import serializers
from .tenant_context import get_current_school_id, is_genesis_root
from accounts.models import School

class TenantAwareSerializerMixin:
    """
    Permanent fix for the "school: This field cannot be null" error in DRF.
    
    This mixin automatically injects the active institutional context (school) 
    into the serializer's validated data and fields. This ensures that:
    1. DRF's UniqueTogetherValidator can see the 'school' field.
    2. The 'school' field is automatically populated from the request/subdomain context.
    3. We stop needing manual serializer.save(school=...) band-aids in ViewSets.
    """
    
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        
        # Automatically include 'school' in the fields if it's missing but required by the model
        if 'school' not in self.fields:
            self.fields['school'] = serializers.PrimaryKeyRelatedField(
                queryset=School.objects.all(),
                required=False,
                default=serializers.CreateOnlyDefault(self._get_default_school)
            )

    def _get_default_school(self):
        """Retrieves the school from the active tenant context."""
        school_id = get_current_school_id()
        if school_id:
            return school_id
        
        # Fallback to user's bound school if context is missing
        request = self.context.get('request')
        if request and hasattr(request.user, 'school_id'):
            return request.user.school_id
            
        return None

    def validate(self, attrs):
        """
        Ensures the school is set from context, even if the payload omitted it.
        This satisfies model-level validation and unique constraints.
        """
        if not is_genesis_root():
            school_id = get_current_school_id()
            if school_id:
                attrs['school'] = School.objects.get(id=school_id)
        
        return super().validate(attrs)

class TenantAwareViewSetMixin:
    """
    Mixin for ViewSets to automate institutional isolation.
    """
    def get_queryset(self):
        # The TenantAwareManager already handles filtering via objects.all()
        # but we ensure the manager is used here.
        return super().get_queryset()

    def perform_create(self, serializer):
        # We no longer need to manually pass school=... because 
        # TenantAwareSerializerMixin handles it during validation/save.
        serializer.save()
