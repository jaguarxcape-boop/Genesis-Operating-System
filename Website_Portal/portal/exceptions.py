from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework.views import exception_handler
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework import status
from rest_framework.response import Response

def global_exception_handler(exc, context):
    """
    Custom exception handler for Django REST Framework.
    
    1. Translates Django's internal ValidationError (thrown by model.full_clean()) 
       into DRF's ValidationError (which returns a 400 Bad Request).
    2. Ensures our hardened model-level security logic doesn't crash the server with a 500.
    """
    if isinstance(exc, DjangoValidationError):
        # Translate the error dict or list into a DRF-compatible format
        if hasattr(exc, 'message_dict'):
            detail = exc.message_dict
        elif hasattr(exc, 'messages'):
            detail = exc.messages
        else:
            detail = str(exc)
            
        exc = DRFValidationError(detail=detail)

    # Call REST framework's default exception handler to get the standard error response
    response = exception_handler(exc, context)

    # If DRF doesn't know about the exception (Response is None), it means we still have a potential 500
    if response is None:
        import logging
        logger = logging.getLogger('portal')
        logger.error(f"UNHANDLED_EXCEPTION: {str(exc)}", exc_info=True)
        return None

    return response
