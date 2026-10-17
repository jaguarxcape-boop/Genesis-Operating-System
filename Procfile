release: cd Website_Portal && python manage.py migrate && python manage.py migrate accounts --database audit_logs
web: cd Website_Portal && MALLOC_ARENA_MAX=2 PYTHONUNBUFFERED=1 gunicorn --workers 1 --threads 2 --timeout 180 --graceful-timeout 30 --max-requests 100 --max-requests-jitter 20 Website_Portal.wsgi:application --bind 0.0.0.0:${PORT:-3000}
