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
        from django.conf import settings
        
        logger = logging.getLogger('portal')
        exc_str = str(exc)
        logger.error(f"UNHANDLED_EXCEPTION: {exc_str}", exc_info=True)
        
        # Institutional Error Mapping
        # Maps technical exceptions to user-friendly institutional codes and messages
        error_code = "INTERNAL_ERROR"
        message = "An unexpected institutional error occurred."
        
        # Detection logic for common infrastructure failures
        if "cloudinary" in exc_str.lower() or "connection" in exc_str.lower():
            error_code = "UPLINK_FAILURE"
            message = "Institutional uplink to cloud services failed. Please check your network connection."
        elif "timeout" in exc_str.lower():
            error_code = "OPERATION_TIMEOUT"
            message = "The requested institutional operation timed out."
        elif "permission" in exc_str.lower() or "not authorized" in exc_str.lower():
            error_code = "SECURITY_CLEARANCE_DENIED"
            message = "You do not have the required security clearance for this operation."

        detail = message
        technical_details = exc_str if settings.DEBUG else None
            
        return Response(
            {
                "status": "error",
                "code": error_code,
                "message": message,
                "technical_details": technical_details
            },
            status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )

    return response
