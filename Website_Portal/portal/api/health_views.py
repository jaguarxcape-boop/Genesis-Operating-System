from .common import *

class HealthCheckView(views.APIView):
    """
    Heartbeat endpoint for load balancers and uptime monitoring.
    Returns 200 OK if the application process is healthy.
    """

    permission_classes = [AllowAny]  # Essential for infrastructure pings

    def get(self, request):
        return Response(
            {
                "status": "healthy",
                "timestamp": timezone.now(),
                "tenant_context": get_current_school_id() or "system",
                "version": "1.0.0-prod",
            },
            status=status.HTTP_200_OK,
        )



