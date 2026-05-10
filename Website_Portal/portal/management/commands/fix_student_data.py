from django.core.management.base import BaseCommand
from accounts.models import User, School
from portal.tenant_context import set_genesis_context

class Command(BaseCommand):
    help = 'Fixes student username_handles and hardcoded email domains.'

    def handle(self, *args, **options):
        set_genesis_context(True) # Allow global access
        
        self.stdout.write("Fixing username_handles...")
        users = User.unfiltered_objects.filter(school__isnull=False)
        updated_count = 0
        email_updated_count = 0
        
        for user in users:
            old_handle = user.username_handle
            old_email = user.email
            
            # 1. Fix username_handle
            subdomain = user.school.subdomain
            new_handle = f"{user.username}@{subdomain}"
            
            needs_update = False
            if old_handle != new_handle:
                user.username_handle = new_handle
                needs_update = True
            
            # 2. Fix email domain if it looks like a generated one from stfrancis
            if user.email and ('stfrancis.edu' in user.email):
                # Only update if it's not actually a stfrancis school
                if 'stfrancis' not in subdomain.lower():
                    # Preserve the local part of the email
                    local_part = user.email.split('@')[0]
                    user.email = f"{local_part}@{subdomain}.edu.gh"
                    email_updated_count += 1
                    needs_update = True
            
            if needs_update:
                user.save(update_fields=['username_handle', 'email'])
                updated_count += 1
                
        self.stdout.write(self.style.SUCCESS(f"Successfully updated {updated_count} users ({email_updated_count} emails corrected)."))
