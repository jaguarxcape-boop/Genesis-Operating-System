"""
Management command to reconcile existing database Roles with canonical capabilities
and expand their ManyToMany permissions with the corresponding capability grants.
"""
from django.core.management.base import BaseCommand
from django.contrib.auth.models import Permission
from accounts.models import Role
from portal.permissions_registry import CAPABILITY_REGISTRY, expand_permissions_with_grants


class Command(BaseCommand):
    help = "Reconciles database roles with the canonical capability registry and expands grant bundles."

    def handle(self, *args, **options):
        self.stdout.write(self.style.NOTICE("Auditing and synchronizing database roles with canonical capabilities..."))

        # Pre-fetch all canonical permission instances
        canonical_map = {}
        for code, details in CAPABILITY_REGISTRY.items():
            app_label, codename = code.split('.')
            perm = Permission.objects.filter(content_type__app_label=app_label, codename=codename).first()
            if perm:
                canonical_map[code] = perm

        roles = Role.unfiltered_objects.all()
        if not roles.exists():
            self.stdout.write(self.style.WARNING("No custom roles found in database."))
            return

        synced_count = 0
        for role in roles:
            role_name_lower = role.name.lower()
            current_perms = list(role.permissions.all())
            target_perms = list(current_perms)

            # Reconcile standard roles if they hold legacy permissions
            if 'accountant' in role_name_lower:
                for code in [
                    'finance.manage_collections',
                    'finance.manage_billing',
                    'finance.manage_student_accounts',
                    'finance.manage_accounting_reports',
                    'finance.manage_payroll',
                ]:
                    if code in canonical_map and canonical_map[code] not in target_perms:
                        target_perms.append(canonical_map[code])

            elif 'cashier' in role_name_lower:
                if 'finance.manage_collections' in canonical_map and canonical_map['finance.manage_collections'] not in target_perms:
                    target_perms.append(canonical_map['finance.manage_collections'])

            elif 'bursar' in role_name_lower:
                for code in [
                    'finance.manage_collections',
                    'finance.manage_billing',
                    'finance.manage_student_accounts',
                    'finance.manage_accounting_reports',
                    'finance.manage_payroll',
                    'finance.approve_expenses',
                ]:
                    if code in canonical_map and canonical_map[code] not in target_perms:
                        target_perms.append(canonical_map[code])

            # Expand with grant bundles
            expanded = expand_permissions_with_grants(target_perms)
            
            # Update role permissions
            role.permissions.set(expanded)
            synced_count += 1
            self.stdout.write(
                self.style.SUCCESS(
                    f"[OK] Synced role '{role.name}' (School ID: {role.school_id}): {len(expanded)} total permissions linked."
                )
            )

        self.stdout.write(
            self.style.SUCCESS(f"Successfully synchronized {synced_count} role(s) with canonical capability bundles.")
        )
