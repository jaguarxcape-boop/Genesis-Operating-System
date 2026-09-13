"""Lifecycle signals for the Sales CRM.

Keeps an auditable trail without trusting callers: every persisted change to a
lead's status or assignee appends a ``LeadActivity``, and an assignment emails
the new owner. Actors are read from ``instance._audit_actor`` (set by the API
layer) so portal-driven changes are attributed to the right person.

Design notes:
* Change detection reads the *persisted* row in ``pre_save`` instead of relying
  on an in-memory snapshot, which would go stale after the first ``save()``.
* ``update_fields`` is respected, so a change that was not actually written is
  never reported.
* Receivers use ``dispatch_uid`` so re-importing the module cannot double-register
  them (which would duplicate audit entries).
* Audit/notification failures are swallowed and logged — they must never break a
  save.
"""

import logging

from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver

from .context import current_lead_actor
from .models import InstitutionalLead, LeadActivity

logger = logging.getLogger("genesis_os_audit")


def _actor_label(actor):
    if actor is None:
        return "System"
    try:
        full_name = actor.get_full_name()
    except Exception:
        full_name = ""
    return full_name or getattr(actor, "username", None) or "System"


@receiver(
    pre_save,
    sender=InstitutionalLead,
    dispatch_uid="marketing.capture_lead_previous_state",
)
def capture_lead_previous_state(sender, instance, **kwargs):
    """Stash the persisted status/assignee so ``post_save`` can diff them.

    Also stamps the acting user — published by the API layer through
    ``marketing.context.current_lead_actor`` — so a *created* lead can be
    attributed to its author and excluded from the team broadcast. An
    ``_audit_actor`` already set on the instance always wins.
    """

    if getattr(instance, "_audit_actor", None) is None:
        instance._audit_actor = current_lead_actor.get()

    if not instance.pk:
        instance._previous_lead_state = None
        return

    instance._previous_lead_state = (
        InstitutionalLead.objects.filter(pk=instance.pk)
        .values("status", "assigned_to_id")
        .first()
    )


@receiver(
    post_save,
    sender=InstitutionalLead,
    dispatch_uid="marketing.audit_lead_lifecycle",
)
def audit_lead_lifecycle(sender, instance, created, raw=False, **kwargs):
    """Append a CRM activity when the lifecycle materially changed."""

    if raw or created:
        return

    previous = getattr(instance, "_previous_lead_state", None)
    if not previous:
        return

    # Only report fields that were actually persisted.
    update_fields = kwargs.get("update_fields")
    written = set(update_fields) if update_fields else None

    status_changed = previous["status"] != instance.status and (
        written is None or "status" in written
    )
    assignee_changed = previous["assigned_to_id"] != instance.assigned_to_id and (
        written is None or "assigned_to" in written
    )

    if not (status_changed or assignee_changed):
        return

    actor = getattr(instance, "_audit_actor", None)
    label = _actor_label(actor)
    descriptions = []

    if status_changed:
        choices = dict(InstitutionalLead.StatusChoices.choices)
        old_label = choices.get(previous["status"], previous["status"])
        descriptions.append(
            f"Status changed: {old_label} \u2192 {instance.get_status_display()} by {label}."
        )

    if assignee_changed:
        owner = instance.assigned_to
        owner_label = (
            (owner.get_full_name() or owner.username) if owner else "Unassigned"
        )
        descriptions.append(f"Assignee set to {owner_label} by {label}.")

    try:
        LeadActivity.objects.create(
            lead=instance,
            created_by=actor if getattr(actor, "pk", None) else None,
            activity_type=LeadActivity.ActivityTypeChoices.NOTE,
            description=" ".join(descriptions),
        )
    except Exception as exc:  # pragma: no cover - audit is best-effort
        logger.error(
            "[LeadAudit] Failed to record lifecycle change for lead %s: %s",
            instance.pk,
            exc,
        )
        return

    if assignee_changed and instance.assigned_to_id:
        try:
            from .notification_service import LeadNotificationService

            LeadNotificationService.notify_lead_assigned(instance, actor=actor)
        except Exception as exc:  # pragma: no cover - notification is best-effort
            logger.error(
                "[LeadAudit] Failed to notify assignee for lead %s: %s",
                instance.pk,
                exc,
            )


@receiver(
    post_save,
    sender=InstitutionalLead,
    dispatch_uid="marketing.notify_lead_created",
)
def notify_lead_created(sender, instance, created, raw=False, **kwargs):
    """Alert the Sales team the moment a lead is captured.

    Hooked on the model rather than on each view, so it covers *every* entry
    point — the public landing page (``LeadCaptureView``), ambassador referrals
    (``AmbassadorLeadViewSet``), the in-portal Sales form
    (``SalesLeadViewSet``) and Django admin.

    Best-effort: a mail outage must never break lead capture.
    """

    if raw or not created:
        return

    try:
        from .notification_service import LeadNotificationService

        LeadNotificationService.dispatch_all(
            instance, actor=getattr(instance, "_audit_actor", None)
        )
    except Exception as exc:  # pragma: no cover - notification is best-effort
        logger.error(
            "[LeadNotification] Failed to dispatch new-lead notifications for %s: %s",
            instance.pk,
            exc,
        )

