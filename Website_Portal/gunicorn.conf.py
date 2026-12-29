"""Gunicorn defaults for deployments that invoke gunicorn directly."""

import os


bind = f"0.0.0.0:{os.environ.get('PORT', '8000')}"
workers = 1
worker_class = 'gthread'
threads = 8
timeout = 180
graceful_timeout = 30
max_requests = 1000
max_requests_jitter = 100
