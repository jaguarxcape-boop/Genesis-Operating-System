from django.apps import AppConfig


class MarketingConfig(AppConfig):
    name = 'marketing'

    def ready(self):
        """Register the Sales CRM lifecycle/audit receivers."""
        from . import signals  # noqa: F401
