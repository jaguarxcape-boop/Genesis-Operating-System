import sys
import tempfile
from pathlib import Path

_original_argv = sys.argv
sys.argv = [*_original_argv, "test"]
from .settings import *
sys.argv = _original_argv

TESTING = False
DEBUG = True
ENVIRONMENT = "development"

_local_database = str(Path(tempfile.gettempdir()) / "genesis-local-dev.sqlite3")
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": _local_database,
    },
    "audit_logs": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": _local_database,
    },
}
DATABASE_ROUTERS = []

ALLOWED_HOSTS = list(dict.fromkeys([
    *ALLOWED_HOSTS,
    "localhost",
    "127.0.0.1",
    ".localhost",
    "testserver",
]))
CSRF_TRUSTED_ORIGINS = list(dict.fromkeys([
    *CSRF_TRUSTED_ORIGINS,
    "http://localhost:8000",
    "http://127.0.0.1:8000",
    "http://*.localhost:8000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://*.localhost:5173",
    "http://localhost:8001",
    "http://127.0.0.1:8001",
    "http://*.localhost:8001",
]))
CORS_ALLOWED_ORIGINS = list(dict.fromkeys([
    *CORS_ALLOWED_ORIGINS,
    "http://localhost:8000",
    "http://127.0.0.1:8000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8001",
    "http://127.0.0.1:8001",
]))
CORS_ALLOWED_ORIGIN_REGEXES = [
    *CORS_ALLOWED_ORIGIN_REGEXES,
    r"^http://.*\.localhost:(?:8000|8001)$",
]

SECURE_SSL_REDIRECT = False
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
SECURE_HSTS_SECONDS = 0
