import os
import sys
import django

# Set up django context
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "Website_Portal.settings")
django.setup()

from django.test import Client, override_settings
from accounts.models import User, School
from academics.models import GradeResult, ClassTeacherRemark, AcademicYear, SchoolForm
from students.models import PromotionDecision, StudentEnrollment
from rest_framework_simplejwt.tokens import RefreshToken

@override_settings(ALLOWED_HOSTS=["*"])
def run_tests():
    print("=== STARTING ENDPOINT VERIFICATION ===")
    
    # 1. Find the school and admin user
    school = School.objects.get(subdomain='advanced-dominion-academy')
    admin_user = User.unfiltered_objects.get(username='admin', school=school)
    print(f"Verified School: {school.name} (ID: {school.id})")
    print(f"Verified Admin User: {admin_user.username}")

    # Generate SimpleJWT Access Token
    refresh = RefreshToken.for_user(admin_user)
    access_token = str(refresh.access_token)
    print("Generated JWT Access Token successfully.")

    # Initialize Client
    client = Client()
    auth_header = f"Bearer {access_token}"
    
    # 2. Test Grades CRUD Endpoint
    print("\n--- Testing Grades GET/PATCH endpoints ---")
    
    first_grade = GradeResult.unfiltered_objects.first()
    if not first_grade:
        print("ERROR: No seeded grades found!")
        return
        
    print(f"First Grade Result ID: {first_grade.id}")
    print(f"Original Test 1 Score: {first_grade.test_1}")
    
    url = f"/api/academics/grades/?term={first_grade.term_id}&form={first_grade.student.form_id}&subject={first_grade.subject_id}"
    response = client.get(url, HTTP_AUTHORIZATION=auth_header, HTTP_X_SCHOOL_ID=str(school.id))
    print(f"GET {url} Status: {response.status_code}")
    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    
    data = response.json()
    results = data.get('results', data)
    print(f"GET returned {len(results)} matching grade results.")
    
    patch_url = f"/api/academics/grades/{first_grade.id}/"
    new_score = 12.5
    patch_data = {
        "test_1": new_score,
        "entry_status": "COMPLETE"
    }
    response = client.patch(patch_url, data=patch_data, content_type='application/json', HTTP_AUTHORIZATION=auth_header, HTTP_X_SCHOOL_ID=str(school.id))
    print(f"PATCH {patch_url} Status: {response.status_code}")
    if response.status_code != 200:
        print(f"PATCH FAILED WITH DETAILS: {response.json()}")
    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    
    updated_data = response.json()
    print(f"Updated Test 1 Score returned in response: {updated_data['test_1']}")
    assert float(updated_data['test_1']) == new_score
    
    # Verify in Database
    db_grade = GradeResult.unfiltered_objects.get(id=first_grade.id)
    print(f"DB Test 1 Score after update: {db_grade.test_1}")
    print(f"DB calculated total score: {db_grade.total_score}")
    print(f"DB calculated grade letter: {db_grade.grade_letter}")
    assert float(db_grade.test_1) == new_score

    # 3. Test Teacher Remarks CRUD Endpoint
    print("\n--- Testing Class Teacher Remarks GET/PATCH endpoints ---")
    enrollment = StudentEnrollment.unfiltered_objects.filter(academic_year__is_active=True).first()
    if not enrollment:
        print("ERROR: No student enrollments found!")
        return
        
    remark, created = ClassTeacherRemark.unfiltered_objects.get_or_create(
        school=school,
        student=enrollment.student,
        term=enrollment.academic_year.terms.first(),
        defaults={
            "attendance_present": 45,
            "attendance_total": 50,
            "conduct": "Excellent",
            "interest": "Sports",
            "conduct_remark": "Very disciplined student.",
            "status": "DRAFT"
        }
    )
    print(f"ClassTeacherRemark ID: {remark.id} (Created: {created})")
    
    url = f"/api/academics/remarks/?term={remark.term_id}&form={remark.student.form_id}"
    response = client.get(url, HTTP_AUTHORIZATION=auth_header, HTTP_X_SCHOOL_ID=str(school.id))
    print(f"GET {url} Status: {response.status_code}")
    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    
    results = response.json().get('results', response.json())
    print(f"GET returned {len(results)} remarks.")
    
    patch_url = f"/api/academics/remarks/{remark.id}/"
    patch_data = {
        "conduct": "Outstanding",
        "status": "COMPLETE"
    }
    response = client.patch(patch_url, data=patch_data, content_type='application/json', HTTP_AUTHORIZATION=auth_header, HTTP_X_SCHOOL_ID=str(school.id))
    print(f"PATCH {patch_url} Status: {response.status_code}")
    if response.status_code != 200:
        print(f"PATCH FAILED WITH DETAILS: {response.json()}")
    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    print(f"Updated conduct returned: {response.json()['conduct']}")
    assert response.json()['conduct'] == "Outstanding"

    # 4. Test Promotion Override CRUD Endpoint
    print("\n--- Testing Promotion Override GET/PATCH endpoints ---")
    
    # Get the next academic year for promotion destination
    next_year = AcademicYear.unfiltered_objects.filter(year__gt=enrollment.academic_year.year).order_by('year').first()
    if not next_year:
        print("ERROR: Next academic year not seeded!")
        return
        
    decision, created = PromotionDecision.unfiltered_objects.get_or_create(
        school=school,
        student=enrollment.student,
        from_enrollment=enrollment,
        from_form=enrollment.form,
        to_academic_year=next_year,
        defaults={
            "decision": PromotionDecision.Decision.PROMOTE,
            "to_form": enrollment.form,
            "remarks": "Promoted by system recommendation.",
            "is_applied": False
        }
    )
    print(f"PromotionDecision ID: {decision.id} (Created: {created})")
    
    url = f"/api/academics/promotions/?year={enrollment.academic_year_id}&form={enrollment.form_id}"
    response = client.get(url, HTTP_AUTHORIZATION=auth_header, HTTP_X_SCHOOL_ID=str(school.id))
    print(f"GET {url} Status: {response.status_code}")
    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    
    results = response.json().get('results', response.json())
    print(f"GET returned {len(results)} promotion decisions.")
    
    patch_url = f"/api/academics/promotions/{decision.id}/"
    patch_data = {
        "decision": "REPEAT",
        "to_form": enrollment.form_id,
        "remarks": "Repeat decision override."
    }
    response = client.patch(patch_url, data=patch_data, content_type='application/json', HTTP_AUTHORIZATION=auth_header, HTTP_X_SCHOOL_ID=str(school.id))
    print(f"PATCH {patch_url} Status: {response.status_code}")
    if response.status_code != 200:
        print(f"PATCH FAILED WITH DETAILS: {response.json()}")
    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    print(f"Updated decision returned: {response.json()['decision']}")
    print(f"Updated remarks returned: {response.json()['remarks']}")
    assert response.json()['decision'] == "REPEAT"
    
    # Verify in DB
    db_decision = PromotionDecision.unfiltered_objects.get(id=decision.id)
    print(f"DB decision after update: {db_decision.decision}")
    print(f"DB override remarks: {db_decision.remarks}")
    print(f"DB decided_by user: {db_decision.decided_by}")
    print(f"DB decision date set: {db_decision.decision_date}")
    assert db_decision.decision == "REPEAT"
    assert db_decision.decided_by == admin_user
    assert db_decision.decision_date is not None
    
    print("\n=== ALL ENDPOINTS VERIFIED AND WORKING SUCCESSFULLY! ===")

if __name__ == "__main__":
    run_tests()
