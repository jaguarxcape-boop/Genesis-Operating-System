"""Filtering for the Sales pipeline API.

Powers ``GET /api/marketing/internal/sales-leads/`` querystring controls used by
the portal's ``SalesFilters`` component. Uses ``django-filter`` (already a
dependency) plus a couple of custom methods for relative-date logic.
"""

import django_filters
from django.db.models import Q
from django.utils import timezone

from .models import InstitutionalLead


class InstitutionalLeadFilter(django_filters.FilterSet):
    search = django_filters.CharFilter(method="filter_search")
    status = django_filters.MultipleChoiceFilter(
        choices=InstitutionalLead.StatusChoices.choices
    )
    priority = django_filters.MultipleChoiceFilter(
        choices=InstitutionalLead.PriorityChoices.choices
    )
    lead_source = django_filters.MultipleChoiceFilter(
        choices=InstitutionalLead.LeadSourceChoices.choices
    )
    institution_level = django_filters.MultipleChoiceFilter(
        choices=InstitutionalLead.InstitutionLevelChoices.choices
    )
    assigned_to = django_filters.CharFilter(method="filter_assigned_to")
    needs_follow_up = django_filters.BooleanFilter(method="filter_needs_follow_up")
    overdue = django_filters.BooleanFilter(method="filter_overdue")
    created_after = django_filters.IsoDateTimeFilter(
        field_name="created_at", lookup_expr="gte"
    )
    created_before = django_filters.IsoDateTimeFilter(
        field_name="created_at", lookup_expr="lte"
    )

    class Meta:
        model = InstitutionalLead
        fields = []

    def filter_search(self, queryset, name, value):
        value = (value or "").strip()
        if not value:
            return queryset
        return queryset.filter(
            Q(school_name__icontains=value)
            | Q(admin_email__icontains=value)
            | Q(phone_number__icontains=value)
            | Q(location__icontains=value)
        )

    def filter_assigned_to(self, queryset, name, value):
        value = (value or "").strip()
        if not value:
            return queryset
        if value == "me":
            user = getattr(self.request, "user", None)
            if user and getattr(user, "is_authenticated", False):
                return queryset.filter(assigned_to=user)
            return queryset.none()
        if value == "unassigned":
            return queryset.filter(assigned_to__isnull=True)
        if value.isdigit():
            return queryset.filter(assigned_to_id=int(value))
        return queryset

    def filter_needs_follow_up(self, queryset, name, value):
        if value is None:
            return queryset
        if value:
            return queryset.filter(
                next_follow_up_date__isnull=False,
                next_follow_up_date__lte=timezone.now(),
            )
        return queryset.filter(
            Q(next_follow_up_date__isnull=True)
            | Q(next_follow_up_date__gt=timezone.now())
        )

    def filter_overdue(self, queryset, name, value):
        if value is None:
            return queryset
        start_of_today = timezone.now().replace(
            hour=0, minute=0, second=0, microsecond=0
        )
        if value:
            return queryset.filter(
                next_follow_up_date__isnull=False,
                next_follow_up_date__lt=start_of_today,
            )
        return queryset
