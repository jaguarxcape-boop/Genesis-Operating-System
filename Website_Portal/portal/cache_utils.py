from .tenant_context import get_current_school_id

def tenant_aware_key_function(key, key_prefix, version):
    """
    Constructs a cache key that is prefixed by the currently active school ID.
    This prevents data collisions and cache leakage between different institutions.
    
    Format: school:{school_id}:{prefix}:{version}:{key}
    """
    school_id = get_current_school_id()
    # Default to 'global' if no tenant context is set
    tenant_prefix = f"school:{school_id}" if school_id else "global"
    
    return f"{tenant_prefix}:{key_prefix}:{version}:{key}"
