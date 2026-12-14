import json

from django import forms
from django.conf import settings
from django.contrib import admin, messages
from django.http import HttpResponseRedirect, JsonResponse
from django.shortcuts import get_object_or_404
from django.urls import path, reverse
from django.utils.html import format_html

from .campaign_engine import (
    CampaignAudienceResolver,
    CampaignDispatchWorker,
    SMSTokenizerAndCalculator,
)
from .models import (
    CampaignRecipientLog,
    FeaturedBadge,
    InstitutionalLead,
    LeadActivity,
    MarketingCampaign,
)
from .services import GenesisSeedingService


#: Friendly starting point for hand-picked (admin action) campaigns.
DEFAULT_CAMPAIGN_TEMPLATE = (
    "Hello {school_name}, this is Genesis OS. We help schools in {location} run "
    "admissions, academics and fees on a single platform. Reply YES for a "
    "10-minute walkthrough."
)


def safe_register(model, admin_class):
    if admin.site.is_registered(model):
        admin.site.unregister(model)
    admin.site.register(model, admin_class)


class MarketingCampaignAdminForm(forms.ModelForm):
    """
    Replaces the raw JSON textareas with human checkbox pills so sales/marketing
    staff can build a segment without hand-writing JSON. ``target_lead_ids`` stays
    a hidden JSON field populated by the ``InstitutionalLead`` admin action.
    """

    target_statuses = forms.MultipleChoiceField(
        choices=InstitutionalLead.StatusChoices.choices,
        widget=forms.CheckboxSelectMultiple(attrs={'class': 'genesis-segment-pill'}),
        required=False,
        help_text="Leave everything unchecked to ignore lifecycle status.",
    )
    target_lead_sources = forms.MultipleChoiceField(
        choices=InstitutionalLead.LeadSourceChoices.choices,
        widget=forms.CheckboxSelectMultiple(attrs={'class': 'genesis-segment-pill'}),
        required=False,
        help_text="Leave everything unchecked to ignore lead source.",
    )
    target_institution_levels = forms.MultipleChoiceField(
        choices=InstitutionalLead.InstitutionLevelChoices.choices,
        widget=forms.CheckboxSelectMultiple(attrs={'class': 'genesis-segment-pill'}),
        required=False,
        help_text="Leave everything unchecked to ignore institution level.",
    )
    target_lead_ids = forms.JSONField(required=False, widget=forms.HiddenInput)

    class Meta:
        model = MarketingCampaign
        fields = '__all__'

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)

        if not self.instance.pk:
            self.fields['sender_id'].initial = getattr(settings, 'VYNFY_SENDER_ID', 'GenesisOs')

        # Preselect persisted JSON lists on the change form.
        for name in ('target_statuses', 'target_lead_sources', 'target_institution_levels'):
            self.initial.setdefault(name, getattr(self.instance, name, []) or [])
            self.initial[name] = getattr(self.instance, name, []) or []
        self.initial['target_lead_ids'] = getattr(self.instance, 'target_lead_ids', []) or []

        self.fields['message_template'].widget.attrs.update({
            'rows': 5,
            'class': 'vLargeTextField genesis-sms-template',
            'placeholder': 'Hello {school_name}, ...',
        })
        self.fields['sender_id'].widget.attrs['maxlength'] = 11

    def clean_target_lead_ids(self):
        """
        Guarantees the model receives a list (never ``None``) — the underlying
        ``JSONField`` is non-nullable, and the hidden input can post nothing at
        all when JavaScript never runs.
        """
        return self.cleaned_data.get('target_lead_ids') or []



class InstitutionalLeadAdmin(admin.ModelAdmin):
    list_display = ['school_name', 'subdomain', 'institution_level', 'status', 'created_at', 'deployment_status']
    list_filter = ['status', 'institution_level']
    search_fields = ['school_name', 'subdomain', 'admin_email', 'phone_number']
    readonly_fields = ['uuid', 'created_at', 'updated_at']
    actions = ['deploy_genesis_instance', 'create_targeted_campaign']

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

    @admin.action(description="✉️ Create Targeted SMS Campaign from Selected")
    def create_targeted_campaign(self, request, queryset):
        """
        Captures the hand-picked lead IDs into a new draft campaign so the
        operator can compose the SMS, preview the audience and choose when to
        spend telco credit. ``InstitutionalLead`` itself is never modified.
        """
        lead_ids = list(queryset.order_by('pk').values_list('pk', flat=True))
        if not lead_ids:
            self.message_user(request, "No leads were selected.", messages.WARNING)
            return None

        campaign = MarketingCampaign.objects.create(
            title=f"Targeted SMS — {len(lead_ids)} hand-picked school(s)",
            sender_id=getattr(settings, 'VYNFY_SENDER_ID', 'GenesisOs'),
            target_lead_ids=lead_ids,
            message_template=DEFAULT_CAMPAIGN_TEMPLATE,
            created_by=request.user if getattr(request.user, 'is_authenticated', False) else None,
        )

        change_url = reverse('admin:marketing_marketingcampaign_change', args=[campaign.pk])
        self.message_user(
            request,
            format_html(
                "Draft campaign <a href=\"{}\"><b>{}</b></a> created for {} lead(s). "
                "Review the preview panel, then launch the dispatch.",
                change_url, campaign.title, len(lead_ids),
            ),
            messages.SUCCESS,
        )
        return HttpResponseRedirect(change_url)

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


class MarketingCampaignAdmin(admin.ModelAdmin):
    """
    Composer for targeted SMS campaigns with a live audience/cost preview panel
    (see ``change_form_template``) and JSON endpoints for preview, test-send and
    dispatch launch.
    """

    form = MarketingCampaignAdminForm
    change_form_template = 'admin/marketing/marketingcampaign/change_form.html'

    list_display = ['title', 'status_badge', 'target_summary', 'audience_progress', 'created_at']
    list_filter = ['status', 'only_with_demo_activity', 'created_at']
    search_fields = ['title', 'message_template', 'sender_id']
    date_hierarchy = 'created_at'
    actions = ['launch_selected_campaigns']

    readonly_fields = [
        'status', 'target_summary', 'recipient_summary',
        'total_matched', 'total_sent', 'total_failed',
        'created_by', 'created_at', 'updated_at',
    ]

    fieldsets = (
        ('Campaign Details', {
            'fields': ('title', 'sender_id', 'status', 'message_template'),
            'description': (
                "Available merge tags: <code>{school_name}</code>, "
                "<code>{subdomain}</code>, <code>{location}</code>, "
                "<code>{contact_email}</code>. Unknown tags are left untouched and "
                "flagged in the live preview."
            ),
        }),
        ('Audience Segmentation', {
            'fields': (
                'target_lead_ids',
                'target_statuses',
                'target_lead_sources',
                'target_institution_levels',
                'only_with_demo_activity',
                'target_summary',
            ),
            'description': (
                "Hand-picked leads (populated via the Institutional Leads action) "
                "take precedence and bypass every other filter below."
            ),
        }),
        ('Dispatch Metrics', {
            'fields': ('total_matched', 'total_sent', 'total_failed', 'recipient_summary'),
        }),
        ('Audit Trail', {
            'fields': ('created_by', 'created_at', 'updated_at'),
            'classes': ('collapse',),
        }),
    )

    class Media:
        css = {'all': ('marketing/css/admin_campaign.css',)}
        js = ('marketing/js/admin_campaign_preview.js',)


    # ------------------------------------------------------------------
    # Changelist / readonly presentation
    # ------------------------------------------------------------------
    def status_badge(self, obj):
        palette = {
            MarketingCampaign.StatusChoices.DRAFT: '#64748b',
            MarketingCampaign.StatusChoices.QUEUED: '#0ea5e9',
            MarketingCampaign.StatusChoices.PROCESSING: '#f59e0b',
            MarketingCampaign.StatusChoices.COMPLETED: '#10b981',
            MarketingCampaign.StatusChoices.PAUSED_FAILED: '#ef4444',
        }
        return format_html(
            '<span style="color:{}; font-weight:bold;">{}</span>',
            palette.get(obj.status, '#64748b'),
            obj.get_status_display(),
        )
    status_badge.short_description = 'Status'

    def audience_progress(self, obj):
        if not obj.total_matched:
            return "No audience snapshot yet"
        return format_html(
            '{} / {} sent ({}%)'
            + (' • <span style="color:#ef4444;">{} failed</span>' if obj.total_failed else ''),
            obj.total_sent, obj.total_matched, obj.progress_percent,
            obj.total_failed,
        )
    audience_progress.short_description = 'Progress'

    def recipient_summary(self, obj):
        if not obj.pk:
            return "Save the campaign to snapshot recipients."
        total = obj.recipients.count()
        if not total:
            return "No recipients snapshotted yet — use the preview panel to size the audience."
        url = reverse('admin:marketing_campaignrecipientlog_changelist')
        return format_html(
            '{} queued • {} sent • {} failed — '
            '<a href="{}?campaign__id__exact={}">view recipient log</a>',
            total,
            obj.recipients.filter(status=CampaignRecipientLog.StatusChoices.SENT).count(),
            obj.recipients.filter(status=CampaignRecipientLog.StatusChoices.FAILED).count(),
            url, obj.pk,
        )
    recipient_summary.short_description = 'Recipient Breakdown'

    # ------------------------------------------------------------------
    # Preview / dispatch JSON endpoints
    # ------------------------------------------------------------------
    def get_urls(self):
        custom = [
            path(
                '<path:object_id>/preview/',
                self.admin_site.admin_view(self.preview_view),
                name='marketing_marketingcampaign_preview',
            ),
            path(
                '<path:object_id>/launch/',
                self.admin_site.admin_view(self.launch_view),
                name='marketing_marketingcampaign_launch',
            ),
            path(
                '<path:object_id>/test-send/',
                self.admin_site.admin_view(self.test_send_view),
                name='marketing_marketingcampaign_test_send',
            ),
        ]
        return custom + super().get_urls()

    @staticmethod
    def _payload(request):
        """Reads the composer payload (JSON body from the JS panel)."""
        if request.content_type == 'application/json' and request.body:
            try:
                return json.loads(request.body.decode('utf-8'))
            except (TypeError, ValueError):
                return {}
        return request.POST.dict()

    @staticmethod
    def _resolve_lead_ids(payload, campaign):
        """
        Prefers the IDs held by the hidden input (unsaved composer state) and
        falls back to the persisted campaign values.
        """
        raw = payload.get('target_lead_ids')
        if raw in (None, '', '[]'):
            return campaign.target_lead_ids or []
        return CampaignAudienceResolver._clean_id_list(raw)

    def preview_view(self, request, object_id):
        """
        Returns the live audience size, per-segment SMS cost and sample renders
        for the *current* (possibly unsaved) composer state.
        """
        campaign = get_object_or_404(MarketingCampaign, pk=object_id)
        payload = self._payload(request)

        criteria = {
            'target_statuses': payload.get('target_statuses') or campaign.target_statuses,
            'target_lead_sources': (
                payload.get('target_lead_sources') or campaign.target_lead_sources
            ),
            'target_institution_levels': (
                payload.get('target_institution_levels') or campaign.target_institution_levels
            ),
            'target_lead_ids': self._resolve_lead_ids(payload, campaign),
            'only_with_demo_activity': payload.get(
                'only_with_demo_activity', campaign.only_with_demo_activity
            ),
        }

        audience = CampaignAudienceResolver.from_payload(criteria).resolve()
        template = payload.get('message_template') or campaign.message_template
        cost = SMSTokenizerAndCalculator.preview(template, audience['recipients'])

        return JsonResponse({
            'ok': True,
            'campaign_id': campaign.pk,
            'sender_id': payload.get('sender_id') or campaign.sender_id,
            'audience': {
                'matched': audience['matched'],
                'unique_recipients': audience['unique_recipients'],
                'invalid_phone': audience['invalid_phone'],
                'duplicate_phone': audience['duplicate_phone'],
            },
            'cost': cost,
        })

    def launch_view(self, request, object_id):
        """Snapshots the audience and dispatches the campaign in the background."""
        campaign = get_object_or_404(MarketingCampaign, pk=object_id)

        if campaign.status == MarketingCampaign.StatusChoices.PROCESSING:
            return JsonResponse(
                {'ok': False, 'error': 'This campaign is already dispatching.'},
                status=409,
            )

        worker = CampaignDispatchWorker(campaign, actor=request.user)
        payload_user = getattr(request, 'user', None)
        worker.actor = payload_user if getattr(payload_user, 'pk', None) else None

        audience = worker.prepare_recipients()

        if not campaign.recipients.exists():
            return JsonResponse({
                'ok': False,
                'error': (
                    'No deliverable recipients were resolved '
                    f"({audience['invalid_phone']} invalid number(s), "
                    f"{audience['duplicate_phone']} duplicate(s) skipped)."
                ),
            }, status=400)

        worker.launch(background=True)
        return JsonResponse({
            'ok': True,
            'campaign_id': campaign.pk,
            'status': campaign.status,
            'total_matched': campaign.total_matched,
            'audience': {
                'matched': audience['matched'],
                'unique_recipients': audience['unique_recipients'],
            },
        })

    def test_send_view(self, request, object_id):
        """
        Sends exactly one SMS to the operator's own number so the final rendering
        can be eyeballed before campaign budget is committed.
        """
        campaign = get_object_or_404(MarketingCampaign, pk=object_id)
        payload = self._payload(request)

        raw_number = (
            payload.get('test_phone')
            or getattr(request.user, 'phone_number', None)
            or ''
        )
        phone = CampaignAudienceResolver.normalize_phone(raw_number)
        if not phone:
            return JsonResponse(
                {'ok': False, 'error': 'Provide a valid test phone number.'},
                status=400,
            )

        lead_ids = self._resolve_lead_ids(payload, campaign)
        lead = InstitutionalLead.objects.filter(pk__in=lead_ids).first()
        if lead is None:
            lead = InstitutionalLead.objects.order_by('pk').first()

        message = SMSTokenizerAndCalculator.render(
            payload.get('message_template') or campaign.message_template, lead
        )
        analysis = SMSTokenizerAndCalculator.analyze(message)

        try:
            dispatcher = CampaignDispatchWorker._get_dispatcher()
            task_id = dispatcher.send_message(
                phone_number=phone,
                message=message,
                sender_id=payload.get('sender_id') or campaign.sender_id,
                metadata={'type': 'marketing_campaign_test', 'campaign_id': campaign.pk},
            )
        except Exception as exc:
            return JsonResponse({'ok': False, 'error': str(exc)}, status=502)

        return JsonResponse({
            'ok': True,
            'phone': phone,
            'task_id': str(task_id or ''),
            'message': message,
            'encoding': analysis['encoding'],
            'segments': analysis['segments'],
        })

    # ------------------------------------------------------------------
    # Persistence hooks
    # ------------------------------------------------------------------
    def save_model(self, request, obj, form, change):
        if not obj.created_by_id and getattr(request.user, 'is_authenticated', False):
            obj.created_by = request.user
        super().save_model(request, obj, form, change)

    def change_view(self, request, object_id, form_url='', extra_context=None):
        """Injects the composer endpoint URLs used by the preview panel."""
        extra_context = extra_context or {}
        extra_context.update({
            'campaign_preview_url': reverse(
                'admin:marketing_marketingcampaign_preview', args=[object_id]
            ),
            'campaign_launch_url': reverse(
                'admin:marketing_marketingcampaign_launch', args=[object_id]
            ),
            'campaign_test_send_url': reverse(
                'admin:marketing_marketingcampaign_test_send', args=[object_id]
            ),
            'merge_tags': ['school_name', 'subdomain', 'location', 'contact_email'],
        })
        return super().change_view(request, object_id, form_url, extra_context=extra_context)

    @admin.action(description="🚀 Launch selected SMS campaigns")
    def launch_selected_campaigns(self, request, queryset):
        launched = 0
        for campaign in queryset:
            if campaign.status == MarketingCampaign.StatusChoices.PROCESSING:
                continue

            worker = CampaignDispatchWorker(campaign, actor=request.user)
            worker.prepare_recipients()

            if not campaign.recipients.exists():
                self.message_user(
                    request,
                    f"'{campaign.title}' has no deliverable recipients — skipped.",
                    messages.WARNING,
                )
                continue

            worker.launch(background=True)
            launched += 1

        if launched:
            self.message_user(
                request, f"Queued {launched} campaign(s) for dispatch.", messages.SUCCESS
            )


class CampaignRecipientLogAdmin(admin.ModelAdmin):
    """Read-only audit trail of every SMS the campaign engine attempted."""

    list_display = ['phone_number', 'lead', 'campaign', 'status', 'sent_at', 'task_id']
    list_filter = ['status', 'campaign', 'created_at']
    search_fields = ['phone_number', 'lead__school_name', 'task_id', 'rendered_message']
    date_hierarchy = 'created_at'
    list_select_related = ['lead', 'campaign']
    readonly_fields = [
        'campaign', 'lead', 'phone_number', 'rendered_message',
        'status', 'task_id', 'error_message', 'sent_at', 'created_at',
    ]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return bool(request.user.is_superuser)


class FeaturedBadgeAdmin(admin.ModelAdmin):
    list_display = [
        'provider_name', 'site', 'placement', 'is_published', 'sort_order', 'updated_at',
    ]
    list_filter = ['site', 'placement', 'is_published']
    list_editable = ['is_published', 'sort_order']
    search_fields = ['provider_name', 'alt_text', 'destination_url']
    ordering = ['site', 'placement', 'sort_order', 'provider_name']
    readonly_fields = ['created_at', 'updated_at']
    fieldsets = (
        ('Badge content', {
            'fields': ('provider_name', 'image_url', 'destination_url', 'alt_text'),
        }),
        ('Display', {
            'fields': ('site', 'placement', 'is_published', 'sort_order'),
        }),
        ('Timestamps', {
            'fields': ('created_at', 'updated_at'),
        }),
    )


safe_register(InstitutionalLead, InstitutionalLeadAdmin)
safe_register(MarketingCampaign, MarketingCampaignAdmin)
safe_register(CampaignRecipientLog, CampaignRecipientLogAdmin)
safe_register(FeaturedBadge, FeaturedBadgeAdmin)



