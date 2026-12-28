from django.core.cache import caches
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.db import connection

from lessons.curriculum_cache import bump_curriculum_version
from lessons.models import (
    CurriculumContentStandard,
    CurriculumIndicator,
    CurriculumLevel,
    CurriculumStrand,
    CurriculumSubject,
    CurriculumSubjectOffering,
    CurriculumSubStrand,
)


class CurriculumBootstrapTests(TestCase):
    def setUp(self):
        self.subject = CurriculumSubject.objects.create(name='Science')
        self.level = CurriculumLevel.objects.create(name='Basic 5')
        self.offering = CurriculumSubjectOffering.objects.create(
            subject=self.subject,
            level=self.level,
            subject_type=CurriculumSubjectOffering.CORE,
        )

        self.strand = CurriculumStrand.objects.create(
            subject=self.subject,
            level=self.level,
            offering=self.offering,
            code='B5.1',
            name='Diversity',
        )
        sub = CurriculumSubStrand.objects.create(
            strand=self.strand,
            code='B5.1.1',
            name='Living things',
        )
        standard = CurriculumContentStandard.objects.create(
            sub_strand=sub,
            code='B5.1.1.1',
            description='Understand living things',
        )
        CurriculumIndicator.objects.create(
            content_standard=standard,
            code='B5.1.1.1.1',
            description='Classify plants',
            exemplars=['Heavy detail must not enter bootstrap'],
            needs_diagram=True,
            diagram_types=['table'],
            allow_diagram_labels=True,
        )
        bump_curriculum_version()

    def test_bootstrap_is_slim_offering_aware_and_cacheable(self):
        response = self.client.get('/api/lessons/bootstrap/')

        self.assertEqual(response.status_code, 200)
        self.assertIn('ETag', response)
        self.assertIn('stale-while-revalidate', response['Cache-Control'])

        payload = response.json()
        pair_key = f'pair:{self.subject.id}:{self.level.id}'
        offering_key = f'offering:{self.offering.id}'
        pair = payload['catalog']['pairs'][0]
        self.assertIn(pair_key, pair['pair_key'])
        self.assertIn(offering_key, pair['tree_keys'])
        self.assertIn(offering_key, payload['trees'])
        self.assertIn('meta', pair)
        self.assertIn('indicators_count', pair['meta'])

        strand = payload['trees'][offering_key]['strands'][0]
        indicator = strand['sub_strands'][0]['content_standards'][0]['indicators'][0]
        self.assertEqual(indicator['code'], 'B5.1.1.1.1')
        self.assertTrue(indicator['allow_diagram_labels'])
        self.assertNotIn('exemplars', indicator)

    def test_cold_bootstrap_query_count_is_bounded(self):
        caches['curriculum'].clear()
        with CaptureQueriesContext(connection) as queries:
            response = self.client.get('/api/lessons/bootstrap/')
        self.assertEqual(response.status_code, 200)
        self.assertLessEqual(len(queries), 12)

    def test_conditional_get_accepts_weak_etag(self):
        first = self.client.get('/api/lessons/bootstrap/')
        etag = first['ETag']
        weak_etag = f'W/{etag}'
        response = self.client.get(
            '/api/lessons/bootstrap/',
            HTTP_IF_NONE_MATCH=weak_etag,
        )
        self.assertEqual(response.status_code, 304)

    def test_legacy_null_offering_pair_is_included(self):
        legacy = CurriculumStrand.objects.create(
            subject=self.subject,
            level=self.level,
            offering=None,
            code='B5.legacy',
            name='Legacy diversity',
        )
        CurriculumSubStrand.objects.create(
            strand=legacy,
            code='B5.legacy.1',
            name='Legacy sub-strand',
        )
        bump_curriculum_version()

        response = self.client.get('/api/lessons/bootstrap/')
        payload = response.json()
        pair_key = f'pair:{self.subject.id}:{self.level.id}'
        pair = next(
            item for item in payload['catalog']['pairs']
            if item['pair_key'] == pair_key
        )
        legacy_key = f'legacy:{self.subject.id}:{self.level.id}'
        names = []
        for tree_key in pair['tree_keys']:
            names.extend(
                strand['name']
                for strand in payload['trees'][tree_key]['strands']
            )

        self.assertIn(legacy_key, pair['tree_keys'])
        self.assertIn('Legacy diversity', names)
