from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.shortcuts import get_object_or_404
from django.db import transaction as db_transaction
from decimal import Decimal
import json
from .models import StudentLedgerAccount, Transaction
from .serializers import StudentLedgerAccountSerializer, TransactionSerializer
from .paystack import PaystackService
from .engine import TransactionService
from django.conf import settings

class StudentFinanceViewSet(viewsets.ViewSet):
    """
    Dedicated financial endpoints for students.
    Handles ledger visibility and Paystack payment flows.
    """
    permission_classes = [IsAuthenticated]

    def _get_student_ledger(self, user):
        if not hasattr(user, 'student_profile'):
            return None
        return StudentLedgerAccount.objects.filter(student=user.student_profile).first()

    @action(detail=False, methods=['get'], url_path='dashboard')
    def dashboard(self, request):
        """
        Returns student-specific financial overview with filtered billing breakdown.
        """
        from academics.models import AcademicYear
        from .models import FeeStructure
        from django.db.models import Sum, Q, F, Value, DecimalField
        from django.db.models.functions import Coalesce

        ledger = self._get_student_ledger(request.user)
        if not ledger:
            return Response({'detail': 'Institutional Alert: No financial ledger found for your account.'}, status=404)
        
        # 1. Identify Student's Context
        profile = request.user.student_profile
        active_year = AcademicYear.objects.filter(is_active=True).first()
        
        # 2. Identify Authorized Categories (Assigned to Class)
        # Use unfiltered_objects to ensure we don't miss assignments due to context switches
        authorized_categories = []
        if active_year and profile.form:
            authorized_categories = list(FeeStructure.unfiltered_objects.filter(
                academic_year=active_year,
                form=profile.form
            ).values_list('category_id', flat=True))

        # 3. Calculate Category-wise Breakdown
        billing_summary = []
        # Aggregate debts and credits per category
        category_stats = Transaction.objects.filter(
            ledger=ledger
        ).values('category__id', 'category__name').annotate(
            total_debit=Sum(
                F('amount'),
                filter=Q(transaction_type__in=[Transaction.TransactionType.INVOICE, Transaction.TransactionType.REFUND])
            ),
            total_credit=Sum(
                F('amount'),
                filter=Q(transaction_type__in=[Transaction.TransactionType.PAYMENT, Transaction.TransactionType.ADJUSTMENT])
            )
        )

        for stat in category_stats:
            cat_id = stat['category__id']
            debit = stat['total_debit'] or Decimal('0.00')
            credit = stat['total_credit'] or Decimal('0.00')
            outstanding = debit - credit
            
            # Rule: Show a category in the breakdown ONLY if:
            # 1. The student actually owes money (Outstanding > 0)
            # 2. OR it's an authorized category AND it has been billed (Total Debit > 0)
            if outstanding >= 0:
                is_authorized = cat_id in authorized_categories
                has_history = debit > 0 # Was it ever actually invoiced?
                
                if outstanding > 0 or (is_authorized and has_history):
                    billing_summary.append({
                        'id': cat_id,
                        'name': stat['category__name'] or "General/Misc",
                        'outstanding': float(outstanding),
                        'status': 'CLEARED' if outstanding == 0 else 'OUTSTANDING'
                    })

        serializer = StudentLedgerAccountSerializer(ledger)
        # History filter: 
        # 1. Always show payments and adjustments.
        # 2. Show fees ONLY if they have a non-zero amount AND (belong to class structure OR are currently owed).
        history_qs = Transaction.objects.filter(ledger=ledger).filter(
            Q(transaction_type__in=[Transaction.TransactionType.PAYMENT, Transaction.TransactionType.ADJUSTMENT]) |
            (Q(category_id__in=authorized_categories) & ~Q(amount=0)) |
            Q(amount__gt=0)
        ).order_by('-timestamp')[:20]
        
        history_serializer = TransactionSerializer(history_qs, many=True)
        
        return Response({
            'ledger': serializer.data,
            'billing': billing_summary, # The new filtered breakdown
            'history': history_serializer.data,
            'school_name': request.user.school.name,
            'school_logo': request.user.school.logo.url if request.user.school.logo else None,
            'paystack_public_key': settings.PAYSTACK_PUBLIC_KEY
        })

    @action(detail=False, methods=['post'], url_path='pay/initialize')
    def initialize_payment(self, request):
        """
        Calculates inclusive fees and prepares Paystack authorization.
        """
        amount_str = request.data.get('amount')
        if not amount_str:
            return Response({'detail': 'Please specify a payment amount.'}, status=400)
        
        try:
            amount = Decimal(str(amount_str))
            if amount <= 0:
                raise ValueError()
        except:
            return Response({'detail': 'Invalid payment amount detected.'}, status=400)

        ledger = self._get_student_ledger(request.user)
        school = request.user.school
        
        if not settings.PAYSTACK_SECRET_KEY:
            return Response({'detail': 'System Alert: Payment gateway is currently under maintenance.'}, status=400)

        paystack = PaystackService() # Uses global settings key
        
        metadata = {
            "student_id": request.user.id,
            "student_name": request.user.get_full_name(),
            "ledger_id": ledger.id,
            "school_id": school.id,
            "custom_amount": float(amount)
        }
        
        # Determine email for Paystack (Prioritized Hierarchy)
        # 1. User's primary email
        # 2. Guardian's email address
        # 3. Verified system fallback
        email = (request.user.email or "").strip().lower()
        
        if (not email or "@" not in email) and hasattr(request.user, 'student_profile'):
            email = (request.user.student_profile.guardian_email or "").strip().lower()
            
        if not email or "@" not in email:
            # Verified Global Fallback for institutional transactions
            email = "nanayawfreduah@gmail.com"
        
        response = paystack.initialize_transaction(
            email=email,
            amount=amount,
            metadata=metadata
        )

        if response.get('status'):
            # Pass back the fee so the frontend can display it
            fee = paystack.calculate_fee(amount)
            data = response['data']
            data['fee'] = float(fee)
            data['total_payable'] = float(amount + fee)
            data['email'] = email 

            # Record as PENDING attempt for administrative visibility
            TransactionService.process_transaction(
                ledger=ledger,
                amount=amount,
                transaction_type=Transaction.TransactionType.PAYMENT,
                status=Transaction.TransactionStatus.PENDING,
                description=f"Online Payment Initialized | Ref: {data.get('reference')}",
                payment_method=Transaction.PaymentMethod.MOBILE_MONEY,
                reference=data.get('reference'),
                operator=None
            )

            return Response(data)
            
        return Response({'detail': response.get('message', 'Payment initialization failed.')}, status=400)

    @action(detail=False, methods=['post'], url_path='pay/verify')
    def verify_payment(self, request):
        """
        Backend-to-Backend verification of the payment outcome.
        Updates student balance upon confirmation.
        """
        reference = request.data.get('reference')
        if not reference:
            return Response({'detail': 'Transaction reference is missing.'}, status=400)

        paystack = PaystackService() # Uses global settings key
        response = paystack.verify_transaction(reference)
        
        if response.get('status') and response['data']['status'] == 'success':
            data = response['data']
            
            # Idempotency: Prevent double-counting of SUCCESSFUL payments
            if Transaction.objects.filter(reference_number=reference, status=Transaction.TransactionStatus.SUCCESS).exists():
                return Response({'detail': 'Payment already verified and recorded.'}, status=200)

            # Defensive Metadata extraction
            metadata = data.get('metadata')
            if isinstance(metadata, str) and metadata.strip():
                try: metadata = json.loads(metadata)
                except: metadata = {}
            if not isinstance(metadata, dict): metadata = {}
            
            # SECURITY CHECK
            m_student_id = metadata.get('student_id')
            if m_student_id and str(m_student_id) != str(request.user.id):
                return Response({'detail': 'Security Alert: Transaction verification identity mismatch.'}, status=403)
            
            with db_transaction.atomic():
                ledger = self._get_student_ledger(request.user)
                if not ledger:
                    return Response({'detail': 'Institutional Account (Ledger) not found for this profile.'}, status=400)

                # Robust Metadata Extraction:
                raw_amount = metadata.get('base_amount') or metadata.get('custom_amount')
                if raw_amount is None:
                    total_ghs = Decimal(str(data.get('amount', 0))) / 100
                    platform_fee = PaystackService.calculate_fee(total_ghs)
                    base_amount = total_ghs - platform_fee
                else:
                    base_amount = Decimal(str(raw_amount))
                
                # Check for existing PENDING transaction to update it
                tx = Transaction.objects.filter(reference_number=reference, status=Transaction.TransactionStatus.PENDING).first()
                
                if tx:
                    tx.status = Transaction.TransactionStatus.SUCCESS
                    tx.amount = base_amount # Update to exact confirmed amount
                    tx.save()
                    # Apply balance update manually since we aren't using process_transaction for update
                    ledger.balance += base_amount
                    ledger.save()
                else:
                    # Fallback: Create new success transaction if pending wasn't found
                    tx = TransactionService.process_transaction(
                        ledger=ledger,
                        amount=base_amount,
                        transaction_type=Transaction.TransactionType.PAYMENT,
                        status=Transaction.TransactionStatus.SUCCESS,
                        description=f"Online Payment | Reference: {reference}",
                        payment_method=Transaction.PaymentMethod.MOBILE_MONEY,
                        reference=reference,
                        operator=None
                    )

                # Register it in the genesis_root dashboard (Global Audit Log)
                from accounts.security import record_security_event
                record_security_event(
                    event_type='IDENTITY_CHANGE',
                    outcome='SUCCESS',
                    request=request,
                    user=request.user,
                    school=ledger.school,
                    description=f"Genesis Registration: Payment of GH₵ {base_amount} received via Paystack.",
                    metadata={'transaction_id': tx.id, 'reference': reference, 'amount': float(base_amount)}
                )
                
                return Response({
                    'success': True,
                    'transaction': TransactionSerializer(tx).data,
                    'new_balance': float(ledger.balance)
                })

        # --- Failure Recording Path ---
        ledger = self._get_student_ledger(request.user)
        if ledger:
            # Update existing PENDING or create new FAILED
            tx = Transaction.objects.filter(reference_number=reference, status=Transaction.TransactionStatus.PENDING).first()
            if tx:
                tx.status = Transaction.TransactionStatus.FAILED
                tx.save()
            else:
                TransactionService.process_transaction(
                    ledger=ledger,
                    amount=Decimal('0.00'),
                    transaction_type=Transaction.TransactionType.PAYMENT,
                    status=Transaction.TransactionStatus.FAILED,
                    description=f"Failed Payment Attempt | Reference: {reference}",
                    payment_method=Transaction.PaymentMethod.MOBILE_MONEY,
                    reference=reference,
                    operator=None
                )

        return Response({'detail': 'Payment verification rejected by provider.'}, status=400)
