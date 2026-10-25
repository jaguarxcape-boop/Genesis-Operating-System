from types import SimpleNamespace
from unittest.mock import patch

from django.http import HttpResponse
from django.test import RequestFactory, SimpleTestCase

from portal.middleware import RequestLoggingMiddleware


class RequestLoggingMiddlewareTests(SimpleTestCase):
    def setUp(self):
        self.request = RequestFactory().get("/api/students/42/?token=private")
        self.request.resolver_match = SimpleNamespace(route="api/students/<int:student_id>/")

    def test_logs_successful_request_without_query_string(self):
        middleware = RequestLoggingMiddleware(lambda request: HttpResponse(status=200))

        with patch("portal.middleware.request_logger.info") as log_info:
            response = middleware(self.request)

        self.assertEqual(response.status_code, 200)
        message, method, route, status, duration = log_info.call_args.args
        self.assertEqual(message, "request method=%s route=%s status=%s duration_ms=%s")
        self.assertEqual((method, route, status), ("GET", "api/students/<int:student_id>/", 200))
        self.assertIsInstance(duration, int)
        self.assertNotIn("private", str(log_info.call_args))

    def test_logs_server_errors_at_error_level(self):
        middleware = RequestLoggingMiddleware(lambda request: HttpResponse(status=503))

        with patch("portal.middleware.request_logger.error") as log_error:
            middleware(self.request)

        log_error.assert_called_once()

    def test_logs_client_errors_at_warning_level(self):
        middleware = RequestLoggingMiddleware(lambda request: HttpResponse(status=404))

        with patch("portal.middleware.request_logger.warning") as log_warning:
            middleware(self.request)

        log_warning.assert_called_once()
