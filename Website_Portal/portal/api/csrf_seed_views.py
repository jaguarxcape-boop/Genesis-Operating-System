from django.middleware.csrf import get_token
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

from .permissions import IsAdminOrViceOfficialPermission


class CSRFSedeerView(APIView):
    """\
    GET /api/csrf/seed/

    Purpose: ensure Django sets the `csrftoken` cookie for SPA clients.
    """

    permission_classes = [IsAdminOrViceOfficialPermission]

    def get(self, request):
        # get_token() guarantees the CSRF cookie will be set on the response.
        get_token(request)
        return Response({"ok": True})
