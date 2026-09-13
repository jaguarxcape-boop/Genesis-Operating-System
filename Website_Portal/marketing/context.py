"""Request-scoped context for the marketing (Sales CRM) app.

A ``post_save`` receiver cannot see the HTTP request, so the API layer publishes
the acting user here and the signal layer reads it back. This lets the
create-time notification exclude the person who created the lead, and lets the
lifecycle audit attribute a brand-new lead to its creator.

``ContextVar`` is used rather than a thread-local because it is context-local by
default (safe under ASGI and thread pools) and requires no middleware.
"""

import contextvars

#: The authenticated user responsible for the current ``InstitutionalLead``
#: write, if any. Set by the API layer; read by ``marketing.signals``.
current_lead_actor: contextvars.ContextVar = contextvars.ContextVar(
    "marketing_current_lead_actor", default=None
)

__all__ = ["current_lead_actor"]
