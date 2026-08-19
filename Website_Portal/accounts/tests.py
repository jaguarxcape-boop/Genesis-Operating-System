from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from .models import Role, School, User
from .serializers import TenantTokenObtainPairSerializer


class TenantTokenObtainPairSerializerTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(
            name='St Francis Complex School',
            subdomain='st-francis-complex-school',
        )

    def test_unapproved_user_cannot_obtain_tokens(self):
        user = User.objects.create_user(
            username='teacher1',
            password='testpass123',
            school=self.school,
            role=User.Role.STAFF,
            first_name='Freeman',
            last_name='Nti',
            is_approved=False,
        )

        response = self.client.post(
            reverse('token_obtain_pair'),
            {
                'username': user.username_handle,
                'password': 'testpass123',
            },
            format='json',
        )

        self.assertEqual(response.status_code, 401)
        self.assertIn('detail', response.data)
        self.assertIn('pending approval', str(response.data['detail']).lower())

    def test_approved_user_can_obtain_tokens(self):
        user = User.objects.create_user(
            username='teacher2',
            password='testpass123',
            school=self.school,
            role=User.Role.STAFF,
            first_name='Akosua',
            last_name='Mensah',
            is_approved=True,
        )

        serializer = TenantTokenObtainPairSerializer(
            data={
                'username': user.username_handle,
                'password': 'testpass123',
            }
        )

        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertIn('access', serializer.validated_data)
        self.assertIn('refresh', serializer.validated_data)


@override_settings(ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"], DEBUG=True)
class AccountManagementAuthorizationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.school_a = School.objects.create(
            name='St Francis Complex School',
            subdomain='st-francis-complex-school',
        )
        self.school_b = School.objects.create(
            name='Holy Child Academy',
            subdomain='holy-child-academy',
        )
        self.admin_user = User.objects.create_user(
            username='school.admin',
            email='school.admin@stfrancis.test',
            password='AdminPass123!',
            school=self.school_a,
            role=User.Role.ADMIN,
            first_name='School',
            last_name='Admin',
            is_approved=True,
        )
        self.student_user = User.objects.create_user(
            username='school.student',
            email='school.student@stfrancis.test',
            password='StudentPass123!',
            school=self.school_a,
            role=User.Role.STUDENT,
            first_name='School',
            last_name='Student',
            is_approved=True,
        )
        self.teacher_user = User.objects.create_user(
            username='school.teacher',
            email='school.teacher@stfrancis.test',
            password='OrigPass123!',
            school=self.school_a,
            role=User.Role.STAFF,
            first_name='School',
            last_name='Teacher',
            is_approved=True,
        )
        self.other_school_teacher = User.objects.create_user(
            username='other.teacher',
            email='other.teacher@holychild.test',
            password='OtherPass123!',
            school=self.school_b,
            role=User.Role.STAFF,
            first_name='Other',
            last_name='Teacher',
            is_approved=True,
        )
        self.pending_user = User.objects.create_user(
            username='pending.parent',
            email='pending.parent@stfrancis.test',
            password='PendingPass123!',
            school=self.school_a,
            role=User.Role.PARENT,
            first_name='Pending',
            last_name='Parent',
            is_approved=False,
        )

    def authenticate(self, user, school=None):
        self.client.force_authenticate(user=user)
        school_id = school.id if school else getattr(user, 'school_id', None)
        if school_id:
            self.client.credentials(HTTP_X_SCHOOL_ID=str(school_id))
        else:
            self.client.credentials()

    def test_public_accounts_namespace_only_exposes_tenant_config(self):
        self.authenticate(self.admin_user)

        response = self.client.get('/api/accounts/users/')
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()['error'], 'API endpoint not found')

        response = self.client.get(
            '/api/accounts/tenants/config/',
            {'subdomain': self.school_a.subdomain},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['subdomain'], self.school_a.subdomain)

    def test_non_admin_cannot_list_users(self):
        self.authenticate(self.student_user)

        response = self.client.get('/api/admin/accounts/users/')

        self.assertEqual(response.status_code, 403)

    def test_non_admin_cannot_patch_teacher_password(self):
        self.authenticate(self.student_user)

        response = self.client.patch(
            f'/api/admin/accounts/users/{self.teacher_user.uuid}/',
            {'password': 'HackedPass123!'},
            format='json',
        )

        self.assertEqual(response.status_code, 403)
        self.teacher_user.refresh_from_db()
        self.assertTrue(self.teacher_user.check_password('OrigPass123!'))

    def test_non_admin_cannot_create_admin_user(self):
        self.authenticate(self.student_user)

        response = self.client.post(
            '/api/admin/accounts/users/',
            {
                'username': 'rogue.admin',
                'email': 'rogue.admin@stfrancis.test',
                'first_name': 'Rogue',
                'last_name': 'Admin',
                'role': User.Role.ADMIN,
                'is_approved': True,
                'password': 'RoguePass123!',
            },
            format='json',
        )

        self.assertEqual(response.status_code, 403)
        self.assertFalse(
            User.unfiltered_objects.filter(
                username='rogue.admin',
                school=self.school_a,
            ).exists()
        )

    def test_non_admin_cannot_view_or_approve_pending_users(self):
        self.authenticate(self.student_user)

        pending_response = self.client.get('/api/admin/accounts/users/pending/')
        approve_response = self.client.post(
            f'/api/admin/accounts/users/{self.pending_user.uuid}/approve/'
        )

        self.assertEqual(pending_response.status_code, 403)
        self.assertEqual(approve_response.status_code, 403)
        self.pending_user.refresh_from_db()
        self.assertFalse(self.pending_user.is_approved)

    def test_school_admin_can_approve_all_pending_users(self):
        self.authenticate(self.admin_user)
        User.objects.create_user(
            username='pending.student2',
            email='pending.student2@stfrancis.test',
            password='PendingPass123!',
            school=self.school_a,
            role=User.Role.STUDENT,
            first_name='Pending2',
            last_name='Student2',
            is_approved=False,
        )
        response = self.client.post('/api/admin/accounts/users/approve-all/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['count'], 2)
        self.pending_user.refresh_from_db()
        self.assertTrue(self.pending_user.is_approved)

    def test_school_admin_cannot_edit_user_from_another_school(self):
        self.authenticate(self.admin_user)

        response = self.client.patch(
            f'/api/admin/accounts/users/{self.other_school_teacher.uuid}/',
            {'first_name': 'Changed'},
            format='json',
        )

        self.assertEqual(response.status_code, 404)
        self.other_school_teacher.refresh_from_db()
        self.assertEqual(self.other_school_teacher.first_name, 'Other')

    def test_school_admin_cannot_reassign_user_to_another_school(self):
        self.authenticate(self.admin_user)

        response = self.client.patch(
            f'/api/admin/accounts/users/{self.teacher_user.uuid}/',
            {'school': self.school_b.id},
            format='json',
        )

        self.assertEqual(response.status_code, 200)
        self.teacher_user.refresh_from_db()
        self.assertEqual(self.teacher_user.school_id, self.school_a.id)

    def test_role_creation_is_for_current_tenant_only(self):
        self.authenticate(self.admin_user)

        response = self.client.post(
            '/api/admin/accounts/roles/',
            {
                'name': 'Finance Lead',
                'slug': 'finance-lead',
                'description': 'Handles school finance workflows.',
                'school': self.school_b.id,
            },
            format='json',
        )

        self.assertEqual(response.status_code, 201)
        role = Role.unfiltered_objects.get(slug='finance-lead')
        self.assertEqual(role.school_id, self.school_a.id)

    def test_role_assignment_rejects_roles_from_other_tenants(self):
        self.authenticate(self.admin_user)
        other_role = Role.unfiltered_objects.create(
            school=self.school_b,
            name='Other School Role',
            slug='other-school-role',
        )

        response = self.client.patch(
            f'/api/admin/accounts/users/{self.teacher_user.uuid}/',
            {'roles': [other_role.id]},
            format='json',
        )

        self.assertEqual(response.status_code, 400)
        self.teacher_user.refresh_from_db()
        self.assertFalse(self.teacher_user.roles.exists())

    def test_school_admin_can_create_accountant_user_with_profile(self):
        self.authenticate(self.admin_user)
        
        response = self.client.post(
            '/api/admin/accounts/users/',
            {
                'username': 'school.accountant',
                'email': 'accountant@stfrancis.test',
                'first_name': 'Afi',
                'last_name': 'Mensah',
                'role': User.Role.STAFF,
                'is_approved': True,
                'password': 'AccountantPass123!',
                'school': self.school_a.id,
                'profile_data': {
                    'qualification': 'DEGREE',
                    'designation': 'ADMIN_STAFF'
                }
            },
            format='json',
        )

        if response.status_code != 201:
            print("TEST FAILURE RESPONSE DATA:", response.data)
        self.assertEqual(response.status_code, 201)
        accountant_user = User.unfiltered_objects.get(
            username='school.accountant',
            school=self.school_a
        )
        self.assertEqual(accountant_user.role, User.Role.STAFF)
        
        # Verify StaffProfile is auto-provisioned with ADMIN_STAFF designation
        from staff.models import StaffProfile
        profile = StaffProfile.unfiltered_objects.get(user=accountant_user)
        self.assertEqual(profile.designation, StaffProfile.Designation.ADMIN_STAFF)
        self.assertEqual(profile.qualification, 'DEGREE')
        self.assertEqual(profile.specialization, 'OTHER')


