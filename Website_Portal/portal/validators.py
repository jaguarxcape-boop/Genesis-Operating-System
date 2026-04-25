from django.core.exceptions import ValidationError

def validate_file_size(value):
    """
    Validator to ensure file size does not exceed 2MB.
    """
    limit = 2 * 1024 * 1024  # 2MB
    if value.size > limit:
        raise ValidationError('File size should not exceed 2MB.')
