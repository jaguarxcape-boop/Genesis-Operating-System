from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User

@admin.register(User)
class CustomUserAdmin(UserAdmin):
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
