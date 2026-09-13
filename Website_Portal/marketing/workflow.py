"""Lead lifecycle state machine for the Sales module.

Single source of truth for which status transitions are structurally legal and
which are reserved for administrators. It is consumed by the API serializer
(``marketing.serializers.SalesLeadSerializer.validate_status``) and mirrored by
the frontend constants in ``PortalFrontEnd/src/pages/Sales/salesConstants.js``.

Note: model-level writes (Django admin, ``GenesisSeedingService``) are NOT
forced through this map — operators occasionally need to move a lead
out-of-band. Role enforcement happens at the API boundary instead.
"""

from rest_framework.exceptions import ValidationError

from .models import InstitutionalLead

S = InstitutionalLead.StatusChoices

#: Allowed forward transitions per current status.
LEAD_TRANSITIONS = {
    S.PENDING: {S.CONTACTED, S.REJECTED},
    S.CONTACTED: {S.READY_FOR_APPROVAL, S.REJECTED, S.PENDING},
    S.READY_FOR_APPROVAL: {S.APPROVED, S.REJECTED, S.CONTACTED},
    S.APPROVED: set(),                       # terminal — onboarding complete
    S.REJECTED: {S.PENDING, S.CONTACTED},     # allow revival of dead leads
}

#: Statuses only reachable by ADMIN / superuser (never SALES).
ADMIN_ONLY_STATUSES = frozenset({S.APPROVED})


def can_transition(current, target):
    """True when moving ``current`` -> ``target`` is structurally legal."""
    if current == target:
        return True
    return target in LEAD_TRANSITIONS.get(current, set())


def assert_transition(current, target, *, is_admin):
    """Raise ``ValidationError`` when a transition is illegal or admin-only."""
    if current == target:
        return
    if target in ADMIN_ONLY_STATUSES and not is_admin:
        raise ValidationError(
            {"status": "Only an administrator can approve or onboard a lead."}
        )
    if not can_transition(current, target):
        raise ValidationError(
            {"status": f"Illegal status transition: {current} \u2192 {target}."}
        )
