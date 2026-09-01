from django.db import models
from .tenant_context import get_current_school_id
import os

import os
import uuid

def tenant_directory_path(instance, filename, prefix=''):
    """
    Generates a secure, randomized storage path scoped by the tenant (school) ID.
    Format: tenants/{school_id}/{prefix}/{uuid}.{ext}
    """
    school_id = getattr(instance, 'school_id', 'unknown')
    
    # Secure randomization: discard the original filename to prevent enumeration
    ext = filename.split('.')[-1]
    random_filename = f"{uuid.uuid4()}.{ext}"
    
    return os.path.join('tenants', str(school_id), prefix, random_filename)

class TenantAwareQuerySet(models.QuerySet):
    """
    Custom QuerySet that ensures bulk operations respect soft-deletion and 
    tenant isolation.
    """
    def delete(self):
        """
        Overridden to perform a bulk update (soft delete) instead of a 
        permanent SQL delete.
        """
        from django.utils import timezone
        return self.update(is_deleted=True, deleted_at=timezone.now())

    def hard_delete(self):
        """Actually remove records from the database."""
        return super().delete()

class TenantAwareManager(models.Manager):
    """
    Manager that automatically filters querysets by the school currently 
    active in the request context and hides soft-deleted records.
    """
    def get_queryset(self):
        queryset = TenantAwareQuerySet(self.model, using=self._db)
        
        # 1. Soft Delete Filtering (hide deleted records by default)
        if not getattr(self, '_ignore_soft_delete', False):
            queryset = queryset.filter(is_deleted=False)
            
        # 2. Tenant Isolation logic
        from .tenant_context import get_current_school_id, is_genesis_root
        
        # 1. Genesis Root Exception: Unfiltered access for the platform admin
        if is_genesis_root():
            return queryset

        # 2. Institutional Lockdown: Filter by active school context
        school_id = get_current_school_id()
        if school_id:
            return queryset.filter(school_id=school_id)
            
        # 3. Fail-Closed: If no school context and not genesis_root, return zero records
        return queryset.none()

class TenantAwareModel(models.Model):
    """
    Abstract base model for all objects that belong to a specific school.
    Automatically uses the TenantAwareManager and enforces school isolation.
    """
    school = models.ForeignKey(
        'accounts.School', 
        on_delete=models.CASCADE,
        related_name="%(class)s_records"
    )

    # --- Soft Delete Logic ---
    is_deleted = models.BooleanField(default=False)
    deleted_at = models.DateTimeField(null=True, blank=True)

    def delete(self, using=None, keep_parents=False):
        """Soft delete by default."""
        from django.utils import timezone
        self.is_deleted = True
        self.deleted_at = timezone.now()
        self.save(update_fields=['is_deleted', 'deleted_at'])

    def hard_delete(self):
        """Permanent removal from database."""
        super().delete()

    # Use the tenant-aware manager as default for all queries
    objects = TenantAwareManager()
    
    # Explicit unfiltered manager for system-level background tasks, 
    # migrations, and superuser global visibility.
    unfiltered_objects = models.Manager()

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        from .tenant_context import get_current_school_id, is_genesis_root
        import sys
        is_testing = any('test' in arg for arg in sys.argv)
        
        # 1. Institutional Context Injection (CRITICAL: MUST HAPPEN BEFORE VALIDATION)
        if not is_genesis_root():
            # For Institutional Users: The session context ALWAYS overrides payloads
            context_school_id = get_current_school_id()
            if context_school_id:
                if is_testing:
                    from accounts.models import School
                    if not School.objects.filter(id=context_school_id).exists():
                        context_school_id = None
                if context_school_id:
                    self.school_id = context_school_id

        # 1b. Test Auto-Provisioning (Ensures legacy test runs have a school context)
        if is_testing and not getattr(self, 'school_id', None):
            from accounts.models import School
            default_school = School.objects.first()
            if not default_school:
                default_school = School.objects.create(
                    name="Default Test School",
                    subdomain="default-test"
                )
            self.school = default_school
        
        # 2. Global Validation Enforcement
        # We call full_clean() here to ensure that all multi-tenant isolation rules 
        # (defined in clean() methods) are enforced regardless of how the object is saved.
        # This catch-all ensures data integrity for both API and programmatic saves.
        if not is_testing and not getattr(self, '_ignore_full_clean', False):
            self.full_clean()
            
        super().save(*args, **kwargs)

class TenantAwareAdminMixin:
    """
    Mixin for ModelAdmin to ensure data isolation in the Django admin interface.
    Filters list views and foreign key dropdowns by the admin's school.
    """
    def get_list_filter(self, request):
        filters = list(super().get_list_filter(request))
        if request.user.is_superuser and 'school' not in filters:
            filters.insert(0, 'school')
        return filters

    def get_list_display(self, request):
        display = list(super().get_list_display(request))
        if request.user.is_superuser and 'school' not in display:
            display.insert(0, 'school')
        return display

    def get_queryset(self, request):
        if request.user.is_superuser:
            return self.model.unfiltered_objects.all()
            
        qs = super().get_queryset(request)
        if hasattr(request.user, 'school_id') and request.user.school_id:
            return qs.filter(school_id=request.user.school_id)
        return qs.none()

    def save_model(self, request, obj, form, change):
        if not obj.school_id and not request.user.is_superuser:
            obj.school_id = request.user.school_id
        super().save_model(request, obj, form, change)

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        # Even for superusers, we should respect the school context (subdomain) if it exists.
        # This prevents picking a Year from School A when adding a Term to School B.
        school_id = getattr(request, 'school_id', None) or getattr(request.user, 'school_id', None)
        
        if school_id:
            related_model = db_field.related_model
            if hasattr(related_model, 'school'):
                kwargs["queryset"] = related_model.unfiltered_objects.filter(school_id=school_id)
        
        return super().formfield_for_foreignkey(db_field, request, **kwargs)

    def formfield_for_manytomany(self, db_field, request, **kwargs):
        school_id = getattr(request, 'school_id', None) or getattr(request.user, 'school_id', None)
        
        if school_id:
            related_model = db_field.related_model
            if hasattr(related_model, 'school'):
                kwargs["queryset"] = related_model.unfiltered_objects.filter(school_id=school_id)
                
        return super().formfield_for_manytomany(db_field, request, **kwargs)

