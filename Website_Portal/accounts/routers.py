class AuditLogRouter:
    """
    A router to control all database operations on models in the
    SecurityAuditLog.
    """
    route_app_labels = {'accounts'}

    def db_for_read(self, model, **hints):
        if model.__name__ == 'SecurityAuditLog':
            return 'audit_logs'
        return None

    def db_for_write(self, model, **hints):
        if model.__name__ == 'SecurityAuditLog':
            return 'audit_logs'
        return None

    def allow_relation(self, obj1, obj2, **hints):
        # Explicitly allow in-memory relations for the audit log across databases
        # (even though SQL JOINs are not allowed, this lets us assign instances like log.user = user)
        if obj1._meta.model_name == 'securityauditlog' or obj2._meta.model_name == 'securityauditlog':
            return True
        return None

    def allow_migrate(self, db, app_label, model_name=None, **hints):
        if model_name == 'securityauditlog':
            return db == 'audit_logs'
        
        if db == 'audit_logs':
            # Ensure no other models migrate to audit_logs
            return False
            
        return None
