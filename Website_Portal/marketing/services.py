import secrets
import string
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from django.contrib.auth import get_user_model
from accounts.models import School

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
    def provision_new_tenant(cls, lead, reset_password=False):
        """
        Atomically provisions or retrieves a complete institutional structure.

        Idempotent by design: re-running for a lead whose school already exists
        returns the existing tenant instead of raising, and the administrator
        password is only (re)issued when ``reset_password`` is True or when the
        admin account is created for the first time.
        """
        with transaction.atomic():
            # 1. Resolve the tenant subdomain
            subdomain = lead.subdomain or cls.generate_subdomain(lead.school_name)
            if not lead.subdomain:
                lead.subdomain = subdomain
                lead.save(update_fields=['subdomain'])

            # 2. Get or create the School (the tenant). Existing tenants are
            #    reused so a retry never fails or duplicates the institution.
            school, created_school = School.objects.get_or_create(
                subdomain=subdomain,
                defaults={
                    'name': lead.school_name,
                    'contact_email': lead.admin_email,
                    'phone_number': lead.phone_number,
                    'address': lead.location
                }
            )

            # 3. Get or create the School Administrator
            password = cls.generate_temp_password()
            issued_password = None
            admin_user = (
                User.unfiltered_objects.using('default')
                .filter(username='admin', school=school)
                .first()
            )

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
                issued_password = password
            else:
                admin_user.is_staff = True
                admin_user.is_approved = True
                if reset_password:
                    admin_user.set_password(password)
                    issued_password = password
                admin_user.save()

            # 4. Finalize lead status
            now = timezone.now()
            lead.status = 'APPROVED'
            deploy_msg = (
                f"[Genesis Engine] Verified/Deployed on {now.strftime('%Y-%m-%d')}. "
                f"Subdomain: {subdomain}."
            )
            if deploy_msg not in (lead.notes or ""):
                lead.notes = (lead.notes or "") + f"\n{deploy_msg}"
            lead.save()

            # 5. Notify the Administrator via Brevo (only when a password was issued)
            if issued_password:
                transaction.on_commit(lambda: BrevoMessagingService.send_institutional_welcome(
                    recipient_email=lead.admin_email,
                    school_name=lead.school_name,
                    admin_handle=admin_user.username_handle,
                    password=issued_password,
                    subdomain=subdomain
                ))

            return {
                'school': school,
                'admin_user': admin_user,
                'temp_password': issued_password,
                'subdomain': subdomain,
                'is_new': created_school
            }
