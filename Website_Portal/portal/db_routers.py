class PrimaryReplicaRouter:
    """
    A router to control all database operations on models in the application.
    Routes read operations to the read replica and write operations to the primary.
    """

    def db_for_read(self, model, **hints):
        """
        Reads go to a read_replica.
        """
        print(f"[DB ROUTER] 📖 Read routed to 'read_replica' for model: {model._meta.model_name}")
        return 'read_replica'

    def db_for_write(self, model, **hints):
        """
        Writes always go to default.
        """
        print(f"[DB ROUTER] ✍️ Write routed to 'default' (primary) for model: {model._meta.model_name}")
        return 'default'

    def allow_relation(self, obj1, obj2, **hints):
        """
        Relations between objects are allowed if both objects are
        in the primary/replica pool.
        """
        db_set = {'default', 'read_replica'}
        if obj1._state.db in db_set and obj2._state.db in db_set:
            return True
        return None

    def allow_migrate(self, db, app_label, model_name=None, **hints):
        """
        All non-auth models end up in this pool.
        Ensure that migrations only run on the primary database.
        """
        if db == 'read_replica':
            return False
        return True
