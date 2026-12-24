from django.db.models import Prefetch, Q
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions

from ..models import (
    CurriculumSubject,
    CurriculumLevel,
    CurriculumProgramme,
    CurriculumSubjectOffering,
    CurriculumStrand,
    CurriculumSubStrand,
    CurriculumContentStandard,
    CurriculumIndicator,
)

EXCLUDED_PLANNER_LEVEL_NAMES = {'creche', 'nursery'}


def _excluded_from_planner(level_name):
    normalized = str(level_name or '').strip().casefold()
    return normalized == 'creche' or normalized.startswith('nursery')


def _department_for_level(level_name):
    normalized = str(level_name or '').strip().casefold()
    if normalized.startswith('shs'):
        return 'SHS'
    if normalized.startswith('jhs'):
        return 'JHS'
    if normalized.startswith('basic '):
        try:
            grade = int(normalized.split()[1])
        except (IndexError, ValueError):
            return ''
        if grade <= 3:
            return 'LOWER_PRIMARY'
        if grade <= 6:
            return 'UPPER_PRIMARY'
        return 'JHS'
    if normalized == 'creche' or normalized.startswith(('nursery', 'kindergarten')):
        return 'EARLY_GRADE'
    return ''


class CurriculumCatalogView(APIView):
    """
    GET /api/lessons/catalog/
    Lists every seeded (subject, level) pair with indicator counts, so the
    frontend can offer subject/level dropdowns instead of hardcoding one pair.

    Derived from CurriculumStrand (one row per subject+level that actually has
    strands), with the canonical subject/level names and the strand/sub-strand/
    indicator counts per pair. Sorted by level, then subject for stable menus.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request, *args, **kwargs):
        from django.db.models import Count

        # Group cleanly by subject and level without OuterRef('id') subqueries
        # that force CurriculumStrand.id into the SQL GROUP BY.
        rows = (
            CurriculumStrand.objects
            .values('subject__name', 'level__name',
                    'subject__country', 'subject__framework',
                    'offering_id',
                    'offering__subject_type', 'offering__programme__name',
                    'offering__framework', 'offering__source_title',
                    'offering__source_publisher', 'offering__source_year')
            .annotate(
                strands_count=Count('id', distinct=True),
                sub_strands_count=Count('sub_strands', distinct=True),
                indicators_count=Count('sub_strands__content_standards__indicators', distinct=True),
            )
            .order_by('level__name', 'subject__name')
        )

        offering_ids = {row['offering_id'] for row in rows if row['offering_id']}
        offerings_by_id = {
            offering.id: offering
            for offering in (
                CurriculumSubjectOffering.objects
                .filter(id__in=offering_ids)
                .select_related('programme')
                .prefetch_related('programmes')
            )
        }

        pairs = []
        for row in rows:
            if _excluded_from_planner(row['level__name']):
                continue
            offering = offerings_by_id.get(row['offering_id'])
            prog_names = offering.programme_names() if offering else []
            pairs.append({
                'subject': row['subject__name'],
                'level': row['level__name'],
                'country': row['subject__country'],
                'framework': row['offering__framework'] or row['subject__framework'],
                'department': _department_for_level(row['level__name']),
                'subject_type': row['offering__subject_type'],
                'programme': prog_names[0] if len(prog_names) == 1 else None,
                'programmes': prog_names,
                'source': {
                    'title': row['offering__source_title'],
                    'publisher': row['offering__source_publisher'],
                    'year': row['offering__source_year'],
                } if row['offering__source_title'] else None,
                'meta': {
                    'strands_count': row['strands_count'],
                    'sub_strands_count': row['sub_strands_count'],
                    'indicators_count': row['indicators_count'],
                },
            })

        subjects = sorted({pair['subject'] for pair in pairs})
        levels = sorted({pair['level'] for pair in pairs})
        programmes = [
            {'code': programme.code, 'name': programme.name}
            for programme in CurriculumProgramme.objects.all()
        ]

        return Response({
            'pairs': pairs,
            'subjects': subjects,
            'levels': levels,
            'programmes': programmes,
        }, status=status.HTTP_200_OK)


class CurriculumTreeView(APIView):
    """
    GET /api/lessons/tree/?subject=Science&level=Basic 5
    Returns the complete, authoritative cascading tree of the Ghana NaCCA
    curriculum for any (subject, level) pair:
    Strand -> Sub-strand -> Content Standard -> Indicators.
    Optimized with prefetch_related for instantaneous frontend selector rendering.

    Defaults to Science / Basic 5 so older clients that call the endpoint with
    no params keep working. Unknown pairs return an empty tree (with meta
    counts of 0) rather than a 404, so the selector can render "no content
    seeded yet" instead of an error state.
    """
    permission_classes = [permissions.AllowAny]

    DEFAULT_SUBJECT = 'Science'
    DEFAULT_LEVEL = 'Basic 5'

    def get(self, request, *args, **kwargs):
        subject_name = (request.query_params.get('subject') or self.DEFAULT_SUBJECT).strip()
        level_name = (request.query_params.get('level') or self.DEFAULT_LEVEL).strip()
        programme_name = (request.query_params.get('programme') or '').strip()
        subject_type = (request.query_params.get('subject_type') or '').strip().lower()

        # Resolve the canonical names so the response echoes what is actually
        # in the DB (e.g. "Mathematics" even if the caller sent "mathematics").
        subject = CurriculumSubject.objects.filter(name__iexact=subject_name).first()
        level = CurriculumLevel.objects.filter(name__iexact=level_name).first()
        subject_label = subject.name if subject else (subject_name or self.DEFAULT_SUBJECT)
        level_label = level.name if level else (level_name or self.DEFAULT_LEVEL)
        country = subject.country if subject else 'Ghana'
        framework = subject.framework if subject else 'NaCCA 2019'
        if subject_type and subject_type not in {
            CurriculumSubjectOffering.CORE,
            CurriculumSubjectOffering.ELECTIVE,
        }:
            return Response(
                {'error': 'subject_type must be "core" or "elective".'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        programme = None
        if programme_name:
            programme = CurriculumProgramme.objects.filter(
                Q(name__iexact=programme_name) | Q(code__iexact=programme_name)
            ).first()
            if programme is None:
                return Response(
                    {'error': f'Unknown SHS programme: {programme_name}.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        offering_scope = (
            CurriculumSubjectOffering.objects.filter(subject=subject, level=level)
            if subject and level else CurriculumSubjectOffering.objects.none()
        )
        has_offerings = offering_scope.exists()
        if programme:
            offering_scope = offering_scope.filter(
                Q(subject_type=CurriculumSubjectOffering.CORE)
                | Q(programme=programme)
                | Q(programmes=programme)
            ).distinct()
        if subject_type:
            offering_scope = offering_scope.filter(subject_type=subject_type)
        offerings = list(offering_scope.select_related('programme').prefetch_related('programmes'))
        if len(offerings) == 1:
            framework = offerings[0].framework or framework

        if _excluded_from_planner(level_label):
            return Response({
                'subject': subject_label,
                'level': level_label,
                'country': country,
                'curriculum_framework': framework,
                'department': _department_for_level(level_label),
                'programme': programme.name if programme else programme_name or None,
                'offerings': [],
                'curriculum_context': {},
                'meta': {
                    'strands_count': 0,
                    'sub_strands_count': 0,
                    'content_standards_count': 0,
                    'indicators_count': 0,
                },
                'strands': [],
            }, status=status.HTTP_200_OK)

        # 1. Query strands for the requested subject / level with deeply prefetched hierarchy
        strand_query = CurriculumStrand.objects.filter(
            subject__name__iexact=subject_label,
            level__name__iexact=level_label,
        )
        if has_offerings:
            strand_query = strand_query.filter(offering__in=offerings)
        else:
            strand_query = strand_query.filter(offering__isnull=True)
        strands = strand_query.prefetch_related(
            Prefetch(
                'sub_strands',
                queryset=CurriculumSubStrand.objects.order_by('code').prefetch_related(
                    Prefetch(
                        'content_standards',
                        queryset=CurriculumContentStandard.objects.order_by('code').prefetch_related(
                            Prefetch(
                                'indicators',
                                queryset=CurriculumIndicator.objects.order_by('code')
                            )
                        )
                    )
                )
            )
        ).order_by('code')

        tree = []
        total_sub_strands = 0
        total_content_standards = 0
        total_indicators = 0

        for strand in strands:
            strand_node = {
                "id": strand.id,
                "code": strand.code,
                "name": strand.name,
                "sub_strands": []
            }
            for sub in strand.sub_strands.all():
                total_sub_strands += 1
                sub_node = {
                    "id": sub.id,
                    "code": sub.code,
                    "name": sub.name,
                    "learning_outcomes": sub.learning_outcomes,
                    "instructional_context": sub.instructional_context,
                    "teaching_resources": sub.teaching_resources,
                    "content_standards": []
                }
                for cs in sub.content_standards.all():
                    total_content_standards += 1
                    cs_node = {
                        "id": cs.id,
                        "code": cs.code,
                        "description": cs.description,
                        "indicators": []
                    }
                    for ind in cs.indicators.all():
                        total_indicators += 1
                        cs_node["indicators"].append({
                            "id": ind.id,
                            "code": ind.code,
                            "description": ind.description,
                            "core_competencies": ind.core_competencies,
                            "subject_specific_practices": ind.subject_specific_practices,
                            "exemplars": ind.exemplars,
                            "nb_alerts": ind.nb_alerts,
                            "projects": ind.projects,
                            "assessment": ind.assessment,
                            "needs_diagram": ind.needs_diagram,
                            "diagram_types": ind.diagram_types or [],
                            "allow_diagram_labels": ind.allow_diagram_labels,
                            "diagram_note": ind.diagram_note or "",
                        })
                    sub_node["content_standards"].append(cs_node)
                strand_node["sub_strands"].append(sub_node)
            tree.append(strand_node)

        selected_offerings = []
        for offering in offerings:
            prog_names = offering.programme_names()
            selected_offerings.append({
                'subject_type': offering.subject_type,
                'programme': prog_names[0] if len(prog_names) == 1 else None,
                'programmes': prog_names,
                'source': {
                    'title': offering.source_title,
                    'publisher': offering.source_publisher,
                    'year': offering.source_year,
                    'reference': offering.source_reference,
                },
                'curriculum_context': offering.curriculum_context,
            })
        return Response({
            "subject": subject_label,
            "level": level_label,
            "country": country,
            "curriculum_framework": framework,
            "department": _department_for_level(level_label),
            "programme": programme.name if programme else programme_name or None,
            "offerings": selected_offerings,
            "curriculum_context": (
                selected_offerings[0]['curriculum_context']
                if len(selected_offerings) == 1 else {}
            ),
            "meta": {
                "strands_count": len(tree),
                "sub_strands_count": total_sub_strands,
                "content_standards_count": total_content_standards,
                "indicators_count": total_indicators,
            },
            "strands": tree
        }, status=status.HTTP_200_OK)


class B5ScienceCurriculumTreeView(CurriculumTreeView):
    """Backwards-compatible alias: GET /api/lessons/b5-science/tree/.

    Older clients (and the regression tests) call this path with no params.
    It serves the Science / Basic 5 tree through the generic implementation,
    so there is exactly one tree builder to maintain.
    """

    def get(self, request, *args, **kwargs):
        query_params = request.query_params.copy()
        query_params.setdefault('subject', self.DEFAULT_SUBJECT)
        query_params.setdefault('level', self.DEFAULT_LEVEL)
        request._request.GET = query_params
        return super().get(request, *args, **kwargs)


class CurriculumSearchIndexView(APIView):
    """
    GET /api/lessons/search-index/
    Returns a compact list of all curriculum indicators across all subjects and levels
    for high-speed client-side search in Question Generator and Lesson Planner.
    Publicly accessible and cached in Django and browser.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request, *args, **kwargs):
        from django.core.cache import cache
        from django.http import JsonResponse

        cache_key = 'curriculum_search_index_v4'
        cached_data = cache.get(cache_key)
        if cached_data:
            response = JsonResponse(cached_data, safe=False)
            response['Cache-Control'] = 'public, max-age=86400'
            return response

        offering_programmes = {
            offering.id: offering.programme_names()
            for offering in (
                CurriculumSubjectOffering.objects
                .select_related('programme')
                .prefetch_related('programmes')
            )
        }

        indicators = (
            CurriculumIndicator.objects
            .select_related(
                'content_standard__sub_strand__strand__subject',
                'content_standard__sub_strand__strand__level',
                'content_standard__sub_strand__strand',
                'content_standard__sub_strand__strand__offering__programme',
            )
            .values(
                'id',
                'code',
                'description',
                'needs_diagram',
                'diagram_types',
                'diagram_note',
                'content_standard__description',
                'content_standard__sub_strand__name',
                'content_standard__sub_strand__strand__name',
                'content_standard__sub_strand__strand__subject__name',
                'content_standard__sub_strand__strand__level__name',
                'content_standard__sub_strand__strand__offering_id',
                'content_standard__sub_strand__strand__offering__subject_type',
                'content_standard__sub_strand__strand__offering__programme__name',
            )
            .order_by('code')
        )

        index = []
        for ind in indicators:
            lvl = ind['content_standard__sub_strand__strand__level__name']
            if _excluded_from_planner(lvl):
                continue
            offering_id = ind['content_standard__sub_strand__strand__offering_id']
            prog_names = offering_programmes.get(offering_id, [])
            index.append({
                'id': ind['id'],
                'code': ind['code'],
                'description': ind['description'],
                'subject': ind['content_standard__sub_strand__strand__subject__name'],
                'level': lvl,
                'department': _department_for_level(lvl),
                'strand': ind['content_standard__sub_strand__strand__name'],
                'sub_strand': ind['content_standard__sub_strand__name'],
                'standard': ind['content_standard__description'],
                'subject_type': ind[
                    'content_standard__sub_strand__strand__offering__subject_type'
                ],
                'programme': prog_names[0] if len(prog_names) == 1 else None,
                'programmes': prog_names,
                'needs_diagram': ind['needs_diagram'],
                'diagram_types': ind['diagram_types'] or [],
                'diagram_note': ind['diagram_note'] or '',
            })

        payload = {
            'version': '1.0',
            'count': len(index),
            'indicators': index,
        }

        # Cache for 24 hours
        cache.set(cache_key, payload, 86400)

        response = JsonResponse(payload, safe=False)
        response['Cache-Control'] = 'public, max-age=86400'
        return response
