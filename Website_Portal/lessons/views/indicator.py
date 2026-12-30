from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions

from ..models import CurriculumIndicator


class CurriculumIndicatorDetailView(APIView):
    """
    Direct lookup endpoint for NaCCA Curriculum Indicators.
    GET /api/lessons/indicators/<str:code>/
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request, code, *args, **kwargs):
        subject_name = str(request.query_params.get('subject') or '').strip()
        level_name = str(request.query_params.get('level') or '').strip()

        qs = CurriculumIndicator.objects.select_related(
            'content_standard__sub_strand__strand__subject',
            'content_standard__sub_strand__strand__level'
        ).filter(code__iexact=code.strip())

        if subject_name:
            qs = qs.filter(content_standard__sub_strand__strand__subject__name__iexact=subject_name)
        if level_name:
            qs = qs.filter(content_standard__sub_strand__strand__level__name__iexact=level_name)

        indicator = qs.first()
        if not indicator:
            return Response(
                {"error": f"Indicator '{code}' not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        cs = indicator.content_standard
        sub_strand = cs.sub_strand
        strand = sub_strand.strand

        return Response({
            "subject": strand.subject.name,
            "level": strand.level.name,
            "strand": {
                "code": strand.code,
                "name": strand.name
            },
            "sub_strand": {
                "code": sub_strand.code,
                "name": sub_strand.name
            },
            "content_standard": {
                "code": cs.code,
                "description": cs.description
            },
            "indicator": {
                "id": indicator.id,
                "code": indicator.code,
                "description": indicator.description,
                "core_competencies": indicator.core_competencies,
                "subject_specific_practices": indicator.subject_specific_practices,
                "exemplars": indicator.exemplars
            }
        }, status=status.HTTP_200_OK)
