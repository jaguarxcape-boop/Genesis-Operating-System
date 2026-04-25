import contextvars

# ContextVar is the modern standard for request-scoped context in Python 3.7+
# It is safe for both synchronous and asynchronous (async/await) execution.
_school_id_var = contextvars.ContextVar('school_id', default=None)
_is_genesis_var = contextvars.ContextVar('is_genesis_root', default=False)

def set_current_school_id(school_id):
    """Sets the school context for the current request cycle."""
    _school_id_var.set(school_id)

def get_current_school_id():
    """Retrieves the school context for the current request cycle."""
    return _school_id_var.get()

def set_genesis_context(is_genesis=True):
    """Sets the global administrative context."""
    _is_genesis_var.set(is_genesis)

def is_genesis_root():
    """Checks if the current context is for a global platform admin."""
    return _is_genesis_var.get()

def get_current_school():
    """Retrieves the full School object for the current request cycle."""
    school_id = get_current_school_id()
    if not school_id:
        return None
    from accounts.models import School
    return School.objects.filter(id=school_id).first()

def clear_current_school_id():
    """Resets the school context."""
    _school_id_var.set(None)
    _is_genesis_var.set(False)
