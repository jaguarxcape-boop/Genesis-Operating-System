import csv
import hashlib
from decimal import Decimal, InvalidOperation
from datetime import datetime
from django.db import transaction
from django.core.exceptions import ValidationError

from finance.bank_models import BankAccount, BankStatement, BankTransaction, ReconciliationSession, ReconciliationEntry
from finance.accounting_models import JournalLine

class BankImportService:
    @staticmethod
    def parse_amount(amount_str):
        # Remove commas and handle parentheses for negative numbers if necessary
        clean_str = amount_str.replace(',', '').strip()
        if not clean_str:
            return Decimal('0.00')
        if clean_str.startswith('(') and clean_str.endswith(')'):
            clean_str = f"-{clean_str[1:-1]}"
        try:
            return Decimal(clean_str)
        except InvalidOperation:
            return Decimal('0.00')

    @staticmethod
    def parse_date(date_str):
        # Assuming YYYY-MM-DD or MM/DD/YYYY
        date_str = date_str.strip()
        for fmt in ('%Y-%m-%d', '%m/%d/%Y', '%d/%m/%Y', '%d-%m-%Y'):
            try:
                return datetime.strptime(date_str, fmt).date()
            except ValueError:
                continue
        raise ValidationError(f"Invalid date format: {date_str}")

    @classmethod
    @transaction.atomic
    def import_statement(cls, bank_account, file_obj, uploaded_by):
        """
        Parses a CSV file and creates a BankStatement and associated BankTransactions.
        Expected CSV headers (case insensitive): Date, Description, Reference, Amount
        """
        content = file_obj.read()
        file_hash = hashlib.sha256(content).hexdigest()
        
        if BankStatement.objects.filter(bank_account__school=bank_account.school, file_hash=file_hash).exists():
            raise ValidationError("This exact statement file has already been imported.")
            
        decoded_content = content.decode('utf-8-sig').splitlines()
        reader = csv.DictReader(decoded_content)
        
        # Normalize headers
        header_map = {}
        for field in reader.fieldnames:
            normalized = field.strip().lower()
            if 'date' in normalized:
                header_map['date'] = field
            elif 'desc' in normalized:
                header_map['description'] = field
            elif 'ref' in normalized:
                header_map['reference'] = field
            elif 'amount' in normalized:
                header_map['amount'] = field

        if 'date' not in header_map or 'amount' not in header_map:
            raise ValidationError("CSV must contain 'Date' and 'Amount' columns.")

        statement = BankStatement.objects.create(
            bank_account=bank_account,
            school=bank_account.school,
            file_hash=file_hash,
            imported_by=uploaded_by
        )
        
        transactions = []
        min_date = None
        max_date = None
        
        for row in reader:
            date_str = row.get(header_map.get('date', ''))
            desc_str = row.get(header_map.get('description', '')) or ''
            ref_str = row.get(header_map.get('reference', '')) or ''
            amount_str = row.get(header_map.get('amount', ''))
            
            if not date_str or not amount_str:
                continue
                
            tx_date = cls.parse_date(date_str)
            tx_amount = cls.parse_amount(amount_str)
            
            if min_date is None or tx_date < min_date:
                min_date = tx_date
            if max_date is None or tx_date > max_date:
                max_date = tx_date

            transactions.append(
                BankTransaction(
                    statement=statement,
                    school=bank_account.school,
                    date=tx_date,
                    description=desc_str.strip(),
                    reference=ref_str.strip(),
                    amount=tx_amount
                )
            )
            
        if transactions:
            BankTransaction.objects.bulk_create(transactions)
            
        statement.start_date = min_date
        statement.end_date = max_date
        statement.save()
        
        return statement


class ReconciliationService:
    """
    Service for auto-matching and manually linking bank transactions with journal lines.
    """
    
    @classmethod
    @transaction.atomic
    def start_session(cls, bank_account, end_date, closing_balance, user):
        """
        Starts a new reconciliation session.
        """
        # Ensure no other DRAFT session exists for this account
        if ReconciliationSession.objects.filter(bank_account=bank_account, status=ReconciliationSession.Status.DRAFT).exists():
            raise ValidationError("An active draft reconciliation session already exists for this account.")
            
        session = ReconciliationSession.objects.create(
            school=bank_account.school,
            bank_account=bank_account,
            statement_end_date=end_date,
            statement_closing_balance=closing_balance,
            started_by=user
        )
        return session
        
    @classmethod
    @transaction.atomic
    def auto_match(cls, session, user):
        """
        Attempts to automatically match unreconciled BankTransactions with unreconciled JournalLines
        for the given bank account's GL asset account.
        Rules:
        1. Exact Amount Match
        2. Date within +/- 3 days
        3. Journal Line is not already reconciled
        4. (Bonus) Exact Reference Match
        """
        account = session.bank_account.ledger_account
        
        unreconciled_txs = BankTransaction.objects.filter(
            statement__bank_account=session.bank_account,
            is_reconciled=False,
            date__lte=session.statement_end_date
        ).order_by('date')
        
        # We need journal lines for this GL account that are not reconciled
        # To optimize, we fetch unreconciled journal lines around the date range
        # A journal line is considered reconciled if the sum of ReconciliationEntries matched to it equals its amount.
        # For simplicity in this phase, we assume 1:1 matching.
        
        reconciled_jl_ids = ReconciliationEntry.objects.filter(
            session__bank_account=session.bank_account
        ).values_list('journal_line_id', flat=True)
        
        available_lines = list(JournalLine.objects.filter(
            account=account,
            entry__status='POSTED',
            entry__date__lte=session.statement_end_date
        ).exclude(id__in=reconciled_jl_ids))
        
        matches_created = 0
        
        for tx in unreconciled_txs:
            # We are looking for a journal line with same amount effect
            # Bank statement positive amount = Deposit = GL Debit
            # Bank statement negative amount = Withdrawal = GL Credit
            is_deposit = tx.amount > 0
            abs_amount = abs(tx.amount)
            
            best_match = None
            for line in available_lines:
                # Check amount
                if is_deposit and line.debit != abs_amount:
                    continue
                if not is_deposit and line.credit != abs_amount:
                    continue
                    
                # Check date difference
                date_diff = abs((tx.date - line.entry.date).days)
                if date_diff <= 3:
                    # Potential match found
                    best_match = line
                    # If reference matches too, we lock it in immediately
                    if tx.reference and (tx.reference.lower() in line.entry.reference.lower() or tx.reference.lower() in line.description.lower()):
                        break

            if best_match:
                # Create match
                ReconciliationEntry.objects.create(
                    school=session.school,
                    session=session,
                    bank_transaction=tx,
                    journal_line=best_match,
                    amount_matched=abs_amount,
                    matched_by=user,
                    is_auto_matched=True
                )
                tx.is_reconciled = True
                tx.save()
                
                # Remove from available lines to prevent double-matching
                available_lines.remove(best_match)
                matches_created += 1
                
        return matches_created

    @classmethod
    @transaction.atomic
    def manual_match(cls, session, bank_transaction_id, journal_line_id, user):
        """
        Manually links a bank transaction and a journal line.
        """
        tx = BankTransaction.objects.get(id=bank_transaction_id, statement__bank_account=session.bank_account)
        line = JournalLine.objects.get(id=journal_line_id, account=session.bank_account.ledger_account)
        
        if tx.is_reconciled:
            raise ValidationError("Bank transaction is already reconciled.")
            
        if ReconciliationEntry.objects.filter(journal_line=line).exists():
            raise ValidationError("Journal line is already reconciled.")
            
        is_deposit = tx.amount > 0
        abs_amount = abs(tx.amount)
        
        if is_deposit and line.debit != abs_amount:
            raise ValidationError(f"Amount mismatch. Bank deposit {abs_amount} vs Journal Debit {line.debit}")
        if not is_deposit and line.credit != abs_amount:
            raise ValidationError(f"Amount mismatch. Bank withdrawal {abs_amount} vs Journal Credit {line.credit}")
            
        ReconciliationEntry.objects.create(
            school=session.school,
            session=session,
            bank_transaction=tx,
            journal_line=line,
            amount_matched=abs_amount,
            matched_by=user,
            is_auto_matched=False
        )
        tx.is_reconciled = True
        tx.save()
        
    @classmethod
    @transaction.atomic
    def complete_session(cls, session, user):
        """
        Finalizes the reconciliation session. 
        """
        if session.status == ReconciliationSession.Status.COMPLETED:
            raise ValidationError("Session is already completed.")
            
        # In a real system we'd verify the bank closing balance matches GL balance + outstanding items
        session.status = ReconciliationSession.Status.COMPLETED
        session.completed_by = user
        session.completed_at = datetime.now()
        session.save()
