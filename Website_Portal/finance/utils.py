def get_school_from_request(request):
    """
    Extracts the school context from the request.
    This is used by finance API views to ensure multi-tenancy isolation.
    """
    school = getattr(request, "school", None) or getattr(getattr(request, "user", None), "school", None)
    if not school:
        school_id = getattr(request, "school_id", None) or getattr(getattr(request, "user", None), "school_id", None)
        if school_id:
            from accounts.models import School
            school = School.objects.filter(id=school_id).first()
    return school
