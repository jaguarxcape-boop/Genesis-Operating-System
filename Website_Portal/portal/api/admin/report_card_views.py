"""
portal/api/admin/report_card_views.py
Admin API views for report card template management.
"""

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.utils import timezone

from portal.tenant_context import get_current_school_id
from portal.api.permissions import HasRequiredPermission


class AdminReportCardTemplatesView(APIView):
    """Admin API: list available report card templates (tenant-scoped).

    Current implementation is placeholder/template-only until a persistent
    template registry is introduced.
    """

    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {'GET': 'academics.manage_grading'}

    def get(self, request):
        school_id = get_current_school_id()

        # Placeholder set; should be replaced by DB-backed template registry.
        # Shape is aligned with PortalFrontEnd/src/pages/Admin/ReportCardTemplateGallery.jsx.
        templates = [
            {
                "id": "standard-classic",
                "name": "Standard Classic",
                "description": "Traditional Ghana Basic School report card.",
                "badge": "Most Used",
                "category": "Classic",
                "curriculum": "National",
                "orientation": "Portrait",
                "paperSize": "A4",
                "pages": 2,
                "suitableFor": ["Basic School", "Public School"],
                "features": [
                    "Student Picture",
                    "QR Code",
                    "Remarks",
                    "Signatures",
                    "Attendance",
                ],
                "colors": ["#1d4ed8", "#0f766e", "#dbeafe"],
                "rating": 4.9,
                "popularity": "Most Used",
                "tags": ["National", "Public School", "Classic"],
                "section": "official",
                "accent": "blue",
            },
            {
                "id": "student-modern",
                "name": "Student Portal Modern",
                "description": "The exact layout dynamically rendered on the student portal.",
                "badge": "New",
                "category": "Modern",
                "curriculum": "National",
                "orientation": "Portrait",
                "paperSize": "A4",
                "pages": 1,
                "suitableFor": ["Basic School", "Public School", "Private School"],
                "features": [
                    "Class Score",
                    "Exams Score",
                    "Total Score",
                    "Grading Scale",
                    "Finance Summary",
                ],
                "colors": ["#0d9488", "#1e293b", "#f8fafc"],
                "rating": 5.0,
                "popularity": "Trending",
                "tags": ["Modern", "Student Portal", "Premium"],
                "section": "official",
                "accent": "teal",
            },
        ]

        return Response(
            {
                "school_id": school_id,
                "generated_at": timezone.now().isoformat(),
                "templates": templates,
            }
        )


class AdminReportCardTemplatePreviewView(APIView):
    """Admin API: return a preview payload for a selected template.

    Payload is currently a layout-capabilities schema + optional compiled
    data placeholders.

    Query params:
      - template_id (required)
      - student_id (optional)
      - term_id (optional)
    """

    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {'GET': 'academics.manage_grading'}

    def get(self, request):
        school_id = get_current_school_id()
        template_id = request.query_params.get("template_id")
        student_id = request.query_params.get("student_id")
        term_id = request.query_params.get("term_id")

        if not template_id:
            return Response({"detail": "template_id is required"}, status=400)

        # For now: minimal capabilities based on known template ids.
        capability_map = {
            "standard-classic": [
                "student_picture",
                "qr_code",
                "remarks",
                "signatures",
                "attendance",
            ],
            "student-modern": [
                "student_picture",
                "remarks",
                "attendance",
                "finance",
                "grade_scale",
                "position",
            ],
            "ges-modern": [
                "student_picture",
                "remarks",
                "position",
                "grade_scale",
                "promotion_status",
            ],
            "basic-compact": ["remarks", "attendance", "grade_scale", "watermark"],
            "basic-detailed": [
                "student_picture",
                "remarks",
                "signatures",
                "attendance",
                "position",
                "promotion_status",
            ],
            "international-school": [
                "student_picture",
                "qr_code",
                "remarks",
                "school_logo",
                "watermark",
            ],
            "cambridge-curriculum": [
                "remarks",
                "signatures",
                "attendance",
                "position",
                "grade_scale",
            ],
            "montessori": ["student_picture", "remarks", "attendance", "school_logo"],
            "continuous-assessment": [
                "attendance",
                "position",
                "grade_scale",
                "promotion_status",
                "watermark",
            ],
            "blank-template": ["school_logo", "watermark", "remarks"],
        }

        capabilities = capability_map.get(template_id, [])

        preview = {
            "template_id": template_id,
            "school_id": school_id,
            "term_id": int(term_id) if str(term_id).isdigit() else None,
            "student_id": int(student_id) if str(student_id).isdigit() else None,
            "capabilities": capabilities,
            "schema": {
                "placeholders": {
                    "student_name": "{student.name}",
                    "admission_number": "{student.admission_number}",
                    "term_label": "{term.label}",
                    "year": "{term.year}",
                    "overall_rank": "{ranking.overall_rank}",
                    "total_average": "{ranking.total_average}",
                }
            },
            "generated_at": timezone.now().isoformat(),
        }

        # OPTIONAL: if student_id + term_id are provided, include compiled report-card data.
        if student_id and term_id:
            try:
                from academics.engine import ResultAggregator

                compiled = ResultAggregator.get_report_card_data(
                    student_id=int(student_id), term_id=int(term_id)
                )
                preview["compiled_sample"] = compiled
            except Exception:
                preview["compiled_sample"] = None

        return Response(preview)


class AdminSetReportCardTemplateView(APIView):
    """Admin API: Persists the chosen template id to the school record.
    Body: { "template_id": "student-modern" }
    """
    permission_classes = [IsAuthenticated, HasRequiredPermission]
    required_permissions = {'PATCH': 'academics.manage_grading'}

    VALID_TEMPLATES = {'standard-classic', 'student-modern'}

    def patch(self, request):
        template_id = request.data.get('template_id')
        if template_id not in self.VALID_TEMPLATES:
            return Response({'detail': f'Unknown template_id: {template_id}'}, status=400)
            
        school_id = get_current_school_id()
        from accounts.models import School
        School.objects.filter(pk=school_id).update(report_card_template=template_id)
        
        return Response({'success': True, 'template_id': template_id})

