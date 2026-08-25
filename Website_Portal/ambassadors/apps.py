from django.apps import AppConfig


class AmbassadorsConfig(AppConfig):
    name = 'ambassadors'

    def ready(self):
        import ambassadors.signals
