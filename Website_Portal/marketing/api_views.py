"""Portal-facing Sales API (``/api/marketing/internal/...``).

This module owns the salesperson experience: a scoped lead pipeline, activity
timeline, funnel analytics and self-service profile. Tenant provisioning and
SMS campaign endpoints are added in later phases.
"""

from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Q
from django.db.models.functions import TruncDate
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters as drf_filters
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User

from .api_serializers import (
    AssignableUserSerializer,
    CampaignRecipientLogSerializer,
    LeadAssignSerializer,
    LeadProvisionSerializer,
    MarketingCampaignSerializer,
    SalesProfileUpdateSerializer,
)
from .campaign_engine import (
    CampaignAudienceResolver,
    CampaignDispatchWorker,
    SMSTokenizerAndCalculator,
)
from .filters import InstitutionalLeadFilter
from .models import (
    CampaignRecipientLog,
    InstitutionalLead,
    LeadActivity,
    MarketingCampaign,
)
from .permissions import IsAdminOrSuperuser, IsSalesOrAdmin, is_admin_user
from .serializers import LeadActivitySerializer, SalesLeadSerializer
from .services import GenesisSeedingService


class SalesLeadPagination(PageNumberPagination):
    """Adds ``?page_size=`` support on top of the project-wide default of 50."""

    page_size = 25
    page_size_query_param = "page_size"
    max_page_size = 100


def scope_leads_for(user):
    """Return the leads ``user`` is allowed to see.

    Sales representatives see the shared, unassigned pool plus their own leads;
    Admins/superusers see everything. This is the single source of truth for
    list, retrieve, analytics *and* activity scoping.
    """

    queryset = InstitutionalLead.objects.all()
    if not user or not getattr(user, "is_authenticated", False):
        return queryset.none()
    if is_admin_user(user):
        return queryset
    return queryset.filter(Q(assigned_to=user) | Q(assigned_to__isnull=True))


def build_analytics(leads):
    """Aggregate the funnel metrics consumed by the dashboard widgets."""

    now = timezone.now()
    start_of_today = now.replace(hour=0, minute=0, second=0, microsecond=0)

    status_counts = {
        row["status"]: row["n"]
        for row in leads.values("status").annotate(n=Count("id"))
    }
    labels = dict(InstitutionalLead.StatusChoices.choices)
    funnel = [
        {
            "status": key,
            "label": labels.get(key, key),
            "count": status_counts.get(key, 0),
        }
        for key in InstitutionalLead.StatusChoices.values
    ]

    total = sum(status_counts.values())
    won = status_counts.get(InstitutionalLead.StatusChoices.APPROVED, 0)
    lost = status_counts.get(InstitutionalLead.StatusChoices.REJECTED, 0)

    activity_rows = (
        LeadActivity.objects.filter(
            lead__in=leads, created_at__gte=now - timedelta(days=14)
        )
        .annotate(day=TruncDate("created_at"))
        .values("day")
        .annotate(count=Count("id"))
        .order_by("day")
    )

    return {
        "totals": {
            "all": total,
            "open": total - won - lost,
            "won": won,
            "lost": lost,
        },
        "funnel": funnel,
        "conversion_rate": round((won / total) * 100, 1) if total else 0.0,
        "new_last_7_days": leads.filter(
            created_at__gte=now - timedelta(days=7)
        ).count(),
        "needs_attention": {
            "overdue_followups": leads.filter(
                next_follow_up_date__isnull=False,
                next_follow_up_date__lt=start_of_today,
            ).count(),
            "unassigned": leads.filter(assigned_to__isnull=True).count(),
            "stale_14_days": leads.filter(
                updated_at__lt=now - timedelta(days=14),
                status__in=[
                    InstitutionalLead.StatusChoices.PENDING,
                    InstitutionalLead.StatusChoices.CONTACTED,
                ],
            ).count(),
        },
        "by_source": list(
            leads.values("lead_source")
            .annotate(count=Count("id"))
            .order_by("-count")
        ),
        "by_priority": list(
            leads.values("priority").annotate(count=Count("id")).order_by("-count")
        ),
        "activity_last_14_days": [
            {"date": row["day"], "count": row["count"]} for row in activity_rows
        ],
    }


class SalesLeadViewSet(viewsets.ModelViewSet):
    """Scoped CRUD for institutional leads (DELETE is intentionally blocked)."""

    serializer_class = SalesLeadSerializer
    permission_classes = [IsSalesOrAdmin]
    lookup_field = "uuid"
    http_method_names = ["get", "post", "patch", "head", "options"]
    pagination_class = SalesLeadPagination
    filter_backends = [
        DjangoFilterBackend,
        drf_filters.SearchFilter,
        drf_filters.OrderingFilter,
    ]
    filterset_class = InstitutionalLeadFilter
    search_fields = ["school_name", "admin_email", "phone_number", "location"]
    ordering_fields = [
        "created_at",
        "updated_at",
        "school_name",
        "priority",
        "status",
        "next_follow_up_date",
    ]
    ordering = ["-created_at"]

    def get_queryset(self):
        return (
            scope_leads_for(self.request.user)
            .select_related("assigned_to", "referred_by")
            .prefetch_related("activities")
        )

    def perform_update(self, serializer):
        # `_audit_actor` is read by the marketing signals to attribute the
        # lifecycle audit entry to the person who made the change.
        serializer.save(_audit_actor=self.request.user)

    def perform_create(self, serializer):
        """Create the lead, publishing the actor for the create-time signals.

        ``_audit_actor`` cannot be passed through ``serializer.save(...)`` on the
        create path: DRF's ``ModelSerializer.create()`` forwards extra kwargs
        straight into ``Model.objects.create()``, which raises ``TypeError`` for
        a non-field kwarg. (Only ``update()`` uses ``setattr``, which is why
        ``perform_update`` can pass it directly.) A ``ContextVar`` is used
        instead so ``pre_save`` can stamp the attribute before the INSERT, which
        lets the team broadcast exclude the creating rep.
        """

        from .context import current_lead_actor

        token = current_lead_actor.set(self.request.user)
        try:
            serializer.save()
        finally:
            current_lead_actor.reset(token)

    @action(detail=False, methods=["get"])
    def assignees(self, request):
        """Directory of Sales representatives for the assignee picker."""

        users = User.unfiltered_objects.filter(role=User.Role.SALES).order_by(
            "first_name", "last_name", "username"
        )
        return Response(AssignableUserSerializer(users, many=True).data)

    @action(detail=True, methods=["post"], permission_classes=[IsAdminOrSuperuser])
    def assign(self, request, uuid=None):
        """Admin-only (re)assignment of a lead to a representative."""

        lead = self.get_object()
        serializer = LeadAssignSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        lead.assigned_to = serializer.validated_data["assigned_to"]
        lead._audit_actor = request.user
        lead.save(update_fields=["assigned_to", "updated_at"])
        return Response(self.get_serializer(lead).data)

    @action(detail=True, methods=["post"], permission_classes=[IsAdminOrSuperuser])
    def provision(self, request, uuid=None):
        """Admin-only onboarding: create the tenant and its administrator.

        Idempotent — re-running returns the existing tenant. The temporary
        password is never returned in the response; it is emailed to the
        applicant by ``GenesisSeedingService``.
        """

        lead = self.get_object()
        if lead.status not in (
            InstitutionalLead.StatusChoices.READY_FOR_APPROVAL,
            InstitutionalLead.StatusChoices.APPROVED,
        ):
            return Response(
                {"detail": "Only leads that are 'Ready for Approval' can be onboarded."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = LeadProvisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            lead._audit_actor = request.user
            result = GenesisSeedingService.provision_new_tenant(
                lead, reset_password=serializer.validated_data.get("reset_password", False)
            )
        except Exception as exc:
            return Response(
                {"detail": f"Provisioning failed: {exc}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        lead.refresh_from_db()
        return Response(
            {
                "school_id": result["school"].id,
                "subdomain": result["subdomain"],
                "admin_handle": result["admin_user"].username_handle,
                "is_new_school": result["is_new"],
                "temp_password_issued": bool(result["temp_password"]),
                "status": lead.status,
            }
        )


class LeadActivityViewSet(viewsets.ModelViewSet):
    """Activity timeline, scoped to leads the caller may see.

    Append-only: ``GET`` and ``POST`` only. ``created_by`` and ``created_at`` are
    stamped by ``perform_create``, so allowing ``PATCH`` would let a
    representative rewrite what a note says — or backdate its follow-up — with no
    trace of the edit. Nothing in the portal ever updates an activity
    (``getLeadActivities`` has no importers; ``createLeadActivity`` is POST-only),
    so the verb was a writer-less surface.
    """

    serializer_class = LeadActivitySerializer
    permission_classes = [IsSalesOrAdmin]
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        return LeadActivity.objects.filter(
            lead__in=scope_leads_for(self.request.user)
        ).select_related("lead", "created_by")

    def perform_create(self, serializer):
        lead = serializer.validated_data.get("lead")
        if lead is not None and not scope_leads_for(self.request.user).filter(
            pk=lead.pk
        ).exists():
            raise PermissionDenied("You do not have access to this lead.")
        serializer.save(created_by=self.request.user)


class SalesAnalyticsView(APIView):
    """Funnel / pipeline analytics for the currently authenticated salesperson."""

    permission_classes = [IsSalesOrAdmin]

    def get(self, request):
        return Response(build_analytics(scope_leads_for(request.user)))


class SalesProfileUpdateView(APIView):
    """Self-service profile update for platform-level Sales/Admin accounts.

    Bypasses the tenant-aware ``UserViewSet`` (Sales users may have no school).
    """

    permission_classes = [IsSalesOrAdmin]

    def patch(self, request):
        serializer = SalesProfileUpdateSerializer(
            instance=request.user,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(
            {"detail": "Profile updated successfully."}, status=status.HTTP_200_OK
        )


# Campaigns may be dispatched (or re-dispatched after a pause) from these states.
DISPATCHABLE_STATUSES = (
    MarketingCampaign.StatusChoices.DRAFT,
    MarketingCampaign.StatusChoices.PAUSED_FAILED,
)


def campaign_has_explicit_target(campaign):
    """True when the campaign is not the implicit "All leads" audience."""

    return bool(
        (campaign.target_lead_ids or [])
        or (campaign.target_statuses or [])
        or (campaign.target_lead_sources or [])
        or (campaign.target_institution_levels or [])
        or campaign.only_with_demo_activity
    )


def campaign_audience_queryset_for(user):
    """Scope campaign audiences to the leads the launcher may operate on."""

    if is_admin_user(user):
        return None
    return scope_leads_for(user)


def claim_campaign_for_dispatch(campaign_id):
    """Atomically claim a campaign for dispatch.

    Locks the row and flips it to ``QUEUED`` so two operators hitting "Launch"
    simultaneously cannot double-dispatch the same audience. Returns the
    claimed campaign, or ``None`` when it is not in a dispatchable state.
    """

    with transaction.atomic():
        campaign = (
            MarketingCampaign.objects.select_for_update().filter(pk=campaign_id).first()
        )
        if campaign is None or campaign.status not in DISPATCHABLE_STATUSES:
            return None
        campaign.status = MarketingCampaign.StatusChoices.QUEUED
        campaign.save(update_fields=["status", "updated_at"])
        return campaign


def claim_campaign_failed_retry(campaign_id):
    """Atomically requeue failed recipient logs for a campaign retry."""

    with transaction.atomic():
        campaign = (
            MarketingCampaign.objects.select_for_update().filter(pk=campaign_id).first()
        )
        if campaign is None or campaign.status in (
            MarketingCampaign.StatusChoices.QUEUED,
            MarketingCampaign.StatusChoices.PROCESSING,
        ):
            return None, 0

        failed_logs = campaign.recipients.select_for_update().filter(
            status=CampaignRecipientLog.StatusChoices.FAILED
        )
        retry_count = failed_logs.count()
        if retry_count < 1:
            return campaign, 0

        failed_logs.update(
            status=CampaignRecipientLog.StatusChoices.QUEUED,
            error_message=None,
            task_id="",
            sent_at=None,
        )
        campaign.total_sent = campaign.recipients.filter(
            status=CampaignRecipientLog.StatusChoices.SENT
        ).count()
        campaign.total_failed = campaign.recipients.filter(
            status=CampaignRecipientLog.StatusChoices.FAILED
        ).count()
        campaign.status = MarketingCampaign.StatusChoices.QUEUED
        campaign.save(
            update_fields=["total_sent", "total_failed", "status", "updated_at"]
        )
        return campaign, retry_count


class MarketingCampaignViewSet(viewsets.ModelViewSet):
    """SMS campaign composer.

    Sales reps and admins can draft/edit/preview; only an admin may launch
    (dispatching spends real telco credit).
    """

    serializer_class = MarketingCampaignSerializer
    permission_classes = [IsSalesOrAdmin]
    pagination_class = SalesLeadPagination
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        queryset = MarketingCampaign.objects.all().select_related("created_by").prefetch_related("recipients")
        if is_admin_user(self.request.user):
            return queryset
        return queryset.filter(created_by=self.request.user)

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    def update(self, request, *args, **kwargs):
        campaign = self.get_object()
        if campaign.status not in DISPATCHABLE_STATUSES:
            return Response(
                {"detail": "Only draft or paused campaigns can be edited."},
                status=status.HTTP_409_CONFLICT,
            )
        return super().update(request, *args, **kwargs)

    @action(detail=True, methods=["post"])
    def preview(self, request, pk=None):
        """Resolve the audience and render sample messages (no dispatch)."""

        campaign = self.get_object()
        base_queryset = campaign_audience_queryset_for(request.user)
        audience = CampaignAudienceResolver.from_campaign(
            campaign, base_queryset=base_queryset
        ).resolve()
        preview = SMSTokenizerAndCalculator.preview(
            campaign.message_template, audience["recipients"]
        )
        if not is_admin_user(request.user):
            for sample in preview["samples"]:
                phone = sample.get("phone") or ""
                sample["phone"] = f"{phone[:3]}****{phone[-3:]}" if len(phone) > 4 else "Hidden"
        return Response(
            {
                "audience": {
                    "matched": audience["matched"],
                    "unique_recipients": audience["unique_recipients"],
                    "invalid_phone": audience["invalid_phone"],
                    "duplicate_phone": audience["duplicate_phone"],
                },
                "preview": preview,
            }
        )

    @action(detail=True, methods=["post"], permission_classes=[IsSalesOrAdmin])
    def launch(self, request, pk=None):
        """Snapshot recipients and queue the campaign for background dispatch."""

        campaign = self.get_object()
        base_queryset = campaign_audience_queryset_for(request.user)

        if not is_admin_user(request.user):
            if campaign.created_by_id != request.user.id:
                raise PermissionDenied(
                    "Sales representatives can only launch campaigns they created."
                )
            if not campaign_has_explicit_target(campaign):
                return Response(
                    {
                        "detail": (
                            "Sales campaigns must have at least one audience filter "
                            "or selected-lead audience before launch."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            audience = CampaignAudienceResolver.from_campaign(
                campaign, base_queryset=base_queryset
            ).resolve()
            sales_limit = getattr(settings, "MARKETING_SALES_CAMPAIGN_RECIPIENT_LIMIT", 50)
            if audience["unique_recipients"] > sales_limit:
                return Response(
                    {
                        "detail": (
                            f"Sales campaign launches are limited to {sales_limit} "
                            "deliverable recipients. Ask an administrator to launch this campaign."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

        claimed = claim_campaign_for_dispatch(campaign.pk)
        if claimed is None:
            return Response(
                {
                    "detail": (
                        "This campaign is already queued, processing, or complete."
                    )
                },
                status=status.HTTP_409_CONFLICT,
            )

        worker = CampaignDispatchWorker(
            claimed, actor=request.user, base_queryset=base_queryset
        )
        worker.prepare_recipients()

        if not claimed.recipients.exists():
            # Nothing dialable — release the claim back to DRAFT.
            claimed.status = MarketingCampaign.StatusChoices.DRAFT
            claimed.save(update_fields=["status", "updated_at"])
            return Response(
                {"detail": "No deliverable recipients matched this audience."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        worker.launch(background=True)
        return Response(
            {
                "detail": "Campaign queued for dispatch.",
                "campaign_id": claimed.pk,
                "recipients": claimed.total_matched,
            }
        )

    @action(
        detail=True,
        methods=["post"],
        url_path="retry-failed",
        permission_classes=[IsSalesOrAdmin],
    )
    def retry_failed(self, request, pk=None):
        """Queue only failed recipient logs for another dispatch attempt."""

        campaign = self.get_object()
        base_queryset = campaign_audience_queryset_for(request.user)
        failed_count = campaign.recipients.filter(
            status=CampaignRecipientLog.StatusChoices.FAILED
        ).count()

        if failed_count < 1:
            return Response(
                {"detail": "This campaign has no failed recipients to retry."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not is_admin_user(request.user):
            if campaign.created_by_id != request.user.id:
                raise PermissionDenied(
                    "Sales representatives can only retry campaigns they created."
                )
            if not campaign_has_explicit_target(campaign):
                return Response(
                    {
                        "detail": (
                            "Sales campaigns must have at least one audience filter "
                            "or selected-lead audience before retry."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            sales_limit = getattr(settings, "MARKETING_SALES_CAMPAIGN_RECIPIENT_LIMIT", 50)
            if failed_count > sales_limit:
                return Response(
                    {
                        "detail": (
                            f"Sales campaign retries are limited to {sales_limit} "
                            "failed recipients. Ask an administrator to retry this campaign."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

        claimed, retry_count = claim_campaign_failed_retry(campaign.pk)
        if claimed is None:
            return Response(
                {"detail": "This campaign is already queued or processing."},
                status=status.HTTP_409_CONFLICT,
            )
        if retry_count < 1:
            return Response(
                {"detail": "This campaign has no failed recipients to retry."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        worker = CampaignDispatchWorker(
            claimed, actor=request.user, base_queryset=base_queryset
        )
        worker.launch(background=True)
        return Response(
            {
                "detail": "Failed recipients queued for retry.",
                "campaign_id": claimed.pk,
                "recipients": retry_count,
            }
        )

    @action(detail=True, methods=["get"])
    def recipients(self, request, pk=None):
        """Paginated delivery records for this campaign."""

        campaign = self.get_object()
        queryset = campaign.recipients.all().select_related("lead")
        page = self.paginate_queryset(queryset)
        serializer = CampaignRecipientLogSerializer(
            page or queryset, many=True, context={"request": request}
        )
        if page is not None:
            return self.get_paginated_response(serializer.data)
        return Response(serializer.data)
