from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User, School, AdminProfile
from portal.mixins import TenantAwareAdminMixin


def safe_register(model, admin_class):
    if admin.site.is_registered(model):
        admin.site.unregister(model)
    admin.site.register(model, admin_class)


class SchoolAdmin(admin.ModelAdmin):
    list_display = ['name', 'subdomain', 'contact_email', 'enable_attendance_sms', 'sms_sender_id', 'hubtel_sender_id']
    search_fields = ['name', 'subdomain', 'contact_email', 'sms_sender_id', 'hubtel_sender_id']
    readonly_fields = ['uuid', 'created_at']
    ordering = ['name']
    
    fieldsets = (
        ('Basic Information', {
            'fields': ('name', 'subdomain', 'uuid', 'created_at')
        }),
        ('Contact Details', {
            'fields': ('contact_email', 'phone_number', 'address')
        }),
        ('SMS & Communication (Superuser Only)', {
            'fields': ('enable_attendance_sms', 'sms_sender_id', 'hubtel_sender_id', 'sms_template_present', 'sms_template_absent', 'sms_template_late'),
            'description': 'Configure the SMS Sender ID (Vynfy / Telecoms approved) and SMS text templates for this school.'
        }),
    )


safe_register(School, SchoolAdmin)


if admin.site.is_registered(User):
    admin.site.unregister(User)

class CustomUserAdmin(TenantAwareAdminMixin, UserAdmin):
    model = User
    list_display = ['username', 'email', 'first_name', 'last_name', 'role', 'is_approved', 'is_staff']
    list_filter = ['role', 'is_approved', 'is_staff', 'is_superuser', 'is_active']
    fieldsets = UserAdmin.fieldsets + (
        ('Custom Fields', {'fields': ('other_names', 'role', 'is_approved')}),
    )
    add_fieldsets = UserAdmin.add_fieldsets + (
        ('Custom Fields', {
            'classes': ('wide',),
            'fields': ('email', 'first_name', 'last_name', 'other_names', 'role', 'is_approved'),
        }),
    )
    search_fields = ['username', 'first_name', 'last_name', 'other_names', 'email']
    ordering = ['last_name', 'first_name']

    def get_fieldsets(self, request, obj=None):
        fieldsets = list(super().get_fieldsets(request, obj))
        if request.user.is_superuser:
            # Add school to the first fieldset (usually Personal info) or a custom one
            # Let's add it to 'Custom Fields'
            for name, options in fieldsets:
                if name == 'Custom Fields':
                    fields = list(options.get('fields', []))
                    if 'school' not in fields:
                        fields.insert(0, 'school')
                    options['fields'] = tuple(fields)
                    break
            else:
                # If Custom Fields section doesn't exist yet (unlikely here), add it
                fieldsets.append(('Institutional Context', {'fields': ('school',)}))
        return tuple(fieldsets)

    def get_add_fieldsets(self, request):
        add_fieldsets = list(super().get_add_fieldsets(request))
        if request.user.is_superuser:
            for name, options in add_fieldsets:
                if name == 'Custom Fields':
                    fields = list(options.get('fields', []))
                    if 'school' not in fields:
                        fields.insert(0, 'school')
                    options['fields'] = tuple(fields)
                    break
            return tuple(add_fieldsets)

safe_register(User, CustomUserAdmin)


class AdminProfileAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['user', 'phone_number']
    search_fields = ['user__last_name', 'user__first_name']

safe_register(AdminProfile, AdminProfileAdmin)

from .models import SchoolSubscription, SubscriptionPlan, SubscriptionFeature

class SubscriptionFeatureAdmin(admin.ModelAdmin):
    list_display = ['name', 'code']
    search_fields = ['name', 'code']

class SubscriptionPlanAdmin(admin.ModelAdmin):
    list_display = ['name']
    filter_horizontal = ['features']

class SchoolSubscriptionAdmin(admin.ModelAdmin):
    list_display = ['school', 'status', 'plan', 'price_per_student']
    list_filter = ['status', 'plan']
    search_fields = ['school__name']

safe_register(SubscriptionFeature, SubscriptionFeatureAdmin)
safe_register(SubscriptionPlan, SubscriptionPlanAdmin)
safe_register(SchoolSubscription, SchoolSubscriptionAdmin)
