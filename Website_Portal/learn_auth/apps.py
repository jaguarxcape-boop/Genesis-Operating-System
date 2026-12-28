from django.apps import AppConfig


class LearnAuthConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "learn_auth"

    def ready(self):
        from corsheaders.signals import check_request_enabled
        from django.conf import settings
        from urllib.parse import urlparse

        def block_non_learn_origin(sender, request, **kwargs):
            if not request.path.startswith("/api/learn/"):
                return False
            origin = request.headers.get("Origin")
            if not origin:
                return False
            parsed = urlparse(origin)
            if parsed.scheme not in ("http", "https") or not parsed.hostname:
                return False
            learn_hosts = {
                str(host).strip().lower()
                for host in (getattr(settings, "LEARN_HOSTS", []) or [])
                if str(host).strip()
            }
            if settings.DEBUG:
                if parsed.scheme != "http" or parsed.port not in (None, 8000, 5173):
                    return False
                learn_hosts.update({"localhost", "127.0.0.1"})
                return parsed.hostname.lower() in learn_hosts
            if parsed.scheme != "https" or parsed.port is not None:
                return False
            return parsed.hostname.lower() in learn_hosts

        check_request_enabled.connect(block_non_learn_origin, dispatch_uid="block_non_learn_learn_auth_origin")
