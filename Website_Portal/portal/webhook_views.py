import json
import logging

from django.http import JsonResponse, HttpResponse
from django.views import View
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator

from portal.saas_billing import SaaS_BillingEngine

logger = logging.getLogger('portal')


@method_decorator(csrf_exempt, name='dispatch')
class PaystackWebhookView(View):
    """
    Receives Paystack webhooks for Genesis OS SaaS billing.
    This endpoint is CSRF-exempt because Paystack cannot send a CSRF token.
    Security is enforced via HMAC-SHA512 signature verification.
    """
    
    def post(self, request):
        signature = request.headers.get('X-Paystack-Signature', '')
        payload = request.body
        
        if not signature:
            logger.warning("[BILLING WEBHOOK] Received request with no signature header.")
            return HttpResponse(status=400)
        
        try:
            result = SaaS_BillingEngine.process_webhook(payload, signature)
            logger.info(f"[BILLING WEBHOOK] Processed: {result}")
            return JsonResponse(result, status=200)
        except ValueError as e:
            logger.warning(f"[BILLING WEBHOOK] Signature verification failed: {e}")
            return HttpResponse(status=403)
        except Exception as e:
            logger.error(f"[BILLING WEBHOOK] Unexpected error: {e}", exc_info=True)
            return HttpResponse(status=500)
