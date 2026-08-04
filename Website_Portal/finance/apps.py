"""
Finance AppConfig
==================
Registers the finance app with Django's application registry.

Why 'finance' and not 'finance_core'?
  The Django app label is intentionally kept short ('finance') so that
  all future permission codenames follow the clean convention:
    finance.access, finance.view_dashboard, finance.record_payments, etc.

  Sub-bounded-contexts (billing, payments, reporting) are implemented as
  Python sub-packages within this app rather than as separate Django apps.
  This keeps migrations centralized and avoids cross-app FK complexity
  at the early phases of the platform's lifecycle.

  If Genesis OS ever scales to require independent deployability of finance
  contexts, the sub-packages can be promoted to separate Django apps at
  that point — the FK references and permission codenames are already
  namespaced for clean separation.
"""

from django.apps import AppConfig


class FinanceConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "finance"
    verbose_name = "Genesis Finance Platform"

    def ready(self):
        """
        Called once Django app registry is fully loaded.

        Phase 1: Register signals for automatic profile creation.
        Future phases will register:
          - finance.tasks (background billing, reconciliation)
        """
        import finance.signals  # noqa: F401
