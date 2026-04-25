from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User, School, AdminProfile
from portal.mixins import TenantAwareAdminMixin

@admin.register(School)
class SchoolAdmin(admin.ModelAdmin):
    list_display = ['name', 'subdomain', 'contact_email', 'phone_number', 'created_at']
    search_fields = ['name', 'subdomain', 'contact_email']
    readonly_fields = ['uuid', 'created_at']
    ordering = ['name']

if admin.site.is_registered(User):
    admin.site.unregister(User)

@admin.register(User)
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

@admin.register(AdminProfile)
class AdminProfileAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
    list_display = ['user', 'phone_number']
    search_fields = ['user__last_name', 'user__first_name']
