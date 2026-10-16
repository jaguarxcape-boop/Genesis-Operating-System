"""
Pilot validation for the Basic 5 Science Lesson Planner module.

A generated plan belongs to a SCHOOL, so this pilot exercises the module the way
production does: requests arrive on the school's own subdomain as an
authenticated teacher, so TenantMiddleware resolves the tenant and
TenantAwareModel.save() attributes the plan to the school.

Reads performed outside a request go through the ``unfiltered_objects`` manager,
because TenantMiddleware clears the tenant context once the response completes
and the fail-closed ``objects`` manager would return nothing.
"""

import os
import sys

import django

# Setup Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__) + '/..'))
django.setup()

from django.contrib.auth import get_user_model  # noqa: E402

from lessons.models import GeneratedLessonPlan  # noqa: E402
from rest_framework.test import APIClient  # noqa: E402

User = get_user_model()


def _pilot_actor():
    """
    Returns an existing, active, school-bound user and its school.

    The school's subdomain supplies the request host, which is exactly how
    TenantMiddleware resolves the tenant for a JWT-authenticated request.
    """
    teacher = (
        User.unfiltered_objects.select_related('school')
        .filter(school__isnull=False, is_active=True)
        .exclude(school__subdomain__isnull=True)
        .exclude(school__subdomain='')
        .first()
    )
    if teacher is None:
        raise SystemExit(
            'No school-bound user with a subdomain was found in the database. '
            'Seed a school and a staff user before running the pilot.'
        )
    return teacher.school, teacher


def _pilot_client(school, teacher):
    client = APIClient(HTTP_HOST=f'{school.subdomain}.genesisengine.org')
    client.force_authenticate(user=teacher)
    return client


def test_b5_science_tree_endpoint(client):
    print("--- 1. Testing GET /api/lessons/b5-science/tree/ ---")
    response = client.get('/api/lessons/b5-science/tree/')

    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    data = response.json()

    print(f"Subject: {data.get('subject')} | Level: {data.get('level')} | Framework: {data.get('curriculum_framework')}")
    print(f"Meta stats: {data.get('meta')}")

    # Verify counts
    meta = data.get('meta', {})
    assert meta.get('strands_count') == 5, f"Expected 5 strands, got {meta.get('strands_count')}"
    assert meta.get('sub_strands_count') == 14, f"Expected 14 sub-strands, got {meta.get('sub_strands_count')}"
    assert meta.get('content_standards_count') == 23, f"Expected 23 content standards, got {meta.get('content_standards_count')}"
    assert meta.get('indicators_count') == 30, f"Expected 30 indicators, got {meta.get('indicators_count')}"

    strands = data.get('strands', [])
    assert len(strands) == 5, f"Expected 5 strands in list, got {len(strands)}"

    # Check strand 1 structure
    first_strand = strands[0]
    print(f"\nFirst Strand: {first_strand['code']} - {first_strand['name']}")
    assert first_strand['code'] == 'B5.1'
    assert len(first_strand['sub_strands']) > 0

    first_sub = first_strand['sub_strands'][0]
    print(f"  First Sub-strand: {first_sub['code']} - {first_sub['name']}")
    assert first_sub['code'] == 'B5.1.1'
    assert len(first_sub['content_standards']) > 0

    first_cs = first_sub['content_standards'][0]
    print(f"    First Standard: {first_cs['code']} - {first_cs['description'][:50]}...")
    assert first_cs['code'] == 'B5.1.1.1'
    assert len(first_cs['indicators']) > 0

    first_ind = first_cs['indicators'][0]
    print(f"      First Indicator: {first_ind['code']} - {first_ind['description'][:50]}...")
    assert first_ind['code'] == 'B5.1.1.1.1'
    assert len(first_ind['core_competencies']) > 0
    assert len(first_ind['exemplars']) > 0

    print("\n[PASS] B5 Science Curriculum Tree returned all 5 strands and 30 indicators!\n")


def test_generate_and_persist_lesson_plan(client, school, teacher):
    print("--- 2. Testing POST /api/lessons/generate-plan/ & Persistence ---")

    payload = {
        "indicator_code": "B5.1.1.1.1",
        "week_number": 3,
        "duration_minutes": 60,
        "class_size": 38,
        "teacher_notes": "Emphasize live specimen observation and recording."
    }

    initial_plan_count = GeneratedLessonPlan.unfiltered_objects.count()

    response = client.post('/api/lessons/generate-plan/', data=payload, format='json')

    assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.json() if response.status_code != 200 else ''}"
    data = response.json()

    assert 'plan_id' in data, "plan_id was not returned in response!"
    plan_id = data['plan_id']
    print(f"Generated Plan ID: {plan_id}")

    # Verify persistence in database
    new_plan_count = GeneratedLessonPlan.unfiltered_objects.count()
    assert new_plan_count == initial_plan_count + 1, "GeneratedLessonPlan count did not increment!"

    saved_record = GeneratedLessonPlan.unfiltered_objects.select_related('teacher', 'school').get(id=plan_id)
    assert saved_record.indicator.code == "B5.1.1.1.1"
    assert saved_record.class_duration == 60
    assert saved_record.class_size == 38
    assert saved_record.plan_data['curriculum_metadata']['indicator_code'] == "B5.1.1.1.1"

    # The plan must belong to the request's school, not merely to the author.
    assert saved_record.school_id == school.id, (
        f"Plan #{plan_id} belongs to school {saved_record.school}, expected {school}"
    )
    assert saved_record.teacher_id == teacher.id

    print(f"Persisted record verified in DB: {saved_record}")
    print(f"  school: {saved_record.school} | author: {saved_record.teacher}")
    print("[PASS] GeneratedLessonPlan persisted and attributed to its school!\n")

    return plan_id


def test_get_saved_plan_detail(client, plan_id):
    print(f"--- 3. Testing GET /api/lessons/plans/{plan_id}/ ---")
    response = client.get(f'/api/lessons/plans/{plan_id}/')

    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    data = response.json()

    assert data['id'] == plan_id
    assert data['indicator_code'] == "B5.1.1.1.1"
    assert data['class_duration'] == 60
    assert 'plan_data' in data
    assert data['plan_data']['curriculum_metadata']['strand_name'] == "Diversity of Matter"

    print(f"Retrieved saved plan: ID={data['id']}, Indicator={data['indicator_code']}")
    print(f"Topic: {data['plan_data']['lesson_overview']['topic']}")
    print(f"Phases present: {list(data['plan_data']['phases'].keys())}")
    print("[PASS] GET saved plan detail returned complete lesson note!\n")


def test_unauthenticated_generation_is_refused():
    """
    A plan belongs to a school, so an anonymous caller must be refused outright
    rather than creating a record nobody can attribute.
    """
    print("--- 4. Testing anonymous POST /api/lessons/generate-plan/ is refused ---")
    anonymous = APIClient(HTTP_HOST='lessons-pilot-basic.genesisengine.org')

    response = anonymous.post(
        '/api/lessons/generate-plan/',
        data={'indicator_code': 'B5.1.1.1.1'},
        format='json',
    )

    assert response.status_code == 401, f"Expected 401, got {response.status_code}"
    print("[PASS] Anonymous generation refused with 401 as expected!\n")


if __name__ == '__main__':
    school, teacher = _pilot_actor()
    print(f"Pilot school: {school} (subdomain '{school.subdomain}')")
    print(f"Pilot teacher: {teacher}\n")

    client = _pilot_client(school, teacher)
    test_b5_science_tree_endpoint(client)
    plan_id = test_generate_and_persist_lesson_plan(client, school, teacher)
    test_get_saved_plan_detail(client, plan_id)
    test_unauthenticated_generation_is_refused()
    print("=== ALL B5 SCIENCE PILOT VALIDATION TESTS PASSED! ===")
