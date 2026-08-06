import logging
from decimal import Decimal
from django.db import transaction
from finance_enterprise.posting_models import FinancialEvent, FinancialEventType, FinancialEventStatus, PostingRule
from finance.accounting_engine import JournalPostingService
from finance_enterprise.accounting_models import AccountingPeriod
from datetime import date

logger = logging.getLogger("finance.posting")

class PostingEngine:
    """
    Evaluates FinancialEvents against PostingRules and generates JournalEntries.
    """
    
    @classmethod
    def process_event(cls, event: FinancialEvent, performed_by=None) -> bool:
        """
        Attempts to post a given FinancialEvent.
        Updates the event status to POSTED or FAILED.
        """
        if event.status == FinancialEventStatus.POSTED:
            return True
            
        try:
            with transaction.atomic():
                # Lock event to prevent double processing
                event = FinancialEvent.unfiltered_objects.select_for_update().get(id=event.id)
                if event.status == FinancialEventStatus.POSTED:
                    return True
                
                # Find matching active rule
                rule = PostingRule.objects.filter(
                    school=event.school,
                    event_type=event.event_type,
                    is_active=True
                ).order_by('-priority').first()
                
                if not rule:
                    raise Exception(f"No active posting rule found for event type: {event.event_type}")

                # Find open period
                # We use today's date for posting. In a full system, you might use event payload date.
                event_date = date.today()
                if 'date' in event.payload:
                    try:
                        event_date = date.fromisoformat(event.payload['date'])
                    except ValueError:
                        pass
                        
                period = AccountingPeriod.objects.filter(
                    school=event.school,
                    start_date__lte=event_date,
                    end_date__gte=event_date,
                    status='OPEN'
                ).first()
                
                if not period:
                    # Fallback to any OPEN period if strictly bounded date fails
                    period = AccountingPeriod.objects.filter(school=event.school, status='OPEN').first()
                    if not period:
                        raise Exception("No OPEN accounting period available for posting.")
                        
                # Extract amount from payload
                amount_str = event.payload.get('amount')
                if not amount_str:
                    raise Exception("Payload must contain 'amount' to post.")
                
                try:
                    amount = Decimal(str(amount_str))
                except Exception:
                    raise Exception(f"Invalid amount format in payload: {amount_str}")
                    
                if amount <= 0:
                    event.status = FinancialEventStatus.IGNORED
                    event.error_message = "Amount is zero or less; skipped."
                    event.save(update_fields=['status', 'error_message'])
                    return True
                
                # Build Journal Entry via JournalPostingService
                description = event.payload.get('description', f"Auto-generated entry for {event.event_type}")
                
                # Draft the journal
                journal = JournalPostingService.create_draft_journal(
                    school=event.school,
                    period=period,
                    date=event_date,
                    description=description,
                    reference=event.source_reference,
                    created_by=performed_by
                )
                
                # Add lines based on rule
                JournalPostingService.add_journal_line(
                    journal=journal,
                    account=rule.debit_account,
                    debit=amount,
                    credit=Decimal('0.00'),
                    description=description
                )
                JournalPostingService.add_journal_line(
                    journal=journal,
                    account=rule.credit_account,
                    debit=Decimal('0.00'),
                    credit=amount,
                    description=description
                )
                
                # Post the journal
                JournalPostingService.post_journal(journal.id)
                
                # Update event
                event.journal_entry = journal
                event.status = FinancialEventStatus.POSTED
                event.error_message = ""
                event.save(update_fields=['journal_entry', 'status', 'error_message'])
                
                return True
                
        except Exception as e:
            logger.error(f"Failed to post event {event.id}: {str(e)}")
            # Need to update event status outside the atomic block that failed
            FinancialEvent.unfiltered_objects.filter(id=event.id).update(
                status=FinancialEventStatus.FAILED,
                error_message=str(e)
            )
            return False


class EventDispatcher:
    """
    Central dispatcher called by operational engines to emit financial events.
    Synchronously attempts to post them via PostingEngine.
    """
    
    @classmethod
    def emit(cls, school, event_type: str, source_reference: str, payload: dict, performed_by=None) -> FinancialEvent:
        """
        Creates the event and triggers posting.
        """
        # Ensure idempotent emission (do not create if already exists)
        # Assuming source_reference is unique per event_type per school
        event, created = FinancialEvent.unfiltered_objects.get_or_create(
            school=school,
            event_type=event_type,
            source_reference=source_reference,
            defaults={
                'payload': payload,
                'created_by': performed_by
            }
        )
        
        if created or event.status == FinancialEventStatus.FAILED:
            # Synchronous processing 
            PostingEngine.process_event(event, performed_by=performed_by)
            
        return event
