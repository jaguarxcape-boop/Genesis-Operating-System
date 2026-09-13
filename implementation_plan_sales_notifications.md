# Implementation Plan — Lead Submission Notifications

> **Companion document.** This is a *new, separate* plan. The existing root
> `implementation_plan.md` documents the completed Sales Module Revamp and its
> delivery/verification record — it is deliberately left untouched. Rename or merge this
> file if you prefer a single plan document.

## [Overview]

When an institutional lead is submitted, Genesis OS currently sends **no alert at all**; the fix is to revive and extend the existing (but never-invoked) `LeadNotificationService` so that **every** lead creation — from the public landing page, an ambassador, the in-portal Sales UI, or Django admin — emails an alert to **all Sales representatives and all superusers**.

**Root cause (verified).** `marketing/notification_service.py::LeadNotificationService.dispatch_all()` is fully implemented but `dispatch_all` appears **exactly once in the entire codebase — its own definition**. Nothing calls it:

* `marketing/views.py::LeadCaptureView.perform_create` (`views.py:26-39`) saves the lead, applies an optional referral, and returns.
* `marketing/signals.py::audit_lead_lifecycle` (`signals.py:66-67`) explicitly `return`s when `created=True`, so the create path is a deliberate no-op.
* `ambassadors/views.py::AmbassadorLeadViewSet.perform_create` (`ambassadors/views.py:104-108`) saves and returns.

The only live notification is `notify_lead_assigned`, which fires on *assignment* (an update), never on creation.

**Scope.** Backend only. Email only (confirmed with the requester), sent through **Brevo** via the existing `portal.services.messaging.BrevoMessagingService`, with the Django mailer retained as a resilience fallback. No new models, no migrations, no frontend changes, no new packages.

**Context that constrains the design.**

| Fact | Evidence | Consequence |
|---|---|---|
| No in-app notification infrastructure exists | No `Notification` model anywhere; no notifications app in `INSTALLED_APPS` (`settings.py:134-162`); no bell/centre component in `PortalFrontEnd/src` | "Alerts" must be email. `PremiumNotificationProvider` is per-browser toasts and cannot reach other users. |
| `User` has **no** `phone_number` field | `accounts/models.py:245-370`; phone numbers exist only on `School`, `AdminProfile`, `AmbassadorProfile` | SMS broadcast to reps is impossible without schema work → out of scope. |
| No Celery / task queue | `docs/genesis-os-system-index.md:411` (M4); only `threading.Thread` is used (`campaign_engine.py:607-626`) | Dispatch must be synchronous-with-thread or inline; no broker. |
| `ATOMIC_REQUESTS` is **not** enabled | Not present in settings; Django default is `False` | Each `save()` autocommits, so a `post_save`(created) receiver can safely read the row immediately — no `transaction.on_commit` gymnastics needed. |
| `User.unfiltered_objects` exists, `User.objects` is tenant-aware | `accounts/models.py:312-313`; `.agents/AGENTS.md:64-66` | Recipient lookup **must** use `unfiltered_objects` or platform (school-less) Sales accounts are invisible. |
| `User.save()` forces `role = ADMIN` for superusers | `accounts/models.py:346-348` | Filtering on `role=SALES` alone would silently drop superusers → must OR with `is_superuser=True`, and must **not** match plain `role=ADMIN` (tenant admins). |
| Test email determinism | `marketing/test_lead_audit_signals.py:3,49,62` uses `mail.outbox` | Follow the same pattern; requires an inline (non-thread) dispatch path. |
| `EMAIL_BACKEND` is Anymail→Brevo in prod, console in DEBUG | `settings.py:525-534` | Sending through `django.core.mail` works in prod and is captured by `locmem` in tests. |

**High-level approach.** Add one new orchestrating method (`notify_new_lead_team`) plus a recipient resolver to `LeadNotificationService`, delivering through **Brevo** with the Django mailer as a per-recipient fallback; fire it from a **new `post_save` receiver** on `InstitutionalLead` guarded by `created=True` so every entry point is covered without touching each view; make the send non-blocking via a daemon thread (with a setting to force inline for tests/ops); and — because the alert must state the correct lead source — move the referral-code resolution in `LeadCaptureView` to **before** the insert so the alert is accurate the first time.

**Explicitly out of scope (deferred).** In-app notification centre; SMS to reps; a per-user notification-preference model; digest/batching; overdue-follow-up notifications (raised as Phase 5 in the other plan); notifying reps when a lead's *status* changes (only creation is in scope, though the hook is designed to extend to it).

---

## [Types]

No model changes and **no migrations**. The changes are settings constants, one transient attribute convention, one in-memory tuple, and one `ContextVar`.

### New settings (`Website_Portal/Website_Portal/settings.py`)

Add to the existing "Global Admin Lead & System Notifications" block (currently `settings.py:536-545`):

| Setting | Type | Default | Purpose |
|---|---|---|---|
| `NOTIFY_TEAM_ON_NEW_LEAD_EMAIL` | `bool` via `env_bool` | `True` | Master switch for the Sales/superuser broadcast. |
| `LEAD_ALERT_INCLUDE_SUPERUSERS` | `bool` via `env_bool` | `True` | Whether superusers are on the roster. |
| `LEAD_ALERT_ROLES` | `tuple[str, ...]` | `("SALES",)` | Roles that receive lead alerts. Comma-separated env override, e.g. `LEAD_ALERT_ROLES="SALES,ADMIN"`. |
| `LEAD_NOTIFICATIONS_ASYNC` | `bool` via `env_bool` | `True` | `True` → dispatch on a daemon thread (production). `False` → send inline (tests, plus an ops escape hatch if a broker-less thread ever misbehaves). |
| `LEAD_ALERT_EMAIL_TRANSPORT` | `str`, `"brevo"` \| `"django"` | `"brevo"` | Which transport to prefer. `"brevo"` calls `BrevoMessagingService._dispatch_payload` directly; `"django"` uses `django.core.mail` (Anymail→Brevo in prod). Unknown values fall back to `"brevo"`. **Tests set this to `"django"`** so sends are captured by `mail.outbox` instead of hitting the live Brevo API. |

Parsing pattern to follow (consistent with the existing `env_bool` convention at `settings.py:541-545`):

```python
LEAD_ALERT_ROLES = tuple(
    role.strip().upper()
    for role in os.environ.get("LEAD_ALERT_ROLES", "SALES").split(",")
    if role.strip()
)
```

### New in-memory type (`Website_Portal/marketing/notification_service.py`)

```python
class LeadAlertRecipient(NamedTuple):
    email: str            # normalised, lower-cased
    label: str            # "Rita Rep <rep@st-francis>" for logging / salutation
    user_id: int | None   # None for the synthetic GLOBAL_ADMIN_EMAIL entry
    is_superuser: bool    # drives which review link the email shows
```

### Transient attribute convention (existing pattern, extended)

`InstitutionalLead._audit_actor` is already used by `marketing/signals.py:87` and set by `marketing/api_views.py` in `perform_update`, `assign` and `provision`. This plan additionally stamps it in `pre_save` from a request-scoped `ContextVar`, so the **create**-time notification can exclude the acting user. No schema impact.

### New `ContextVar` module (`Website_Portal/marketing/context.py` — new file)

```python
import contextvars

#: The authenticated user responsible for the current lead write, if any.
#: Set by the API layer; read by signals so create-time alerts can exclude the actor.
current_lead_actor: contextvars.ContextVar = contextvars.ContextVar(
    "marketing_current_lead_actor", default=None
)
```

`ContextVar` is preferred over a thread-local: it is safe under ASGI/thread pools, is request-scoped by default, and needs no `MIDDLEWARE` change.

### Unchanged types (explicitly)

`InstitutionalLead`, `LeadActivity`, `MarketingCampaign`, `CampaignRecipientLog`, `User`, `School` — **no field, index, constraint or migration changes**. Per `.agents/AGENTS.md`, no campaign-audience columns are added to `InstitutionalLead`.

---

## [Files]

### New files

| Path | Purpose |
|---|---|
| `Website_Portal/marketing/context.py` | Holds `current_lead_actor` (`ContextVar`) so signals can discover the acting user during a create without threading a request object through `post_save`. |
| `Website_Portal/marketing/test_lead_notifications.py` | Dedicated test module for the broadcast (see [Testing]). Follows the `SalesApiTestBase` + `mail.outbox` conventions of `test_lead_audit_signals.py`. |
| `implementation_plan_sales_notifications.md` | This document. |

### Modified files

| Path | Specific change |
|---|---|
| `Website_Portal/Website_Portal/settings.py` | Add the five settings from [Types] inside the existing notification block (after `NOTIFY_ASSIGNEE_ON_LEAD_ASSIGNED`, line 545). |
| `Website_Portal/marketing/notification_service.py` | **Core of the work.** Add `LeadAlertRecipient`; add `resolve_lead_alert_recipients`; add `_render_team_alert`; add `_send_individual_emails`; add `_dispatch_async`; add `notify_new_lead_team`; extend `dispatch_all(lead, *, actor=None)` to call it; **fix the stale review URL** — `sales_url` is currently `/sales/pipeline` (line 80) but the real route is `/sales/dashboard` per `PortalFrontEnd/src/routes/paths.js:35`. |
| `Website_Portal/marketing/signals.py` | Add a new `post_save` receiver `notify_lead_created` with `dispatch_uid="marketing.notify_lead_created"`, firing only when `created and not raw`. Extend `capture_lead_previous_state` (`pre_save`) to stamp `instance._audit_actor` from `current_lead_actor` when the instance has no actor yet. `audit_lead_lifecycle` otherwise unchanged. |
| `Website_Portal/marketing/views.py` | `LeadCaptureView.perform_create`: resolve the referral code **before** the insert and pass `referred_by=` / `lead_source=` into `serializer.save(...)`, so the alert names the correct source/ambassador. Also clear `current_lead_actor` for this public endpoint (no actor). |
| `Website_Portal/marketing/api_views.py` | `SalesLeadViewSet.perform_create`: set `current_lead_actor` to `self.request.user` for the duration of the create so the acting rep is excluded from the broadcast. Add the import; leave `perform_update` / `assign` / `provision` as-is. |
| `.agents/AGENTS.md` | Document the five new settings and the "lead created → team email" flow in the existing **Sales CRM (`marketing`)** section, alongside the current `workflow.py` ↔ `salesConstants.js` note. Include the Brevo transport and the `LEAD_ALERT_EMAIL_TRANSPORT="django"` test override. |

### Files explicitly NOT touched

* `PortalFrontEnd/**` — email-only, so there is no UI change and no rebuild / `collectstatic` step.
* `marketing/models.py` — no schema change.
* `marketing/serializers.py`, `marketing/api_serializers.py` — the roster is derived from `User`, never exposed to the client.
* `ambassadors/views.py` — the signal covers ambassador-created leads automatically.
* The public contract of `POST /marketing/leads/` must keep returning `201` with the same response shape (regression-covered in [Testing]).

### Files considered and rejected

* **A `Notification` model / notifications app** — rejected: email-only was chosen, and in-app infra would need a model, migration, API and UI.
* **Calling `dispatch_all` from each view instead of a signal** — rejected: four call sites (public, ambassador, portal, admin), and any future entry point would silently miss it.
* **`transaction.on_commit` + re-fetch** — rejected as unnecessary (`ATOMIC_REQUESTS` is off) and actively awkward to test, because Django's `TestCase` never commits so `on_commit` callbacks do not fire without `captureOnCommitCallbacks`.

---

## [Functions]

### New functions

| Signature | File | Purpose |
|---|---|---|
| `resolve_lead_alert_recipients(*, actor=None) -> list[LeadAlertRecipient]` | `marketing/notification_service.py` | Builds the de-duplicated roster. Queries `User.unfiltered_objects.filter(is_active=True).filter(Q(role__in=settings.LEAD_ALERT_ROLES) \| Q(is_superuser=True))`. Honours `LEAD_ALERT_INCLUDE_SUPERUSERS`. Skips users with a null/blank `email`; strips + lower-cases addresses; drops the `actor` and anyone whose e-mail equals the actor's; de-duplicates by lower-cased address (first wins, deterministic order by `pk`); optionally appends a synthetic `LeadAlertRecipient(user_id=None, is_superuser=True, ...)` for `settings.GLOBAL_ADMIN_EMAIL` when that address is not already present. |
| `_render_team_alert(lead, recipient, *, source_label=None, actor_label=None) -> tuple[str, str, str]` | `marketing/notification_service.py` | Returns `(subject, text_body, html_body)`. Generalises the existing high-fidelity template (`notification_service.py:103-171`) into a reusable renderer. Subject: `[Genesis OS] New Lead: {school_name} ({location})`. Body carries school, level, location, contact e-mail/phone, population, source, referrer, plus two links: the Sales pipeline (`/sales/dashboard` — **corrected**) and, for `recipient.is_superuser`, the Django-admin change URL already built at line 79. |
| `_send_via_brevo(recipient, subject, text_body, html_body) -> bool` | `marketing/notification_service.py` | Builds a single-recipient Brevo transactional payload (`sender` from `parseaddr(settings.DEFAULT_FROM_EMAIL)`, `to: [{"email": recipient.email}]`, `subject`, `htmlContent`, `textContent`) exactly as the existing code does at lines 169-178, then calls `BrevoMessagingService._dispatch_payload(payload)` and returns `bool(res.get("sent"))`. Never raises — `_dispatch_payload` already swallows transport errors and logs under `[Messaging]`. |
| `_send_via_django_mail(recipient, subject, text_body, html_body) -> bool` | `marketing/notification_service.py` | Promotes the existing fallback at lines 180-189 to a helper: `EmailMultiAlternatives(subject, text_body, from_email, to=[recipient.email])` with `attach_alternative(html_body, "text/html")`, sent over a shared connection. Returns `True` on success, logs and returns `False` on failure. |
| `_send_individual_emails(recipients, subject, text_body, html_body) -> int` | `marketing/notification_service.py` | Iterates the roster and sends **one message per recipient** — never a shared `To`/`Cc`, so reps cannot see each other's addresses. Per recipient: if `settings.LEAD_ALERT_EMAIL_TRANSPORT == "brevo"`, call `_send_via_brevo`, else `_send_via_django_mail`. **Always falls back to `_send_via_django_mail` when the Brevo attempt reports `sent=False`**, so a Brevo outage or missing key degrades instead of silently dropping the alert. Reuses one Django connection across fallback sends. Returns the number of recipients attempted; logs each failure. |
| `_dispatch_async(callback) -> None` | `marketing/notification_service.py` | If `settings.LEAD_NOTIFICATIONS_ASYNC` is truthy, runs `callback` on a `threading.Thread(daemon=True)` that calls `connection.close()` in a `finally` (mirroring `campaign_engine.py:607-626`). Otherwise calls it inline. This is the single seam tests flip. |
| `notify_new_lead_team(lead, *, actor=None, source_label=None) -> int` | `marketing/notification_service.py` | Public entry point. Returns immediately if `NOTIFY_TEAM_ON_NEW_LEAD_EMAIL` is off. Resolves recipients; if empty, logs a warning and returns `0`. Renders per recipient (so superusers get the admin link) and delegates to `_send_individual_emails` inside `_dispatch_async`. **Never raises.** |
| `notify_lead_created(sender, instance, created, raw=False, **kwargs)` | `marketing/signals.py` | New `post_save` receiver, `dispatch_uid="marketing.notify_lead_created"`. Returns unless `created and not raw`. Reads `getattr(instance, "_audit_actor", None)` and calls `LeadNotificationService.dispatch_all(instance, actor=actor)` inside a `try/except` that logs — mirroring the existing best-effort style at `signals.py:105-130`. |

### Modified functions

| Name | File | Required change |
|---|---|---|
| `LeadNotificationService.dispatch_all(cls, lead)` | `marketing/notification_service.py` | Change to `dispatch_all(cls, lead, *, actor=None)`. Keep the existing `log_lead_activity` + gated global-admin email/SMS + applicant confirmation/SMS blocks **exactly as they are**, and add one new first step: `cls.notify_new_lead_team(lead, actor=actor)`. This is what revives the currently-dead pipeline. |
| `LeadNotificationService.dispatch_global_admin_email(cls, lead)` | `marketing/notification_service.py` | Optional tidy: express it via `_render_team_alert` to remove duplicated inline HTML, and fix `sales_url` to `/sales/dashboard`. Keep the public name and behaviour so nothing else breaks. |
| `capture_lead_previous_state(sender, instance, **kwargs)` | `marketing/signals.py` | Add: if the instance has no `_audit_actor` yet, stamp `instance._audit_actor = current_lead_actor.get()` (imported from `marketing.context`). Must not clobber an actor already set by the API layer. |
| `LeadCaptureView.perform_create(self, serializer)` | `marketing/views.py` | Resolve `referral_code` **first**, then `serializer.save(referred_by=ambassador_or_None, lead_source=...)`, so the create-time alert already carries the correct source. Keep the graceful `ReferralLink.DoesNotExist` handling. Remove the second `lead.save(update_fields=[...])` pass, which is what currently makes the alert stale. Reset `current_lead_actor` to `None` (the public endpoint has no actor). |
| `SalesLeadViewSet.perform_create(self, serializer)` | `marketing/api_views.py` | Set `current_lead_actor.set(self.request.user)` before `serializer.save()` so `pre_save` stamps the actor and the creating rep is excluded from their own broadcast. Restore the previous value afterwards so the actor cannot leak into later writes in the same context. |

### Removed functions

None. `dispatch_all` is repaired, not removed. `log_lead_activity`, `dispatch_global_admin_email`, `dispatch_global_admin_sms`, `dispatch_applicant_confirmation`, `dispatch_applicant_sms` and `notify_lead_assigned` all keep their current signatures and behaviour.

---

## [Classes]

### New classes

| Class | File | Notes |
|---|---|---|
| `LeadAlertRecipient(typing.NamedTuple)` | `marketing/notification_service.py` | Immutable roster entry: `email`, `label`, `user_id`, `is_superuser`. Chosen over a dataclass because it needs no behaviour and compares trivially in assertions. |

### Modified classes

| Class | File | Change |
|---|---|---|
| `LeadNotificationService` (plain class of `@classmethod`s) | `marketing/notification_service.py` | Gains `resolve_lead_alert_recipients`, `_render_team_alert`, `_send_individual_emails`, `_dispatch_async`, `notify_new_lead_team`; `dispatch_all` gains the `actor` keyword. No inheritance or instantiation change — it stays a stateless classmethod namespace, matching the file's existing style. |
| `LeadCaptureView(generics.CreateAPIView)` | `marketing/views.py` | Only `perform_create` changes (see [Functions]). `queryset`, `serializer_class`, `permission_classes = [AllowAny]` and `throttle_classes = [AnonRateThrottle]` are all untouched, so public behaviour and rate limiting are preserved. |

### Removed classes

None.

---

## [Dependencies]

* **No new Python packages.** Uses `django.core.mail.get_connection` / `EmailMultiAlternatives`, `threading`, `contextvars`, `typing.NamedTuple` and stdlib `logging` for the Django path, plus the already-installed `portal.services.messaging.BrevoMessagingService` (which wraps `requests`) for the Brevo path. Delivery continues through the existing `EMAIL_BACKEND` (`anymail.backends.sendinblue` → Brevo when `BREVO_API_KEY` is set; console in DEBUG; SMTP otherwise — `settings.py:525-534`).
* **No new npm packages.** No frontend change at all.
* **Reused infrastructure:** `User.unfiltered_objects`, `django.core.mail`, the `env_bool` settings helper, `mail.outbox` test capture, and the `dispatch_uid` + best-effort-logging conventions already established in `marketing/signals.py`.
* **Brevo is the primary transport (per follow-up instruction).** The new path reuses `portal.services.messaging.BrevoMessagingService._dispatch_payload` — the very service `dispatch_global_admin_email` already calls at `notification_service.py:175` — so there is no new HTTP client, no new key, and consistent `[Messaging]` logging. The Django mailer is kept as a per-recipient fallback.
  * In production **both** paths ultimately terminate at Brevo: either the direct `https://api.brevo.com/v3/smtp/email` call, or `anymail.backends.sendinblue` when `EMAIL_BACKEND` is the Anymail backend (`settings.py:529-530`). The direct API call is preferred because it does not depend on `EMAIL_BACKEND`/Anymail configuration and returns a structured `{"sent": bool, "error": str}`.
  * **Testing consequence:** Brevo sends bypass Django's mail layer entirely, so they are invisible to `mail.outbox` and would hit the live API if `BREVO_API_KEY` happens to be present in the developer's environment. That is exactly why `LEAD_ALERT_EMAIL_TRANSPORT` exists, and why the test class pins it to `"django"`.
* **Integration requirement:** none beyond the existing `MarketingConfig.ready()` (`marketing/apps.py:7-9`), which already imports `marketing.signals`, so the new receiver registers automatically.
* **Operational note (no code dependency):** `NOTIFY_ADMIN_ON_NEW_LEAD_SMS` defaults to `True` but is a no-op while `GLOBAL_ADMIN_PHONE` is empty (`settings.py:540`). `SEND_APPLICANT_LEAD_SMS` also defaults to `True` and **will begin sending real Vynfy SMS to applicants** the moment `dispatch_all` is wired — see the rollout gate in [Implementation Order].

---

## [Testing]

### New test module: `Website_Portal/marketing/test_lead_notifications.py`

Follow the established conventions exactly: subclass `SalesApiTestBase` and import `make_lead` from `.test_sales_api` (`test_sales_api.py:43-63`, `make_lead` at `:29-40`), and assert on `mail.outbox` as `test_lead_audit_signals.py:3,49,62` does. `Django TestCase` already swaps in the `locmem` backend (`django/test/testcases.py:387` resets `mail.outbox`), so no e-mail actually leaves.

**Every test that asserts on `mail.outbox` must run inline and must not reach the live Brevo API.** Use this decorator:

```python
from unittest import mock

from django.test import override_settings
from accounts.models import User
from .models import InstitutionalLead, LeadActivity
from .test_sales_api import LEADS_URL, PUBLIC_LEAD_URL, SalesApiTestBase

# LEAD_NOTIFICATIONS_ASYNC=False  -> send on the calling thread, so assertions
#                                    are deterministic (no daemon-thread race).
# LEAD_ALERT_EMAIL_TRANSPORT="django" -> bypass Brevo so `mail.outbox` (locmem)
#                                    captures the messages instead of a live API call.
@override_settings(LEAD_NOTIFICATIONS_ASYNC=False, LEAD_ALERT_EMAIL_TRANSPORT="django")
class LeadSubmissionNotificationTests(SalesApiTestBase):
    ...
```

A second class exercises the Brevo path itself by patching the classmethod on its source
class — patching `portal.services.messaging.BrevoMessagingService._dispatch_payload` works
even though `notification_service` imports it locally inside each helper:

```python
BREVO_PATCH = "portal.services.messaging.BrevoMessagingService._dispatch_payload"

@override_settings(LEAD_NOTIFICATIONS_ASYNC=False)   # transport left at the "brevo" default
class LeadSubmissionBrevoTransportTests(SalesApiTestBase):
    ...
```

| Test | Setup | Assertion |
|---|---|---|
| `test_public_submission_emails_every_sales_rep_and_superuser` | 2 SALES users with e-mails + 1 superuser with an e-mail; `POST PUBLIC_LEAD_URL` | `201`; `len(mail.outbox) == 3`; the set of `outbox[i].to` equals the three addresses |
| `test_public_submission_still_returns_201` (regression) | Minimal payload | `201` and `mail.outbox` non-empty — proves the existing contract is intact |
| `test_each_recipient_is_addressed_individually` | 3 recipients | Every message has exactly **one** entry in `to`; no message shares a `To`/`Cc` |
| `test_users_without_email_are_skipped` | A SALES user with `email=None` | That user is absent from every `to`; the others are present |
| `test_inactive_users_are_excluded` | SALES user with `is_active=False` | Absent from `to` |
| `test_tenant_admin_role_is_not_emailed_by_default` | A user with `role=ADMIN`, `is_superuser=False` | Absent from `to` (default `LEAD_ALERT_ROLES=("SALES",)`) |
| `test_superuser_is_emailed_even_though_save_forces_admin_role` | Superuser created via `create_superuser` | Present — guards the `accounts/models.py:346-348` role-coercion trap |
| `test_actor_is_excluded_from_own_broadcast` | Authenticate as a SALES rep, `POST LEADS_URL` | `201`; that rep is **not** in `to`; the other reps are |
| `test_platform_roster_uses_unfiltered_objects` | SALES user with `school=None` | Present in `to` — guards the tenant-aware-manager trap from `.agents/AGENTS.md:64-66` |
| `test_duplicate_email_is_sent_once` | Two users sharing one address (allowed: `unique_email_per_school` is per-school) | Exactly one message to that address |
| `test_global_admin_address_is_never_duplicated` | `GLOBAL_ADMIN_EMAIL` equal to an existing rep's address | Exactly one message to it |
| `test_ambassador_created_lead_triggers_alert` | Create a lead directly via `make_lead(referred_by=ambassador)` or the ambassador endpoint | `mail.outbox` non-empty — the signal covers non-portal entry points |
| `test_referral_source_appears_in_alert` | `POST PUBLIC_LEAD_URL` with a valid `referral_code` | `mail.outbox[0].body` contains `Referral` and the ambassador's name — proves the `views.py` ordering fix |
| `test_master_switch_disables_broadcast` | `@override_settings(NOTIFY_TEAM_ON_NEW_LEAD_EMAIL=False)` | `mail.outbox` contains no team alert |
| `test_review_url_points_at_the_real_sales_route` | Any submission | Body contains `/sales/dashboard` and **not** `/sales/pipeline` |
| `test_email_failure_does_not_break_submission` | `mock.patch` the send to raise | `201` is still returned; the lead exists; the exception is logged not raised |
| `test_lead_creation_still_logs_an_activity` | Any submission | `LeadActivity` row created (`log_lead_activity` still runs) — no regression in the existing pipeline |

**Brevo transport tests** (class `LeadSubmissionBrevoTransportTests`, transport left at the `"brevo"` default):

| Test | Setup | Assertion |
|---|---|---|
| `test_brevo_is_the_default_transport` | `mock.patch(BREVO_PATCH, return_value={"sent": True})` | Called once per recipient; `call_args` payloads carry each recipient's address; **`mail.outbox` is empty** (nothing leaked to the Django layer) |
| `test_brevo_payload_is_well_formed` | Same patch, one recipient | Payload `sender.email == parseaddr(settings.DEFAULT_FROM_EMAIL)[1]`; `subject` contains the school name; both `htmlContent` and `textContent` are non-empty; `to` has exactly one entry |
| `test_brevo_failure_falls_back_to_django_mailer` | Patch returns `{"sent": False, "error": "..."}` | `mail.outbox` contains one message per recipient — the alert is **not** lost |
| `test_brevo_is_not_called_when_transport_is_django` | `@override_settings(LEAD_ALERT_EMAIL_TRANSPORT="django")` + patch | Brevo mock never called; `mail.outbox` populated |
| `test_unknown_transport_value_defaults_to_brevo` | `@override_settings(LEAD_ALERT_EMAIL_TRANSPORT="smtp-nonsense")` + patch | Brevo mock is called — documents the documented normalisation |
| `test_brevo_transport_never_breaks_submission` | Patch raises `requests.RequestException` | `POST /marketing/leads/` still returns `201`; the lead persists |

### Existing tests to keep green

* `marketing/test_sales_api.py` — **38 tests**; the public-intake regression at `test_sales_api.py:398-400` (`PublicLeadCaptureTests`) is the most important guard for the `views.py` reordering.
* `marketing/test_lead_audit_signals.py` — 6 tests. `notify_lead_created` must not fire on updates, and `audit_lead_lifecycle` must not start double-reporting. Note its `test_notification_opt_out` asserts `len(mail.outbox) == 0` for a status-only update: confirm the new `created=True` receiver cannot leak into that path.
* `marketing/test_campaign_api.py`, `marketing/test_provisioning.py`, `marketing/test_lead_activities_api.py` — unchanged, but run them because `views.py`/`api_views.py` are touched.

### Commands

```bash
cd Website_Portal
../env/Scripts/python.exe manage.py check
../env/Scripts/python.exe manage.py test marketing.test_lead_notifications
../env/Scripts/python.exe manage.py test marketing
```

Expected: the new module passes; `manage.py test marketing` shows **no new failures**. Compare against the recorded baseline (65 tests with 2 pre-existing failures in `marketing/tests.py` referencing `InstitutionLevelChoices.SHS`, per `implementation_plan.md`), or against 71 tests if the `test_lead_audit_signals` work is already landed.

### Manual verification (staging, after merge)

1. Confirm `BREVO_API_KEY` and `DEFAULT_FROM_EMAIL` are set, `EMAIL_BACKEND` resolves to Anymail (not console), and `LEAD_ALERT_EMAIL_TRANSPORT` is left at its `"brevo"` default.
2. Submit a lead from the landing page; confirm real inboxes receive it for one SALES rep, one superuser, and confirm a plain tenant ADMIN does **not**.
3. Confirm the alert links resolve to `/sales/dashboard`.
4. Check the app log for `[LeadNotification]` lines and confirm no thread traceback.
5. Temporarily set `NOTIFY_TEAM_ON_NEW_LEAD_EMAIL=False` and confirm silence (switch works).
6. Confirm each send is recorded in the **Brevo transactional log** with the expected sender and subject — this proves the direct Brevo API path was used rather than silently degrading to the SMTP/Anymail fallback.

---

## [Implementation Order]

1. **Settings first** (`Website_Portal/Website_Portal/settings.py`). Add `NOTIFY_TEAM_ON_NEW_LEAD_EMAIL`, `LEAD_ALERT_INCLUDE_SUPERUSERS`, `LEAD_ALERT_ROLES`, `LEAD_NOTIFICATIONS_ASYNC` and `LEAD_ALERT_EMAIL_TRANSPORT` after `NOTIFY_ASSIGNEE_ON_LEAD_ASSIGNED` (line 545). Nothing can be tested until the flags exist.
2. **`marketing/context.py`** (new). Add the `current_lead_actor` `ContextVar`. No callers yet — safe standalone change.
3. **`marketing/notification_service.py`** — the whole payload, in this order:
   1. `LeadAlertRecipient` `NamedTuple`.
   2. `resolve_lead_alert_recipients(*, actor=None)` — get the roster right in isolation before wiring anything.
   3. `_render_team_alert(...)` — lift the existing template out of `dispatch_global_admin_email`, correct the URL to `/sales/dashboard`.
   4. `_send_via_brevo(...)` and `_send_via_django_mail(...)` — lift the two transports straight out of the existing `dispatch_global_admin_email` (lines 169-189) so the proven pattern is reused rather than reinvented.
   5. `_send_individual_emails(recipients, subject, text, html)` — prefer Brevo, fall back to the Django mailer per recipient.
   6. `_dispatch_async(callback)`.
   7. `notify_new_lead_team(lead, *, actor=None, source_label=None)`.
   8. Extend `dispatch_all(cls, lead, *, actor=None)` to call `notify_new_lead_team` first.
4. **`marketing/views.py`** — reorder `LeadCaptureView.perform_create` so the referral is resolved before the insert (needed for alert accuracy and to satisfy `test_referral_source_appears_in_alert`).
5. **`marketing/api_views.py`** — `SalesLeadViewSet.perform_create` sets/restores `current_lead_actor`.
6. **`marketing/signals.py`** — stamp the actor in `capture_lead_previous_state`; add the `notify_lead_created` receiver with its `dispatch_uid`. This is the step that actually makes alerts fire, so it goes late (after the service is provably correct).
7. **`marketing/test_lead_notifications.py`** — write the [Testing] matrix. Tests may be authored from step 3 onward (test-first per function is fine), but the class must be green before step 8.
8. **Run the suite**: `manage.py check` → `test marketing.test_lead_notifications` → `test marketing`. Fix any regression in `test_lead_audit_signals.py` or `PublicLeadCaptureTests` before proceeding.
9. **Rollout gate (do not skip).** Wiring `dispatch_all` activates previously-dormant flags, notably `SEND_APPLICANT_LEAD_SMS=True`, which starts real Vynfy SMS to applicants. Before enabling in production, explicitly decide with the requester whether applicant SMS/confirmation should be on. Safest controlled rollout: deploy with `SEND_APPLICANT_LEAD_SMS=False` (and optionally `NOTIFY_ADMIN_ON_NEW_LEAD_SMS=False`) for the first cycle, verify the team e-mail behaviour, then turn applicant-facing channels on deliberately. Also confirm `BREVO_API_KEY` is present in the target environment — without it the transport silently degrades to the Django mailer (Anymail→Brevo if configured, else SMTP), which will look like success while nothing appears in the Brevo transactional log.
10. **Docs** — add the five settings and the flow to the **Sales CRM (`marketing`)** section of `.agents/AGENTS.md`.
11. **No frontend step.** No `npm run build`, no `collectstatic` — this is backend-only.

### Risks and decisions to confirm during implementation

| Risk / decision | Impact | Mitigation |
|---|---|---|
| Recipient fan-out on a public, anonymous endpoint | `POST /marketing/leads/` currently sends 1 e-mail; it will now send one per rep. With 10 reps that is 10 sequential sends. | `LEAD_NOTIFICATIONS_ASYNC=True` (default) moves the send off the request thread, so the `201` is not blocked. `AnonRateThrottle` already caps abuse. If fan-out becomes large, batch with a single connection (`_send_individual_emails` already reuses one) or revisit a digest. |
| Daemon threads can be killed mid-send on process shutdown | A rep might miss an alert | Accepted trade-off, consistent with `campaign_engine`'s existing pattern. Failures log; the lead is still in the pipeline and visible in the UI. A queue (Celery) is explicitly out of scope. |
| Reviving applicant-facing SMS/e-mail | Unplanned cost + unexpected applicant messaging | Rollout gate, step 9. |
| `BREVO_API_KEY` present in a dev or CI environment | Tests would fire **real** emails through the live Brevo API | The test class pins `LEAD_ALERT_EMAIL_TRANSPORT="django"`, so Brevo is bypassed under test by construction; the Brevo-specific tests patch `_dispatch_payload`. |
| Missing or invalid `BREVO_API_KEY` in production | Brevo returns `{"sent": False}` and alerts would be lost | `_send_individual_emails` always falls back to the Django mailer — itself Anymail→Brevo when configured, else SMTP — and logs under `[Messaging]` / `[LeadNotification]`. Manual check 6 covers it. |
| Brevo rate limits / duplicate suppression on fan-out | Large rosters could be throttled | One payload per recipient (no `to` arrays), a single reused connection for fallbacks, and the send runs off the request thread. Revisit batching only if the roster grows large. |
| Signal fires for Django-admin creates too | Admins creating a lead spam the roster | Acceptable and arguably correct; `_audit_actor` is unset there so nobody is excluded. If noisy, the flag disables it. |
| `LEAD_ALERT_ROLES` env parsing | A malformed value could select the wrong roles | Upper-cased + stripped; unknown roles simply match nobody. Covered by the default-roster test. |
| New receiver double-registering | Duplicate e-mails | `dispatch_uid` on every receiver, matching `signals.py:42,61`. |
| `_audit_actor` leaking between requests via `ContextVar` | A later write attributed to, or excluded as, the wrong user | `SalesLeadViewSet.perform_create` restores the previous value in a `finally`. `ContextVar` is context-local, so cross-request leakage is not possible. |

### Acceptance criteria

* Submitting a lead from the public landing page sends exactly one e-mail per active Sales rep and per superuser with an e-mail address, and nobody else.
* Alerts are delivered through **Brevo** (`BrevoMessagingService._dispatch_payload`) by default, with the Django mailer as a fallback that never loses an alert.
* Tests never reach the live Brevo API.
* `POST /marketing/leads/` still returns `201` with an unchanged response body, and still logs the `LeadActivity` audit note.
* No recipient can see another recipient's address (one `To` per message).
* The alert names the correct lead source, including the ambassador when a referral code is present.
* `NOTIFY_TEAM_ON_NEW_LEAD_EMAIL=False` silences the broadcast without affecting anything else.
* An e-mail transport failure never breaks lead capture.
* `manage.py test marketing` shows no new failures versus the recorded baseline.
* No migrations are generated (`manage.py makemigrations --check --dry-run` stays clean).

---

## [Implementation Log]

**Status: implemented, NOT verified** — the shell was unresponsive for the whole session, so
`manage.py check` / `test` could not be executed. Everything below was verified by reading
the source, not by running it.

### Delivered

| Item | Change | Files |
|---|---|---|
| Recipient type | `LeadAlertRecipient` `NamedTuple` (`email`, `label`, `user_id`, `is_superuser`). | `marketing/notification_service.py` |
| Roster | `resolve_lead_alert_recipients(actor=None)` — `User.unfiltered_objects`, `Q(role__in=LEAD_ALERT_ROLES) \| Q(is_superuser=True)`, `is_active=True`, skips missing/duplicate e-mails and the actor. | `marketing/notification_service.py` |
| Rendering | `_render_team_alert(lead, recipient, actor_label)` → `(subject, text, html)`; superusers additionally get a Django-admin provisioning link. | `marketing/notification_service.py` |
| Transports | `_send_via_brevo`, `_send_via_django_mail`, `_dispatch_async`, `_send_individual_emails`. | `marketing/notification_service.py` |
| Orchestration | `notify_new_lead_team(lead, actor=None, source_label=None)`; `dispatch_all(cls, lead, actor=None)` now calls it first. | `marketing/notification_service.py` |
| Trigger | New `post_save` receiver `notify_lead_created` (`dispatch_uid="marketing.notify_lead_created"`, `created and not raw`). | `marketing/signals.py` |
| Actor plumbing | New `marketing/context.py` (`current_lead_actor` `ContextVar`); stamped in `capture_lead_previous_state` (`pre_save`); set/reset in `SalesLeadViewSet.perform_create`. | `marketing/context.py` (new), `marketing/signals.py`, `marketing/api_views.py` |
| Referral ordering | `LeadCaptureView.perform_create` resolves the referral **before** the INSERT. | `marketing/views.py` |
| Settings | 6 new settings (see below). | `Website_Portal/settings.py` |
| Tests | 28 tests across 3 classes. | `marketing/test_lead_notifications.py` (new) |
| Docs | New "Lead notifications" section. | `.agents/AGENTS.md` |

`manage.py makemigrations` should report **no changes** — no model was touched.

### Deviations from the plan (all deliberate)

1. **`_send_individual_emails(items)` takes `(recipient, subject, text, html)` tuples** instead
   of `(recipients, subject, text, html)`. Required because the body is rendered *per
   recipient* (superusers get the admin deep link); a single shared body could not carry that.
   It also lets one Django connection be reused for the whole batch.
2. **No synthetic `GLOBAL_ADMIN_EMAIL` roster entry.** The plan proposed appending it, but
   `dispatch_all` already sends the richer global-admin e-mail via `dispatch_global_admin_email`,
   so adding it would deliver two messages to the same address. The team roster is therefore
   exactly "Sales reps + superusers", as requested.
3. **`dispatch_global_admin_email` was not refactored** onto `_render_team_alert` (the plan
   marked this optional). Only its stale `/sales/pipeline` URL was corrected. Rationale:
   minimise blast radius in a file that could not be executed.
4. **Safety change — new `LEAD_ALERT_SMS_ENABLED` (default `False`), and
   `SEND_APPLICANT_LEAD_CONFIRMATION` / `SEND_APPLICANT_LEAD_SMS` defaults flipped to
   `False`.** This was not in the plan and is the single most important deviation:
   `settings.py:47` calls `load_dotenv(BASE_DIR / ".env")`, and
   `accounts/otp_dispatchers.py::VynfySMSDispatcher.send_bulk` issues a **real HTTP POST**
   whenever `VYNFY_API_KEY` is present (it only no-ops under `MOCK_SMS`). Wiring `dispatch_all`
   with the old `True` defaults would therefore have sent **real, billable SMS during every
   test run** on any machine whose `.env` holds a Vynfy key. SMS is now opt-in per environment.
5. **`LEAD_ALERT_EMAIL_TRANSPORT="django"` made authoritative for the legacy paths too** — the
   two pre-existing inline `BrevoMessagingService._dispatch_payload` calls in
   `dispatch_global_admin_email` and `dispatch_applicant_confirmation` now also honour it.
   Without this, the documented test override would not actually prevent external Brevo calls.
6. **`Pre_save` actor stamping also fixes an audit gap**: the referral patch previously caused a
   second `save()` (and thus a spurious lifecycle-audit entry on an unreferenced lead). The
   reordering removes it.

### Residual risk / follow-ups

* **Verification debt (highest priority).** Run:
  ```bash
  cd Website_Portal
  ../env/Scripts/python.exe manage.py check
  ../env/Scripts/python.exe manage.py makemigrations --check --dry-run
  ../env/Scripts/python.exe manage.py test marketing.test_lead_notifications
  ../env/Scripts/python.exe manage.py test marketing
  ```
* **Existing test modules now trigger the create-time dispatch.** They do not assert on
  `mail.outbox`, so they should stay green, but they will now write global-admin e-mails into
  the captured outbox and run the audit path. Watch `test_lead_audit_signals.py` closely.
* **Two tests are intentionally environment-sensitive and may need adjustment on first run:**
  `test_global_admin_and_applicant_notifications_are_dispatched` assumes
  `GLOBAL_ADMIN_EMAIL` defaults to `DEFAULT_FROM_EMAIL` (4 messages total), and
  `test_duplicate_email_is_sent_once` assumes the `(school, email)` unique constraint ignores
  `school IS NULL`. Both are safe on SQLite/Postgres; confirm on the project's actual test DB.
* **Ops must opt in** to `LEAD_ALERT_SMS_ENABLED` and `SEND_APPLICANT_LEAD_*`; otherwise lead
  capture sends e-mail only.
