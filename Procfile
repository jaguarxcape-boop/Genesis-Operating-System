release: cd Website_Portal && python manage.py migrate && python manage.py migrate accounts --database audit_logs
web: cd Website_Portal && gunicorn --workers 1 --threads 4 --timeout 120 --graceful-timeout 30 --max-requests 500 --max-requests-jitter 50 Website_Portal.wsgi:application
