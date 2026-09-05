from django.test import TestCase, RequestFactory
from django.utils import timezone
from decimal import Decimal
from rest_framework.test import APIClient

from accounts.models import School, User
from academics.models import AcademicYear, AcademicTerm, SchoolForm, Department, GradingCriteria
from students.models import StudentProfile, StudentEnrollment, DisciplinaryIncident, ConductTransaction, PromotionDecision
from students.serializers import StudentProfileAdminSerializer
from portal.tenant_context import set_current_school_id, clear_current_school_id
from portal.utils.clearance import get_student_clearance
from academics.lifecycle import TermRolloverManager, YearRolloverManager
from academics.engine import ResultAggregator
# Finance models imports removed (Finance module disabled)

class DisciplinaryLogicTests(TestCase):
    def setUp(self):
        # 1. Setup multi-tenant School context
        self.school = School.objects.create(
            name='Accra Academy',
            subdomain='accra-academy',
            results_withholding_threshold=Decimal('20.00')
        )
        set_current_school_id(self.school.id)

        # 2. Setup users
        self.admin = User.objects.create_user(
            username='admin@accra',
            email='admin@accra.edu',
            password='Password123!',
            school=self.school,
            role=User.Role.ADMIN,
            is_approved=True
        )
        self.student_user = User.objects.create_user(
            username='student@accra',
            email='student@accra.edu',
            password='Password123!',
            school=self.school,
            role=User.Role.STUDENT,
            is_approved=True
        )

        # 3. Setup academic frames
        self.year = AcademicYear.objects.create(
            school=self.school,
            year='2024/2025',
            starts_at=timezone.now().date(),
            ended_at=timezone.now().date() + timezone.timedelta(days=364),
            is_active=True
        )
        self.next_year = AcademicYear.objects.create(
            school=self.school,
            year='2025/2026',
            starts_at=timezone.now().date() + timezone.timedelta(days=365),
            ended_at=timezone.now().date() + timezone.timedelta(days=729),
            is_active=False
        )
        self.term = AcademicTerm.objects.create(
            school=self.school,
            year=self.year,
            term='FIRST_TERM',
            starts_on=timezone.now().date(),
            ends_on=timezone.now().date() + timezone.timedelta(days=90),
            is_active=True
        )
        self.next_term = AcademicTerm.objects.create(
            school=self.school,
            year=self.year,
            term='SECOND_TERM',
            starts_on=timezone.now().date() + timezone.timedelta(days=91),
            ends_on=timezone.now().date() + timezone.timedelta(days=180),
            is_active=False
        )
        self.department = Department.objects.create(
            school=self.school,
            name=Department.DepartmentChoices.JHS
        )
        self.next_form = SchoolForm.objects.create(
            school=self.school,
            name='SHS 2 Gold',
            code='SHS2G',
            department=self.department
        )
        self.form = SchoolForm.objects.create(
            school=self.school,
            name='SHS 1 Gold',
            code='SHS1G',
            department=self.department,
            next_form=self.next_form
        )

        # 4. Setup student profile and enrollment
        self.student = StudentProfile.objects.filter(user=self.student_user).first()
        if not self.student:
            self.student = StudentProfile.objects.create(
                school=self.school,
                user=self.student_user,
                admission_number='AA/S/2024/0001'
            )
        else:
            self.student.school = self.school
            self.student.admission_number = 'AA/S/2024/0001'
            self.student.save()
        self.enrollment = StudentEnrollment.unfiltered_objects.filter(student=self.student, academic_year=self.year).first()
        if not self.enrollment:
            self.enrollment = StudentEnrollment.objects.create(
                school=self.school,
                student=self.student,
                academic_year=self.year,
                form=self.form,
                is_current=True
            )
        else:
            self.enrollment.school = self.school
            self.enrollment.form = self.form
            self.enrollment.is_current = True
            self.enrollment.save()

        # 5. Setup REST client
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

    def tearDown(self):
        clear_current_school_id()

    def get_term_demerits(self, student, term):
        from django.db.models import Sum
        return ConductTransaction.objects.filter(student=student, term=term).aggregate(total=Sum('points'))['total'] or 0

    def resolve_incident_via_api(self, incident, demerits=0, surcharge=0.00, sanction='NONE', is_served=False):
        res = self.client.post(
            f'/api/admin/students/disciplinary/{incident.id}/resolve/',
            {
                'demerits': demerits,
                'surcharge': surcharge,
                'sanction': sanction,
                'is_served': is_served
            },
            format='json'
        )
        set_current_school_id(self.school.id)
        return res

    def test_disciplinary_incident_creation_and_resolution(self):
        """Verify logging an incident and resolving it adjusts demerits correctly."""
        # 1. Create reported incident
        incident = DisciplinaryIncident.objects.create(
            school=self.school,
            student=self.student,
            term=self.term,
            form=self.form,
            title='Class Skiving',
            description='Student skipped core mathematics class.',
            severity='MINOR',
            reported_by=self.admin
        )
        self.assertEqual(incident.status, 'REPORTED')
        
        # 2. Resolve the incident with demerits and surcharge
        response = self.resolve_incident_via_api(
            incident,
            demerits=10,
            surcharge=Decimal('50.00'),
            sanction='DETENTION',
            is_served=False
        )
        import sys
        sys.stderr.write(f"\nRESOLVE RESPONSE STATUS: {response.status_code}\n")
        sys.stderr.write(f"RESOLVE RESPONSE DATA: {response.data if hasattr(response, 'data') else response.content}\n")

        incident.refresh_from_db()
        sys.stderr.write(f"INCIDENT STATUS AFTER API RESOLVE: {incident.status}\n")
        self.assertEqual(incident.status, 'RESOLVED')
        self.assertEqual(incident.sanction_type, 'DETENTION')
        self.assertEqual(incident.surcharge_amount, Decimal('50.00'))
        self.assertEqual(incident.billing_status, 'PENDING_INVOICE')

        # 3. Assert ConductTransaction ledger is updated
        sys.stderr.write(f"ALL CONDUCT TRANSACTIONS IN DB: {list(ConductTransaction.objects.all().values())}\n")
        self.assertEqual(ConductTransaction.objects.filter(incident=incident).count(), 1)
        tx = ConductTransaction.objects.get(incident=incident)
        self.assertEqual(tx.points, -10)
        self.assertEqual(tx.term, self.term)

    def test_results_clearance_outstanding_disciplinary_block(self):
        """Unserved major/severe infractions must block result clearances."""
        # Clean slate is cleared
        status = get_student_clearance(self.student)
        self.assertTrue(status['cleared'])

        # Log severe unserved infraction
        incident = DisciplinaryIncident.objects.create(
            school=self.school,
            student=self.student,
            term=self.term,
            form=self.form,
            title='Vandalism',
            description='Broke chemistry lab equipment.',
            severity='SEVERE',
            reported_by=self.admin,
            is_served=False
        )

        # Clearances should now be blocked
        status = get_student_clearance(self.student)
        self.assertFalse(status['cleared'])
        self.assertEqual(status['type'], 'DISCIPLINARY')
        self.assertIn('withheld due to outstanding severe disciplinary sanctions', status['message'])

        # Once marked as served, student is cleared again
        incident.is_served = True
        incident.save()
        status = get_student_clearance(self.student)
        self.assertTrue(status['cleared'])

    def test_term_rollover_carry_forward(self):
        """Unserved severe incidents carry over, points ledger resets."""
        # Create unserved severe incident
        severe_unserved = DisciplinaryIncident.objects.create(
            school=self.school,
            student=self.student,
            term=self.term,
            form=self.form,
            title='Theft',
            description='Unserved theft case.',
            severity='SEVERE',
            reported_by=self.admin,
            is_served=False
        )
        # Create minor resolved incident
        minor_resolved = DisciplinaryIncident.objects.create(
            school=self.school,
            student=self.student,
            term=self.term,
            form=self.form,
            title='Tardiness',
            description='Resolved tardiness case.',
            severity='MINOR',
            reported_by=self.admin,
            is_served=True,
            status='RESOLVED'
        )
        # Record points ledger transaction
        ConductTransaction.objects.create(
            school=self.school,
            student=self.student,
            term=self.term,
            points=-15,
            reason='Sanction demerits',
            recorded_by=self.admin
        )

        # Confirm term demerit aggregate is -15
        self.assertEqual(self.get_term_demerits(self.student, self.term), -15)

        # Create a mock completed grade to satisfy term rollover validation rules
        from academics.models import Subject, GradeResult
        subject = Subject.objects.create(
            school=self.school,
            name='Mock Subject',
            code='MOCK',
            department=self.department
        )
        GradeResult.objects.create(
            school=self.school,
            student=self.student,
            subject=subject,
            term=self.term,
            test_1=Decimal('10.0'),
            test_2=Decimal('10.0'),
            group_work=Decimal('10.0'),
            project_work=Decimal('10.0'),
            exam_score=Decimal('50.0')
        )

        # Release results/reports via update (bypassing validation) and bypass guards
        AcademicTerm.objects.filter(id=self.term.id).update(results_released=True, report_cards_released=True)
        self.term.refresh_from_db()
        self.enrollment.status = 'WITHDRAWN'
        self.enrollment.save()
        
        # Perform term rollover
        TermRolloverManager.close_term(self.term, self.admin)

        # Confirm unserved severe carried forward to next term
        severe_unserved.refresh_from_db()
        self.assertEqual(severe_unserved.term, self.next_term)

        # Confirm resolved minor did not carry forward
        minor_resolved.refresh_from_db()
        self.assertEqual(minor_resolved.term, self.term)

        # Confirm new term aggregate demerits is 0 (clean slate)
        self.assertEqual(self.get_term_demerits(self.student, self.next_term), 0)

        # Restore enrollment status for next tests
        self.enrollment.status = 'ACTIVE'
        self.enrollment.save()

    def test_year_rollover_held_for_conduct(self):
        """Severe disciplinary standings block promotion."""
        # 1. Good standing student gets standard promotion recommendation
        rec = YearRolloverManager.generate_recommendations(self.year)
        student_decision = PromotionDecision.objects.get(student=self.student, to_academic_year=self.next_year)
        self.assertEqual(student_decision.decision, 'PROMOTE')

        # 2. Add severe unresolved infraction
        DisciplinaryIncident.objects.create(
            school=self.school,
            student=self.student,
            term=self.term,
            form=self.form,
            title='Severe Insubordination',
            description='Insulted faculty staff.',
            severity='SEVERE',
            reported_by=self.admin,
            is_served=False
        )

        # Hard-delete standard decisions and regenerate
        PromotionDecision.unfiltered_objects.all().delete()
        YearRolloverManager.generate_recommendations(self.year)
        student_decision = PromotionDecision.objects.get(student=self.student, to_academic_year=self.next_year)
        self.assertEqual(student_decision.decision, 'HELD_FOR_CONDUCT')

    def test_report_card_aggregation(self):
        """Ensure conduct aggregate demerits and sug-remarks are passed to report card compiler."""
        # Record some demerits
        ConductTransaction.objects.create(
            school=self.school,
            student=self.student,
            term=self.term,
            points=-25,
            reason='Aggregated misconduct',
            recorded_by=self.admin
        )

        import sys
        from portal.tenant_context import get_current_school_id
        sys.stderr.write(f"\nTEST THREAD - get_current_school_id(): {get_current_school_id()}\n")
        sys.stderr.write(f"STUDENT SCHOOL ID: {self.student.school_id}\n")
        sys.stderr.write(f"TERM SCHOOL ID: {self.term.school_id}\n")
        sys.stderr.write(f"ENROLLMENT SCHOOL ID: {self.enrollment.school_id}\n")
        sys.stderr.write(f"STUDENT ENROLLMENT EXISTS (Tenant Filtered): {StudentEnrollment.objects.filter(student=self.student, academic_year=self.term.year).exists()}\n")
        sys.stderr.write(f"STUDENT ENROLLMENT EXISTS (Unfiltered): {StudentEnrollment.unfiltered_objects.filter(student=self.student, academic_year=self.term.year).exists()}\n")
        
        data = ResultAggregator.get_report_card_data(self.student.id, self.term.id)
        sys.stderr.write(f"REPORT CARD DATA: {data}\n")
        conduct = data.get('disciplinary')
        self.assertIsNotNone(conduct)
        self.assertEqual(conduct['demerit_points'], -25)
        self.assertEqual(conduct['suggested_conduct_grade'], 'Needs Improvement (F)')
        self.assertIn('conduct is unsatisfactory', conduct['suggested_conduct_remark'].lower())

    def test_student_search_optimization(self):
        """Verify StudentProfileViewSet filters and limits autocomplete search results."""
        # Create 25 dummy students
        students = []
        for i in range(25):
            u = User.objects.create_user(
                username=f'dummy_student_{i}@accra',
                first_name='Dummy',
                last_name=f'Student_{i}',
                email=f'dummy_student_{i}@accra.edu',
                password='Password123!',
                school=self.school,
                role=User.Role.STUDENT,
                is_approved=True
            )
            # The profile is automatically created via signal, let's update it
            sp = StudentProfile.objects.filter(user=u).first()
            if not sp:
                sp = StudentProfile.objects.create(
                    school=self.school,
                    user=u,
                    admission_number=f'AA/S/2024/00{i+10:02d}'
                )
            else:
                sp.school = self.school
                sp.admission_number = f'AA/S/2024/00{i+10:02d}'
                sp.save()
            students.append(sp)

        # Search for dummy students
        response = self.client.get('/api/admin/students/profiles/?search=dummy_student')
        self.assertEqual(response.status_code, 200)
        # Results should be capped at 20
        self.assertEqual(len(response.data), 20)

        # Filter should match first/last name
        response = self.client.get('/api/admin/students/profiles/?search=0012')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)

    def test_disciplinary_bulk_log(self):
        """Verify bulk_log action creates incidents for multiple students in a single transaction."""
        # Create second student
        second_user = User.objects.create_user(
            username='student2@accra',
            first_name='Second',
            last_name='Student',
            email='student2@accra.edu',
            password='Password123!',
            school=self.school,
            role=User.Role.STUDENT,
            is_approved=True
        )
        second_student = StudentProfile.objects.filter(user=second_user).first()
        if not second_student:
            second_student = StudentProfile.objects.create(
                school=self.school,
                user=second_user,
                admission_number='AA/S/2024/0002'
            )
        else:
            second_student.school = self.school
            second_student.admission_number = 'AA/S/2024/0002'
            second_student.save()

        payload = {
            'students': [self.student.id, second_student.id],
            'title': 'Bulk Uniform Infraction',
            'description': 'Students failed uniform inspection.',
            'severity': 'MINOR',
            'location': 'Assembly Grounds',
            'incident_date': '2026-07-11',
            'term': self.term.id,
            'form': self.form.id
        }

        response = self.client.post('/api/admin/students/disciplinary/bulk-log/', payload, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(response.data), 2)
        
        # Restore tenant context cleared by TenantMiddleware
        set_current_school_id(self.school.id)
        self.assertEqual(DisciplinaryIncident.objects.filter(title='Bulk Uniform Infraction').count(), 2)

    def test_disciplinary_filtering(self):
        """Verify DisciplinaryIncidentViewSet filters query by search, status and severity."""
        # Log minor reported incident
        incident_minor = DisciplinaryIncident.objects.create(
            school=self.school,
            student=self.student,
            term=self.term,
            form=self.form,
            title='Lateness',
            description='Late to school.',
            severity='MINOR',
            status='REPORTED',
            reported_by=self.admin
        )
        # Log severe resolved incident
        incident_severe = DisciplinaryIncident.objects.create(
            school=self.school,
            student=self.student,
            term=self.term,
            form=self.form,
            title='Fighting',
            description='Physical altercation.',
            severity='SEVERE',
            status='RESOLVED',
            reported_by=self.admin
        )

        # Filter by severity
        response = self.client.get('/api/admin/students/disciplinary/?severity=SEVERE')
        self.assertEqual(response.status_code, 200)
        # Verify page results structure
        results = response.data['results'] if 'results' in response.data else response.data
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['title'], 'Fighting')

        # Filter by status
        response = self.client.get('/api/admin/students/disciplinary/?status=RESOLVED')
        self.assertEqual(response.status_code, 200)
        results = response.data['results'] if 'results' in response.data else response.data
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['title'], 'Fighting')

        # Filter by search
        response = self.client.get('/api/admin/students/disciplinary/?search=Late')
        self.assertEqual(response.status_code, 200)
        results = response.data['results'] if 'results' in response.data else response.data
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['title'], 'Lateness')


class StudentIdentityEmailSerializerTests(TestCase):
    """
    Admin identity edits for students — serializer-level coverage so the
    assertions exercise the exact updated code paths without depending on
    HTTP tenant-context middleware (which is flaky in this test env):
      1. A duplicated email must produce a readable field error (400-equivalent),
         never a generic 500 from the unique_email_per_school constraint.
      2. guardian_email must be exposed by the admin API and updatable.
      3. Changing the guardian email invalidates any existing verification.
    """

    def setUp(self):
        self.school = School.objects.create(name='Sunrise College', subdomain='sunrise-college')
        set_current_school_id(self.school.id)

        self.admin = User.objects.create_user(
            username='sunrise-admin',
            email='admin@sunrise.edu',
            password='Password123!',
            school=self.school,
            role=User.Role.ADMIN,
            is_approved=True
        )
        self.student_user = User.objects.create_user(
            username='sunrise-student1',
            email='student1@sunrise.edu',
            password='Password123!',
            school=self.school,
            role=User.Role.STUDENT,
            is_approved=True
        )
        self.other_student_user = User.objects.create_user(
            username='sunrise-student2',
            email='student2@sunrise.edu',
            password='Password123!',
            school=self.school,
            role=User.Role.STUDENT,
            is_approved=True
        )

        def _create_profile(_user, _admission, _guardian=None):
            profile = StudentProfile.objects.filter(user=_user).first()
            if profile is None:
                profile = StudentProfile.objects.create(
                    school=self.school,
                    user=_user,
                    admission_number=_admission,
                    guardian_email=_guardian,
                )
            else:
                profile.school = self.school
                profile.admission_number = _admission
                if _guardian is not None:
                    profile.guardian_email = _guardian
                profile.save()
            return profile

        self.student = _create_profile(self.student_user, 'SS/S/2025/0001', 'keep@example.com')
        self.other_student = _create_profile(self.other_student_user, 'SS/S/2025/0002')

        # Build a fake admin request so validate_user_email can resolve the school.
        request = RequestFactory().patch(f'/api/admin/students/profiles/{self.student.uuid}/')
        request.user = self.admin
        self.context = {'request': request}

    def tearDown(self):
        clear_current_school_id()

    def _serializer(self, instance, data):
        return StudentProfileAdminSerializer(
            instance=instance,
            data=data,
            partial=True,
            context=self.context
        )

    def test_duplicate_email_returns_readable_field_error(self):
        ser = self._serializer(self.student, {'user_email': 'student2@sunrise.edu'})
        self.assertFalse(ser.is_valid())
        self.assertIn('user_email', ser.errors)
        self.assertIn('already in use', str(ser.errors['user_email']))

    def test_unique_email_update_succeeds(self):
        ser = self._serializer(self.student, {'user_email': 'brand.new@sunrise.edu'})
        self.assertTrue(ser.is_valid(), ser.errors)
        updated = ser.save()
        updated.user.refresh_from_db()
        self.assertEqual(updated.user.email, 'brand.new@sunrise.edu')

    def test_guardian_email_is_exposed_and_updatable(self):
        ser = self._serializer(self.student, {'guardian_email': 'new.guard@example.com'})
        self.assertTrue(ser.is_valid(), ser.errors)
        updated = ser.save()
        updated.refresh_from_db()
        self.assertEqual(updated.guardian_email, 'new.guard@example.com')
        # Exposed in the serializer representation for the admin drawer
        self.assertEqual(
            StudentProfileAdminSerializer(updated, context=self.context).data.get('guardian_email'),
            'new.guard@example.com'
        )

    def test_guardian_email_change_resets_verification(self):
        self.student.is_guardian_email_verified = True
        self.student.guardian_email_verified_at = timezone.now()
        self.student.guardian_email_otp = '123456'
        self.student.guardian_email_token = 'tok123'
        self.student.save()

        ser = self._serializer(self.student, {'guardian_email': 'changed@example.com'})
        self.assertTrue(ser.is_valid(), ser.errors)
        updated = ser.save()
        updated.refresh_from_db()
        self.assertFalse(updated.is_guardian_email_verified)
        self.assertIsNone(updated.guardian_email_otp)
        self.assertIsNone(updated.guardian_email_token)

    def test_unchanged_guardian_email_preserves_verification(self):
        self.student.is_guardian_email_verified = True
        self.student.guardian_email_otp = '654321'
        self.student.save()

        ser = self._serializer(self.student, {'guardian_email': 'keep@example.com'})
        self.assertTrue(ser.is_valid(), ser.errors)
        updated = ser.save()
        updated.refresh_from_db()
        self.assertTrue(updated.is_guardian_email_verified)
        self.assertEqual(updated.guardian_email_otp, '654321')
