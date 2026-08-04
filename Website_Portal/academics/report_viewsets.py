from .view_common import *

class AcademicReportViewSet(viewsets.ViewSet):
    permission_classes = [HasSchoolManagementPermission]

    @action(detail=False, methods=['get'], url_path='student/(?P<student_id>[^/.]+)/term/(?P<term_id>[^/.]+)')
    def student_terminal_report(self, request, student_id=None, term_id=None):
        data = ResultAggregator.get_report_card_data(student_id, term_id)
        if not data:
            return Response({'detail': 'Report data could not be generated.'}, status=400)
        return Response(data)

class FormPerformanceViewSet(viewsets.ViewSet):
    permission_classes = [HasSchoolManagementPermission]

    @action(detail=False, methods=['get'], url_path='form/(?P<form_id>[^/.]+)/term/(?P<term_id>[^/.]+)/ranking')
    def class_ranking(self, request, form_id=None, term_id=None):
        term = AcademicTerm.objects.get(pk=term_id)
        form = SchoolForm.objects.get(pk=form_id)
        ranking = RankingManager.get_overall_form_ranking(term, form)
        return Response(ranking)


