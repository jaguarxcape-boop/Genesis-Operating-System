from django.contrib import admin, messages
from django.utils.html import format_html
from .models import InstitutionalLead
from .services import GenesisSeedingService


def safe_register(model, admin_class):
    if admin.site.is_registered(model):
        admin.site.unregister(model)
    admin.site.register(model, admin_class)


class InstitutionalLeadAdmin(admin.ModelAdmin):
    list_display = ['school_name', 'subdomain', 'institution_level', 'status', 'created_at', 'deployment_status']
    list_filter = ['status', 'institution_level']
    search_fields = ['school_name', 'subdomain', 'admin_email', 'phone_number']
    readonly_fields = ['uuid', 'created_at', 'updated_at']
    actions = ['deploy_genesis_instance']

    def deployment_status(self, obj):
        if obj.status == 'APPROVED':
            return format_html('<span style="color: #10b981; font-weight: bold;">{}</span>', "Deployed")
        return format_html('<span style="color: #64748b;">{}</span>', "Pending Deployment")
    deployment_status.short_description = "Deployment State"

    @admin.action(description="🚀 Deploy Genesis Instance (Provision School)")
    def deploy_genesis_instance(self, request, queryset):
        success_count = 0
        error_count = 0
        
        for lead in queryset:
            try:
                report = GenesisSeedingService.provision_new_tenant(lead)
                
                # Only show credential card if it's a new deployment or re-deployment
                msg_type = messages.SUCCESS if report.get('is_new') else messages.INFO
                prefix = "GenesisOs deployed:" if report.get('is_new') else "GenesisOs already active:"
                
                self.message_user(
                    request, 
                    format_html(
                        "<b>{} {}</b><br>"
                        "Subdomain: {}<br>"
                        "Admin Handle: {}<br>"
                        "Temporary Password: <code style='background: #f1f5f9; padding: 2px 4px;'>{}</code>",
                        prefix,
                        lead.school_name,
                        report['subdomain'],
                        report['admin_user'].username_handle,
                        report['temp_password']
                    ),
                    msg_type
                )
                success_count += 1
            except Exception as e:
                self.message_user(request, f"Seeding failed for {lead.school_name}: {str(e)}", messages.ERROR)
                error_count += 1
                
        if success_count > 0:
            self.message_user(request, f"Processed {success_count} institution(s).", messages.SUCCESS)

    def save_model(self, request, obj, form, change):
        """
        Automate deployment if status is set to APPROVED during save.
        """
        # If the lead is being approved, trigger the seeding engine
        # Only trigger if the status wasn't already APPROVED to prevent infinite loops
        is_approving = obj.status == 'APPROVED' and obj.original_status != 'APPROVED'
        
        # Save the model first to ensure data is persistent
        super().save_model(request, obj, form, change)
        
        if is_approving:
            from django.core.exceptions import ValidationError
            try:
                report = GenesisSeedingService.provision_new_tenant(obj)
                if report.get('is_new'):
                    self.message_user(
                        request,
                        format_html(
                            "🚀 <b>GenesisOs Initiated for {}</b><br>"
                            "Subdomain: {}<br>"
                            "Admin Handle: {}<br>"
                            "Initial Password: <code>{}</code>",
                            obj.school_name,
                            report['subdomain'],
                            report['admin_user'].username_handle,
                            report['temp_password']
                        ),
                                                messages.SUCCESS
                    )
            except ValidationError as e:
                self.message_user(request, f"Deployment aborted: {', '.join(e.messages)}", messages.ERROR)
            except Exception as e:
                self.message_user(request, f"Automatic deployment failed: {str(e)}", messages.ERROR)


safe_register(InstitutionalLead, InstitutionalLeadAdmin)
