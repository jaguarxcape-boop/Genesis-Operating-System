import secrets
import string
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from django.contrib.auth import get_user_model
from accounts.models import School
from academics.models import AcademicYear, AcademicTerm
from portal.services.messaging import BrevoMessagingService

User = get_user_model()

class GenesisSeedingService:
    """
    Service layer for provisioning new institutional tenants (Schools) 
    from approved marketing leads.
    """
    
    @staticmethod
    def generate_subdomain(school_name):
        """Generates a clean, unique subdomain from a school name."""
        base_slug = slugify(school_name)[:90]
        subdomain = base_slug
        counter = 1
        
        while School.objects.filter(subdomain=subdomain).exists():
            subdomain = f"{base_slug}-{counter}"
            counter += 1
            
        return subdomain

    @staticmethod
    def generate_temp_password(length=12):
        """Generates a secure temporary password."""
        alphabet = string.ascii_letters + string.digits + "!@#$%^&*"
        return ''.join(secrets.choice(alphabet) for i in range(length))

    @classmethod
    def provision_new_tenant(cls, lead):
        """
        Atomsically provisions or retrieves a complete institutional structure.
        This method is idempotent: it can be safely re-run multiple times.
        """
        with transaction.atomic():
            # 1. Get or Create the School (The Tenant)
            # Prioritize the designated subdomain from the lead
            subdomain = lead.subdomain or cls.generate_subdomain(lead.school_name)
            
            # If we generated it now, save it back to the lead for transparency
            if not lead.subdomain:
                lead.subdomain = subdomain
                lead.save()
            
            school, created_school = School.objects.update_or_create(
                subdomain=subdomain,
                defaults={
                    'name': lead.school_name,
                    'contact_email': lead.admin_email,
                    'phone_number': lead.phone_number,
                    'address': lead.location
                }
            )
            
            # 2. Get or Create the School Administrator
            # Note: password is only generated/updated if we create the user from scratch
            # or if we explicitly decide to reset it. 
            password = cls.generate_temp_password()
            admin_user = User.unfiltered_objects.filter(username='admin', school=school).first()
            
            if not admin_user:
                handle = f"admin@{subdomain}"
                admin_user = User.objects.create_user(
                    username_handle=handle,
                    username='admin',
                    email=lead.admin_email,
                    password=password,
                    school=school,
                    role=User.Role.ADMIN,
                    is_staff=True,
                    is_approved=True,
                    first_name="Institutional",
                    last_name="Administrator"
                )
            else:
                # If they already exist, we just ensure they are approved/staff
                admin_user.is_staff = True
                admin_user.is_approved = True
                admin_user.save()
                password = "[ENCRYPTED / UNCHANGED]"
            
            # 3. Seed the Academic Cycle
            now = timezone.now()
            current_year = now.year
            year_label = f"{current_year}/{current_year + 1}" if now.month >= 8 else f"{current_year - 1}/{current_year}"
            
            academic_year, _ = AcademicYear.unfiltered_objects.get_or_create(
                school=school,
                year=year_label,
                defaults={
                    'starts_at': now.date(),
                    'year_status': AcademicYear.AcademicYearStatus.ACTIVE,
                    'is_active': True
                }
            )
            
            AcademicTerm.unfiltered_objects.get_or_create(
                school=school,
                year=academic_year,
                term=AcademicTerm.AcademicTermChoices.FIRST_TERM,
                defaults={
                    'term_status': AcademicTerm.AcademicTermStatus.ACTIVE,
                    'starts_on': now.date(),
                    'is_active': True
                }
            )
            
            # 4. Finalize lead status
            lead.status = 'APPROVED'
            deploy_msg = f"[Genesis Engine] Verified/Deployed on {now.strftime('%Y-%m-%d')}. Subdomain: {subdomain}."
            if deploy_msg not in (lead.notes or ""):
                lead.notes = (lead.notes or "") + f"\n{deploy_msg}"
            lead.save()
            # 5. Notify the Administrator via Brevo
            BrevoMessagingService.send_institutional_welcome(
                recipient_email=lead.admin_email,
                school_name=lead.school_name,
                admin_handle=admin_user.username_handle,
                password=password,
                subdomain=subdomain
            )
            
            return {
                'school': school,
                'admin_user': admin_user,
                'temp_password': password,
                'subdomain': subdomain,
                'is_new': created_school
            }
