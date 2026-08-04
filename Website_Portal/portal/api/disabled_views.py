from .common import *


class DisabledView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, *args, **kwargs):
        return Response({"detail": "This endpoint has been disabled (hardcoded roles removed)."}, status=403)

    def post(self, request, *args, **kwargs):
        return Response({"detail": "This endpoint has been disabled (hardcoded roles removed)."}, status=403)
