from rest_framework import viewsets, permissions, status
from rest_framework.response import Response
from rest_framework.decorators import action, api_view, permission_classes, throttle_classes
from rest_framework.views import APIView
from rest_framework.throttling import UserRateThrottle
from django.core.exceptions import ValidationError, PermissionDenied as DjangoPermissionDenied
from rest_framework.exceptions import PermissionDenied
from accounts.models import School

from finance.gateway_models import PaymentGateway, PaymentTransaction, Settlement, WebhookLog
from finance.gateway_engine import PaymentPlatformService
from finance.security import (
    SensitiveActionToken,
    FinanceSecurityEvent,
    log_security_event,
)

import logging
import requests
logger = logging.getLogger('finance')

from rest_framework import serializers


class SensitiveActionThrottle(UserRateThrottle):
    """Limits sensitive finance settings changes to 5 per minute per user."""
    scope = 'finance_sensitive_action'


class OnlinePaymentThrottle(UserRateThrottle):
    """Limits individual users to 10 payment initialisations or verifications per hour."""
    scope = 'online_payment'


def require_action_token(action):
    """
    Decorator that requires a valid X-Action-Token header for sensitive endpoints.
    """
    def decorator(view_func):
        def wrapper(request, *args, **kwargs):
            token = request.headers.get("X-Action-Token", "")
            if not SensitiveActionToken.validate(token, request.user, action):
                log_security_event(
                    request,
                    FinanceSecurityEvent.EventType.SENSITIVE_ACTION_DENIED,
                    description=f"Missing or invalid action token for {action}",
                    metadata={"action": action},
                )
                return Response(
                    {"error": "Re-authentication required. Please verify your password."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            return view_func(request, *args, **kwargs)
        return wrapper
    return decorator

class PaymentGatewaySerializer(serializers.ModelSerializer):
    config = serializers.JSONField(write_only=True, required=False)
    has_config = serializers.SerializerMethodField()

    class Meta:
        model = PaymentGateway
        fields = ['id', 'provider', 'is_active', 'is_default', 'config', 'has_config', 'created_at', 'updated_at']
        read_only_fields = ['created_at', 'updated_at']

    def get_has_config(self, obj):
        return bool(obj._encrypted_config)

    def create(self, validated_data):
        config = validated_data.pop('config', {})
        validated_data['school'] = self.context['request'].user.school
        instance = super().create(validated_data)
        if config:
            instance.set_config(config)
            instance.save()
        return instance

    def update(self, instance, validated_data):
        config = validated_data.pop('config', None)
        instance = super().update(instance, validated_data)
        if config is not None:
            instance.set_config(config)
            instance.save()
        return instance


class PaymentTransactionSerializer(serializers.ModelSerializer):
    gateway_name = serializers.CharField(source='gateway.get_provider_display', read_only=True)
    paid_by_name = serializers.CharField(source='paid_by.get_full_name', read_only=True)
    
    class Meta:
        model = PaymentTransaction
        fields = '__all__'


class SettlementSerializer(serializers.ModelSerializer):
    class Meta:
        model = Settlement
        fields = '__all__'


class WebhookLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = WebhookLog
        fields = '__all__'


class PaymentGatewayViewSet(viewsets.ModelViewSet):
    """
    Manage payment gateways for the tenant.
    """
    serializer_class = PaymentGatewaySerializer
    permission_classes = [permissions.IsAuthenticated]

    def check_permissions(self, request):
        super().check_permissions(request)
        if getattr(request.user, 'role', None) != 'ADMIN' and not request.user.has_perm('finance.manage_finance_settings'):
            self.permission_denied(request, message="You do not have permission to manage payment gateways.")

    def get_queryset(self):
        return PaymentGateway.objects.filter(school=self.request.user.school).order_by('provider')

    @action(detail=False, methods=['get', 'patch'])
    @throttle_classes([SensitiveActionThrottle])
    def paystack(self, request):
        gateway, created = PaymentGateway.objects.get_or_create(
            school=request.user.school, provider=PaymentGateway.Provider.PAYSTACK
        )
        if request.method == 'GET':
            config = gateway.get_config()
            return Response({
                'is_active': gateway.is_active,
                'public_key': config.get('public_key', ''),
                'has_secret_key': bool(config.get('secret_key'))
            })
        elif request.method == 'PATCH':
            # Require re-authentication token for any modification.
            token = request.headers.get("X-Action-Token", "")
            if not SensitiveActionToken.validate(token, request.user, "paystack"):
                log_security_event(
                    request,
                    FinanceSecurityEvent.EventType.SENSITIVE_ACTION_DENIED,
                    description="Missing or invalid action token for Paystack update",
                    metadata={"action": "paystack"},
                )
                return Response(
                    {"error": "Re-authentication required. Please verify your password."},
                    status=status.HTTP_403_FORBIDDEN,
                )

            data = request.data
            is_active = data.get('is_active')
            old_config = gateway.get_config()

            config = old_config.copy()
            if 'public_key' in data:
                config['public_key'] = data['public_key']
            if 'secret_key' in data:
                config['secret_key'] = data['secret_key']

            if 'public_key' in data or 'secret_key' in data:
                gateway.set_config(config)

            if is_active is not None:
                if is_active:
                    if not config.get('public_key') or not config.get('secret_key'):
                        return Response({'error': 'Both Public Key and Secret Key are required to activate the gateway.'}, status=status.HTTP_400_BAD_REQUEST)
                    gateway.is_active = True
                    gateway.is_default = True

                    from finance.settings_model import FinanceSettings
                    f_settings = FinanceSettings.get_for_school(request.user.school)
                    if not f_settings.enable_online_payments:
                        f_settings.enable_online_payments = True
                        f_settings.save(update_fields=['enable_online_payments'])
                else:
                    gateway.is_active = False

            gateway.save()

            log_security_event(
                request,
                FinanceSecurityEvent.EventType.PAYSTACK_KEY_UPDATED,
                description="Paystack gateway configuration updated",
                metadata={
                    "public_key_changed": data.get('public_key') != old_config.get('public_key'),
                    "secret_key_changed": bool(data.get('secret_key')),
                    "is_active": gateway.is_active,
                },
            )

            return Response({
                'status': 'updated',
                'is_active': gateway.is_active,
                'public_key': config.get('public_key', ''),
                'has_secret_key': bool(config.get('secret_key')),
            })

    @action(detail=False, methods=['post'])
    def verify_paystack(self, request):
        secret_key = request.data.get('secret_key')
        if not secret_key:
            return Response({"valid": False, "error": "Secret key is required for verification."}, status=status.HTTP_400_BAD_REQUEST)
            
        try:
            # We use an authenticated endpoint (/transaction) to verify the secret key.
            res = requests.get('https://api.paystack.co/transaction', headers={"Authorization": f"Bearer {secret_key}"}, timeout=10)
            if res.status_code == 200:
                return Response({"valid": True})
            else:
                return Response({"valid": False, "error": "Invalid Paystack Secret Key. Verification failed."}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response({"valid": False, "error": f"Verification failed: {str(e)}"}, status=status.HTTP_400_BAD_REQUEST)


class PaymentTransactionViewSet(viewsets.ReadOnlyModelViewSet):
    """
    View online payment transactions and allow manual verification.
    """
    serializer_class = PaymentTransactionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def check_permissions(self, request):
        super().check_permissions(request)
        if getattr(request.user, 'role', None) != 'STUDENT':
            if not request.user.has_perm('finance.view_payment_transactions'):
                self.permission_denied(request, message="You do not have permission to view payment transactions.")

    def get_queryset(self):
        qs = PaymentTransaction.objects.filter(school=self.request.user.school).order_by('-created_at')
        if getattr(self.request.user, 'role', None) == 'STUDENT':
            qs = qs.filter(paid_by=self.request.user)
        return qs

    @action(detail=True, methods=['post'])
    def verify(self, request, pk=None):
        tx = self.get_object()
        try:
            # get_object() already scopes by school via get_queryset(),
            # so we only need to pass school for the cross-tenant guard.
            user_kwarg = request.user if getattr(request.user, 'role', None) == 'STUDENT' else None
            PaymentPlatformService.verify_and_process(
                tx.reference,
                school=request.user.school,
                user=user_kwarg
            )
            tx.refresh_from_db()
            return Response(self.get_serializer(tx).data)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


class SettlementViewSet(viewsets.ReadOnlyModelViewSet):
    """
    View settlement reports.
    """
    serializer_class = SettlementSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Settlement.objects.filter(school=self.request.user.school).order_by('-settlement_date')


class WebhookLogViewSet(viewsets.ReadOnlyModelViewSet):
    """
    View webhook logs for audit purposes.
    """
    serializer_class = WebhookLogSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return WebhookLog.objects.filter(school=self.request.user.school).order_by('-created_at')


class OnlinePaymentInitializationAPIView(APIView):
    """
    Called by the Ward Portal to generate a checkout URL/reference.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [OnlinePaymentThrottle]

    def post(self, request):
        if not getattr(request.user, 'school', None):
            return Response(
                {"detail": "No school context associated with this user account."},
                status=status.HTTP_403_FORBIDDEN
            )

        charge_ids = request.data.get('charge_ids', [])
        amount = request.data.get('amount')  # Optional: validated server-side

        if not charge_ids:
            return Response({"error": "charge_ids is required."}, status=status.HTTP_400_BAD_REQUEST)

        if not isinstance(charge_ids, list):
            return Response({"error": "charge_ids must be a list."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            init_res = PaymentPlatformService.initialize_online_payment(
                school=request.user.school,
                user=request.user,
                charge_ids=charge_ids,
                amount=amount  # May be None; engine handles both cases
            )
            return Response(init_res, status=status.HTTP_201_CREATED)
        except (PermissionDenied, DjangoPermissionDenied) as e:
            return Response({"detail": str(e)}, status=status.HTTP_403_FORBIDDEN)
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


class OnlinePaymentVerificationAPIView(APIView):
    """
    Called by the frontend explicitly after a successful Inline Paystack flow.
    Acts as a fallback to webhooks (or primary in localhost dev).

    Security: transaction lookup is scoped to the calling user's school AND
    the user who initiated the transaction, preventing cross-user verification.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [OnlinePaymentThrottle]

    def post(self, request):
        reference = request.data.get('reference')
        if not reference:
            return Response({"error": "Reference is required."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            tx = PaymentPlatformService.verify_and_process(
                reference,
                school=request.user.school,
                user=request.user,
            )
            return Response({"status": "verified", "transaction_status": tx.status})
        except ValidationError as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            logger.exception(
                "Payment verification failed for reference %s (user=%s)",
                reference, request.user.id
            )
            return Response(
                {"error": "Payment verification failed. Please contact support if this persists."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class WebhookAPIView(APIView):
    """
    Unauthenticated endpoint to receive provider webhooks.
    Relies on HMAC signatures for authenticity — validated inside the engine.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request, provider_code, subdomain):
        valid_providers = {c for c, _ in PaymentGateway.Provider.choices}
        if provider_code not in valid_providers:
            return Response({"error": "Unknown provider."}, status=status.HTTP_400_BAD_REQUEST)

        # Capture raw body BEFORE accessing request.data so that HMAC computation
        # uses the exact bytes Paystack signed.
        raw_body = request.body

        try:
            school = School.objects.get(subdomain=subdomain)
        except School.DoesNotExist:
            return Response({"error": "School not found"}, status=status.HTTP_404_NOT_FOUND)

        # Extract provider signature from the appropriate header
        signature = ''
        if provider_code == PaymentGateway.Provider.PAYSTACK:
            signature = request.headers.get('X-Paystack-Signature', '')
        elif provider_code == PaymentGateway.Provider.HUBTEL:
            signature = request.headers.get('X-Hubtel-Signature', '')
        elif provider_code == PaymentGateway.Provider.GENESIS_MANAGED:
            signature = request.headers.get('X-Genesis-Signature', '')

        payload = request.data

        try:
            result = PaymentPlatformService.process_webhook(
                school, provider_code, payload, signature, raw_body
            )
            return Response({"status": result})
        except ValidationError as e:
            # Signature failure or business logic error — reject explicitly
            logger.warning(
                "Webhook rejected for school=%s provider=%s: %s",
                subdomain, provider_code, e
            )
            return Response({"error": str(e)}, status=status.HTTP_401_UNAUTHORIZED)
        except Exception as e:
            # Unexpected error: return 200 to prevent provider retries for our own bugs,
            # but log the full exception for investigation.
            logger.exception(
                "Unhandled webhook error for school=%s provider=%s",
                subdomain, provider_code
            )
            return Response({"error": "Internal processing error."}, status=status.HTTP_200_OK)
