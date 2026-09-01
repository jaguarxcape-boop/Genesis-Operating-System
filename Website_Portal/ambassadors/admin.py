from django.contrib import admin
from .models import AmbassadorProfile, ReferralLink, CommissionRecord

def safe_register(model, admin_class):
    if admin.site.is_registered(model):
        admin.site.unregister(model)
    admin.site.register(model, admin_class)

class AmbassadorProfileAdmin(admin.ModelAdmin):
    list_display = ('user', 'onboarding_status', 'phone_number', 'region', 'created_at')
    list_filter = ('onboarding_status', 'region')
    search_fields = ('user__username_handle', 'user__email', 'user__first_name', 'user__last_name', 'phone_number')

safe_register(AmbassadorProfile, AmbassadorProfileAdmin)

class ReferralLinkAdmin(admin.ModelAdmin):
    list_display = ('ambassador', 'code', 'clicks', 'created_at')
    search_fields = ('ambassador__username_handle', 'ambassador__email', 'code')
    readonly_fields = ('clicks', 'created_at')

safe_register(ReferralLink, ReferralLinkAdmin)

class CommissionRecordAdmin(admin.ModelAdmin):
    list_display = ('ambassador', 'lead', 'amount', 'status', 'created_at', 'paid_at')
    list_filter = ('status',)
    search_fields = ('ambassador__username_handle', 'ambassador__email')

safe_register(CommissionRecord, CommissionRecordAdmin)
