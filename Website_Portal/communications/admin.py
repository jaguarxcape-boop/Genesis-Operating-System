from django.contrib import admin
from django.utils.html import format_html
from django.utils.safestring import mark_safe
from django.contrib import messages

from .models import SenderIdRequest, SmsCredit, Announcement
from .sender_id_service import (
    mark_submitted_to_telco,
    approve_sender_id_request,
    reject_sender_id_request,
)


def safe_register(model, admin_class):
    if admin.site.is_registered(model):
        admin.site.unregister(model)
    admin.site.register(model, admin_class)


class SenderIdRequestAdmin(admin.ModelAdmin):
    list_display = [
        "requested_sender_id",
        "school_link",
        "organization_name",
        "status_badge",
        "document_preview",
        "requested_by",
        "created_at",
    ]
    list_filter = ["status", "created_at"]
    search_fields = ["requested_sender_id", "organization_name", "school__name", "school__subdomain"]
    readonly_fields = ["created_at", "updated_at", "reviewed_at", "reviewed_by"]
    ordering = ["-created_at"]

    fieldsets = (
        ("Application Details", {
            "fields": ("school", "requested_sender_id", "organization_name", "purpose", "supporting_document", "requested_by")
        }),
        ("Review & Telco Status", {
            "fields": ("status", "rejection_reason", "admin_notes", "reviewed_by", "reviewed_at")
        }),
        ("Timestamps", {
            "fields": ("created_at", "updated_at")
        }),
    )

    actions = ["action_mark_submitted_to_telco", "action_approve_and_activate"]

    def school_link(self, obj):
        return f"{obj.school.name} ({obj.school.subdomain})"
    school_link.short_description = "School"

    def status_badge(self, obj):
        colors = {
            SenderIdRequest.Status.PENDING: "#f59e0b",
            SenderIdRequest.Status.SUBMITTED_TO_TELCO: "#3b82f6",
            SenderIdRequest.Status.APPROVED: "#10b981",
            SenderIdRequest.Status.REJECTED: "#ef4444",
        }
        color = colors.get(obj.status, "#6b7280")
        return format_html(
            '<span style="background-color: {}; color: white; padding: 3px 8px; border-radius: 4px; font-weight: bold; font-size: 11px;">{}</span>',
            color,
            obj.get_status_display(),
        )
    status_badge.short_description = "Status"

    def document_preview(self, obj):
        if obj.supporting_document:
            try:
                return format_html(
                    '<a href="{}" target="_blank" style="font-weight: 600; color: #4f46e5;">View Letterhead / Doc</a>',
                    obj.supporting_document.url
                )
            except Exception:
                return mark_safe('<span style="color: #ef4444;">Error getting doc URL</span>')
        return mark_safe('<span style="color: #9ca3af;">No document attached</span>')
    document_preview.short_description = "Supporting Document"

    @admin.action(description="Mark selected requests as Submitted to Telecoms by Genesis OS")
    def action_mark_submitted_to_telco(self, request, queryset):
        count = 0
        for obj in queryset:
            if obj.status == SenderIdRequest.Status.PENDING:
                mark_submitted_to_telco(obj, request.user, admin_notes="Submitted to Vynfy/Telco by Genesis OS Operations.")
                count += 1
        self.message_user(request, f"{count} request(s) marked as submitted to telecoms. Schools have been notified.", level=messages.SUCCESS)

    @admin.action(description="Approve & Activate custom Sender ID for selected schools")
    def action_approve_and_activate(self, request, queryset):
        count = 0
        for obj in queryset:
            if obj.status in (SenderIdRequest.Status.PENDING, SenderIdRequest.Status.SUBMITTED_TO_TELCO):
                approve_sender_id_request(obj, request.user, admin_notes="Approved & activated following carrier confirmation.")
                count += 1
        self.message_user(request, f"{count} Sender ID(s) successfully activated on schools! Confirmation emails dispatched.", level=messages.SUCCESS)


safe_register(SenderIdRequest, SenderIdRequestAdmin)


class SmsCreditAdmin(admin.ModelAdmin):
    list_display = ["school", "balance", "cost_per_sms", "sms_sent_count", "sms_failed_count", "updated_at"]
    search_fields = ["school__name", "school__subdomain"]


safe_register(SmsCredit, SmsCreditAdmin)

