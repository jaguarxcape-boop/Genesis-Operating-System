from rest_framework import serializers
from .models import ReferralLink, CommissionRecord
from marketing.serializers import InstitutionalLeadSerializer
from marketing.models import InstitutionalLead

class ReferralLinkSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReferralLink
        fields = ['code', 'clicks', 'created_at']

class CommissionRecordSerializer(serializers.ModelSerializer):
    lead_name = serializers.CharField(source='lead.school_name', read_only=True)
    
    class Meta:
        model = CommissionRecord
        fields = ['id', 'lead', 'lead_name', 'amount', 'status', 'created_at', 'paid_at', 'notes']

class AmbassadorLeadSerializer(serializers.ModelSerializer):
    """Simplified read-only serializer for ambassadors to view their leads."""
    class Meta:
        model = InstitutionalLead
        fields = ['uuid', 'school_name', 'institution_level', 'status', 'created_at', 'updated_at']
        read_only_fields = ['uuid', 'status', 'created_at', 'updated_at']

class AmbassadorLeadCreateSerializer(serializers.ModelSerializer):
    """Serializer used when an ambassador submits a lead manually."""
    class Meta:
        model = InstitutionalLead
        fields = ['school_name', 'institution_level', 'admin_email', 'phone_number', 'location', 'approximate_population']

from accounts.models import User
from django.contrib.auth.password_validation import validate_password
from .models import AmbassadorProfile

class AmbassadorRegistrationSerializer(serializers.ModelSerializer):
    phone_number = serializers.CharField(write_only=True, required=False)
    region = serializers.CharField(write_only=True, required=False)
    location = serializers.CharField(write_only=True, required=False)
    
    class Meta:
        model = User
        fields = ['first_name', 'last_name', 'email', 'phone_number', 'region', 'location']
        extra_kwargs = {
            'first_name': {'required': True},
            'last_name': {'required': True},
            'email': {'required': True},
        }

    def validate_email(self, value):
        from accounts.models import User
        if User.unfiltered_objects.filter(email=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        if User.unfiltered_objects.filter(username_handle=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def create(self, validated_data):
        from django.utils.crypto import get_random_string
        from django.core.mail import EmailMultiAlternatives
        from django.template.loader import render_to_string
        from django.conf import settings
        import logging
        
        logger = logging.getLogger('portal')
        
        phone_number = validated_data.pop('phone_number', None)
        region = validated_data.pop('region', None)
        location = validated_data.pop('location', None)
        email = validated_data.get('email')
        first_name = validated_data.get('first_name', '')
        last_name = validated_data.get('last_name', '')
        
        user = User.objects.create_user(
            username=email, # use email as base username
            email=email,
            password=get_random_string(12), # Auto-generate password
            first_name=first_name,
            last_name=last_name,
            role='AMBASSADOR',
            is_approved=False # Requires manual admin approval
        )
        
        AmbassadorProfile.objects.create(
            user=user,
            phone_number=phone_number,
            region=region,
            location=location,
            onboarding_status=AmbassadorProfile.StatusChoices.PENDING_VERIFICATION # Pending review
        )

        # Dispatch emails
        try:
            # 1. HTML Email to Ambassador
            subject = "We've received your Ambassador application!"
            context = {'first_name': first_name}
            html_content = render_to_string('ambassadors/emails/application_received.html', context)
            text_content = f"Hi {first_name},\n\nThank you for applying to the Genesis OS Ambassador Program. We have successfully received your application, and our team is currently reviewing your details.\n\nWe will contact you shortly regarding the next steps.\n\nBest regards,\nThe Genesis OS Team"
            
            msg = EmailMultiAlternatives(
                subject=subject,
                body=text_content,
                from_email=settings.DEFAULT_FROM_EMAIL,
                to=[email]
            )
            msg.attach_alternative(html_content, "text/html")
            msg.send(fail_silently=True)
            
            # 2. Email to Admin
            admin_msg = EmailMultiAlternatives(
                subject="New Ambassador Registration",
                body=f"A new ambassador has registered.\n\nName: {first_name} {last_name}\nEmail: {email}\nPhone: {phone_number}\nRegion: {region}\nLocation: {location}",
                from_email=settings.DEFAULT_FROM_EMAIL,
                to=[settings.DEFAULT_FROM_EMAIL]
            )
            admin_msg.send(fail_silently=True)
        except Exception as e:
            logger.error(f"Failed to send ambassador registration emails for {email}: {str(e)}")

        return user

class AmbassadorProfileUpdateSerializer(serializers.ModelSerializer):
    phone_number = serializers.CharField(source='ambassador_profile.phone_number', required=False, allow_blank=True, allow_null=True)
    region = serializers.CharField(source='ambassador_profile.region', required=False, allow_blank=True, allow_null=True)
    location = serializers.CharField(source='ambassador_profile.location', required=False, allow_blank=True, allow_null=True)

    class Meta:
        model = User
        fields = ['first_name', 'last_name', 'phone_number', 'region', 'location']
        
    def update(self, instance, validated_data):
        profile_data = validated_data.pop('ambassador_profile', {})
        
        instance.first_name = validated_data.get('first_name', instance.first_name)
        instance.last_name = validated_data.get('last_name', instance.last_name)
        instance.save()
        
        if hasattr(instance, 'ambassador_profile'):
            profile = instance.ambassador_profile
            if 'phone_number' in profile_data:
                profile.phone_number = profile_data['phone_number']
            if 'region' in profile_data:
                profile.region = profile_data['region']
            if 'location' in profile_data:
                profile.location = profile_data['location']
            profile.save()
            
        return instance
