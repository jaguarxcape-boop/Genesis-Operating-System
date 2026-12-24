from django.apps import AppConfig


class PortalConfig(AppConfig):
    name = 'portal'

    def ready(self):
        import portal.signals
        import portal.admin_site
        import sys
        if sys.version_info >= (3, 14):
            try:
                from django.template import context as django_context
                def _patched_context_copy(self):
                    dup = self.__class__.__new__(self.__class__)
                    dup.__dict__.update(self.__dict__)
                    dup.dicts = self.dicts[:]
                    return dup
                django_context.BaseContext.__copy__ = _patched_context_copy
            except Exception:
                pass
