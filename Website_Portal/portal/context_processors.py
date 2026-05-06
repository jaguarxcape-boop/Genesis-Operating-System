from portal.tenant_context import get_current_school

def school_context(request):
    """
    Makes the current school object available in all templates.
    """
    return {
        'current_school': get_current_school()
    }
