from rest_framework import permissions, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from portal.api.throttles import VisionExtractionThrottle
from ..document_source import SourceExtractionError, extract_uploaded_source_files


class LessonSourceMaterialExtractionView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [VisionExtractionThrottle]

    def post(self, request, *args, **kwargs):
        try:
            result = extract_uploaded_source_files(request.FILES.getlist('files'))
        except SourceExtractionError as exc:
            return Response({'error': str(exc)}, status=exc.status_code)
        return Response(result, status=status.HTTP_200_OK)


class PublicSourceExtractionThrottle(AnonRateThrottle):
    scope = 'public_source_extraction'


class PublicLessonSourceMaterialExtractionView(LessonSourceMaterialExtractionView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [PublicSourceExtractionThrottle]
