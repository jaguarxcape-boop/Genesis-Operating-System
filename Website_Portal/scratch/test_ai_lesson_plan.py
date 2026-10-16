import os
import sys
import json
import django

# Setup Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__) + '/..'))
django.setup()

from rest_framework.test import APIRequestFactory
from lessons.models import (
    CurriculumSubject,
    CurriculumLevel,
    CurriculumStrand,
    CurriculumSubStrand,
    CurriculumContentStandard,
    CurriculumIndicator,
)
from lessons.views import AILessonPlanView, CurriculumIndicatorDetailView

def test_database_hierarchy():
    print("--- 1. Testing Database Hierarchy for B5.1.1.1.1 ---")
    ind = CurriculumIndicator.objects.select_related(
        'content_standard__sub_strand__strand__subject',
        'content_standard__sub_strand__strand__level'
    ).filter(code='B5.1.1.1.1').first()

    assert ind is not None, "Indicator B5.1.1.1.1 not found in DB!"
    cs = ind.content_standard
    sub_strand = cs.sub_strand
    strand = sub_strand.strand
    subject = strand.subject
    level = strand.level

    print(f"Subject: {subject.name} ({subject.framework})")
    print(f"Level: {level.name}")
    print(f"Strand: {strand.code} - {strand.name}")
    print(f"Sub-Strand: {sub_strand.code} - {sub_strand.name}")
    print(f"Content Standard: {cs.code} - {cs.description[:50]}...")
    print(f"Indicator: {ind.code} - {ind.description[:50]}...")
    print(f"Core Competencies ({len(ind.core_competencies)}): {ind.core_competencies}")
    print(f"Subject-Specific Practices ({len(ind.subject_specific_practices)}): {ind.subject_specific_practices}")
    print(f"Exemplars ({len(ind.exemplars)}): {ind.exemplars[0] if ind.exemplars else 'None'}")

    assert subject.name == 'Science'
    assert level.name == 'Basic 5'
    assert strand.code == 'B5.1'
    assert sub_strand.code == 'B5.1.1'
    assert cs.code == 'B5.1.1.1'
    assert len(ind.core_competencies) > 0
    assert len(ind.exemplars) > 0
    print("[PASS] Database hierarchy verified!\n")

def test_ai_lesson_plan_view():
    print("--- 2. Testing AILessonPlanView with {'indicator_code': 'B5.1.1.1.1'} ---")
    factory = APIRequestFactory()
    view = AILessonPlanView.as_view()

    payload = {
        "indicator_code": "B5.1.1.1.1",
        "week_number": 2,
        "duration_minutes": 60,
        "class_size": 40,
        "teacher_notes": "Focus on outdoor observation and hands-on classification."
    }

    request = factory.post('/api/lessons/ai-plan/', data=payload, format='json')
    response = view(request)

    print(f"Response status: {response.status_code}")
    assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.data}"

    data = response.data
    print("Response Keys:", list(data.keys()))
    print("Curriculum Metadata:", json.dumps(data.get('curriculum_metadata'), indent=2))
    print("AI Generated Flag:", data.get('_ai_generated'))
    if '_provider' in data:
        print("AI Provider:", data.get('_provider'))
    if '_fallback_reason' in data:
        print("Fallback Reason:", data.get('_fallback_reason'))

    # Verify official NaCCA metadata in response
    meta = data['curriculum_metadata']
    assert meta['indicator_code'] == 'B5.1.1.1.1'
    assert meta['content_standard_code'] == 'B5.1.1.1'
    assert meta['strand_code'] == 'B5.1'
    assert meta['sub_strand_code'] == 'B5.1.1'
    assert meta['subject'] == 'Science'
    assert meta['level'] == 'Basic 5'
    assert len(meta['core_competencies']) > 0
    assert len(meta['exemplars']) > 0

    # Verify GES 3-phase lesson plan structure
    phases = data.get('phases', {})
    assert 'phase_1_starter' in phases or 'starter' in str(phases)
    assert 'phase_2_main_activities' in phases or 'main' in str(phases)
    assert 'phase_3_reflection' in phases or 'reflection' in str(phases)

    # Verify teacher-delivery content: detailed learner notes, class exercises, homework
    assert phases.get('detailed_student_notes'), "phases.detailed_student_notes is missing or empty"
    assert isinstance(phases.get('class_exercises'), list) and len(phases['class_exercises']) > 0, \
        "phases.class_exercises must be a non-empty list"
    homework = (phases.get('phase_3_reflection') or {}).get('homework_or_project')
    assert isinstance(homework, list) and len(homework) > 0, \
        "phases.phase_3_reflection.homework_or_project must be a non-empty list"

    print(f"Detailed learner notes: {len(str(phases['detailed_student_notes']))} characters")
    print(f"Class exercises: {len(phases['class_exercises'])} | Homework tasks: {len(homework)}")
    print("[PASS] AILessonPlanView returned valid, fully aligned NaCCA lesson plan!\n")

def test_invalid_indicator_404():
    print("--- 3. Testing Non-Existent Indicator (404 Handling) ---")
    factory = APIRequestFactory()
    view = AILessonPlanView.as_view()

    payload = {"indicator_code": "B99.9.9.9.9"}
    request = factory.post('/api/lessons/ai-plan/', data=payload, format='json')
    response = view(request)

    print(f"Response status: {response.status_code}")
    assert response.status_code == 404
    print("Error payload:", response.data)
    print("[PASS] 404 properly handled!\n")

def test_deterministic_plan_delivery_content():
    """
    Verifies the deterministic NaCCA fallback also carries the teacher-delivery
    content (detailed learner notes, class exercises, homework), so the printed
    sheet never loses them when the AI service is offline.
    """
    print("--- 4. Testing deterministic fallback delivery content ---")
    ind = CurriculumIndicator.objects.select_related(
        'content_standard__sub_strand__strand__subject',
        'content_standard__sub_strand__strand__level'
    ).get(code='B5.1.1.1.1')
    cs = ind.content_standard
    sub_strand = cs.sub_strand
    strand = sub_strand.strand

    plan = AILessonPlanView()._build_deterministic_plan(
        subject=strand.subject,
        level=strand.level,
        strand=strand,
        sub_strand=sub_strand,
        content_standard=cs,
        indicator=ind,
        week_number=2,
        duration_minutes=60,
    )

    phases = plan['phases']
    notes = phases.get('detailed_student_notes')
    exercises = phases.get('class_exercises')
    homework = phases['phase_3_reflection'].get('homework_or_project')

    # Exemplars are classroom activities, so they must NOT be served as notes.
    # The block is expected to state that the note still has to be written.
    assert isinstance(notes, str) and notes.strip(), "Fallback is missing detailed_student_notes"
    for exemplar in ind.exemplars:
        assert exemplar not in notes, "Fallback served a classroom exemplar as a learner note"
    assert phases.get('notes_status') == 'unavailable', \
        "Fallback notes gap is not flagged for the teacher"
    assert isinstance(exercises, list) and len(exercises) >= 2, "Fallback needs >= 2 class exercises"
    assert isinstance(homework, list) and len(homework) >= 2, "Fallback needs >= 2 homework tasks"

    print("Fallback note preview:", notes.split('\n')[0])
    print("Fallback class exercises:", exercises)
    print("Fallback homework:", homework)
    print("[PASS] Fallback plan carries notes, class exercises and homework!\n")

if __name__ == '__main__':
    test_database_hierarchy()
    test_ai_lesson_plan_view()
    test_invalid_indicator_404()
    test_deterministic_plan_delivery_content()
    print("=== ALL NACCA LESSON PLAN TESTS PASSED SUCCESSFULLY! ===")
