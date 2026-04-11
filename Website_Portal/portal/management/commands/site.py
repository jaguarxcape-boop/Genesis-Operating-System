from django.contrib.admin import AdminSite
from django.db.models import Count
from portal.models import StudentProfile, TeacherProfile, User, Department, AcademicYear, AcademicTerm

class PortalAdminSite(AdminSite):
    site_header = "St. Francis' Complex School"
    site_title = "School Portal | Admin Dashboard"
    index_title = "Welcome, School Administrator"

    def index(self, request, extra_context=None):
        extra_context = extra_context or {}
        extra_context.update({
            'total_students': StudentProfile.objects.filter(is_active=True).count(),
            'total_teachers': TeacherProfile.objects.filter(is_active=True).count(),
            'active_year': AcademicYear.objects.filter(is_active=True).first(),
            'active_term': AcademicTerm.objects.filter(is_active=True).first(),
        })
        return super().index(request, extra_context)

    def get_app_list(self, request, fill_fields=None):
        app_list = super().get_app_list(request, fill_fields)
        ordering = {
            "AcademicYear": 1, "AcademicTerm": 2, "SchoolForm": 3,
            "Department": 4, "Subject": 5, "User": 6,
            "StudentProfile": 7, "TeacherProfile": 8,
        }
        for app in app_list:
            if app['app_label'] == 'portal':
                app['models'].sort(key=lambda x: ordering.get(x['object_name'], 99))
        return app_list

admin_site = PortalAdminSite(name='portal_admin')
