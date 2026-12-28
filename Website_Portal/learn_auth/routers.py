class LearnDatabaseRouter:
    app_label = "learn_auth"

    def db_for_read(self, model, **hints):
        if model._meta.app_label == self.app_label:
            return "learn"
        return None

    def db_for_write(self, model, **hints):
        if model._meta.app_label == self.app_label:
            return "learn"
        return None

    def allow_relation(self, obj1, obj2, **hints):
        if obj1._meta.app_label == self.app_label or obj2._meta.app_label == self.app_label:
            return obj1._meta.app_label == obj2._meta.app_label == self.app_label
        return None

    def allow_migrate(self, db, app_label, model_name=None, **hints):
        if app_label == self.app_label:
            return db == "learn"
        if db == "learn":
            return False
        return None
