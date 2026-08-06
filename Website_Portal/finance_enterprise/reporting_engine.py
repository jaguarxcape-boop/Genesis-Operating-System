"""
Phase 10 — Financial Reporting Engine
======================================
Services to generate standard financial reports from the General Ledger.

All reports derive their data purely from posted journal entries.
Optimized for the Render Free tier by using database aggregation (Sum) 
instead of iterating over large querysets in Python.
"""

from decimal import Decimal
from django.db.models import Sum
from finance_enterprise.accounting_models import Account, AccountType, NormalBalance, JournalLine, JournalEntryStatus

class TrialBalanceService:
    @staticmethod
    def generate_trial_balance(school, start_date=None, end_date=None, period_id=None):
        """
        Generates the Trial Balance.
        Returns a list of accounts with their debit and credit totals, and net balance.
        """
        qs = JournalLine.unfiltered_objects.filter(
            account__school=school,
            entry__status=JournalEntryStatus.POSTED
        )
        
        if period_id:
            qs = qs.filter(entry__period_id=period_id)
        else:
            if start_date:
                qs = qs.filter(entry__date__gte=start_date)
            if end_date:
                qs = qs.filter(entry__date__lte=end_date)
                
        # Aggregate by account
        account_totals = qs.values('account_id').annotate(
            total_debit=Sum('debit'),
            total_credit=Sum('credit')
        )
        
        totals_map = {item['account_id']: item for item in account_totals}
        
        accounts = Account.unfiltered_objects.filter(school=school, is_active=True).order_by('account_code')
        
        results = []
        total_tb_debit = Decimal('0.00')
        total_tb_credit = Decimal('0.00')
        
        for account in accounts:
            data = totals_map.get(account.id, {})
            debit = data.get('total_debit') or Decimal('0.00')
            credit = data.get('total_credit') or Decimal('0.00')
            
            if debit == Decimal('0.00') and credit == Decimal('0.00'):
                continue # Skip accounts with no activity
                
            balance = Decimal('0.00')
            if account.normal_balance == NormalBalance.DEBIT:
                balance = debit - credit
                total_tb_debit += balance if balance > 0 else Decimal('0.00')
                total_tb_credit += abs(balance) if balance < 0 else Decimal('0.00')
            else:
                balance = credit - debit
                total_tb_credit += balance if balance > 0 else Decimal('0.00')
                total_tb_debit += abs(balance) if balance < 0 else Decimal('0.00')
                
            results.append({
                "account_id": account.id,
                "account_code": account.account_code,
                "account_name": account.name,
                "account_type": account.account_type,
                "normal_balance": account.normal_balance,
                "debit": debit,
                "credit": credit,
                "net_balance": balance
            })
            
        return {
            "lines": results,
            "total_debit": total_tb_debit,
            "total_credit": total_tb_credit,
            "is_balanced": total_tb_debit == total_tb_credit
        }

class IncomeStatementService:
    @staticmethod
    def generate_income_statement(school, start_date=None, end_date=None, period_id=None):
        """
        Generates the Income Statement (Profit & Loss).
        Includes REVENUE and EXPENSE accounts.
        """
        qs = JournalLine.unfiltered_objects.filter(
            account__school=school,
            entry__status=JournalEntryStatus.POSTED,
            account__account_type__in=[AccountType.REVENUE, AccountType.EXPENSE]
        )
        
        if period_id:
            qs = qs.filter(entry__period_id=period_id)
        else:
            if start_date:
                qs = qs.filter(entry__date__gte=start_date)
            if end_date:
                qs = qs.filter(entry__date__lte=end_date)
                
        account_totals = qs.values('account__id', 'account__account_code', 'account__name', 'account__account_type', 'account__normal_balance').annotate(
            total_debit=Sum('debit'),
            total_credit=Sum('credit')
        )
        
        revenues = []
        expenses = []
        total_revenue = Decimal('0.00')
        total_expense = Decimal('0.00')
        
        for item in account_totals:
            debit = item['total_debit'] or Decimal('0.00')
            credit = item['total_credit'] or Decimal('0.00')
            
            if item['account__normal_balance'] == NormalBalance.CREDIT:
                balance = credit - debit
            else:
                balance = debit - credit
                
            line = {
                "account_id": item['account__id'],
                "account_code": item['account__account_code'],
                "account_name": item['account__name'],
                "balance": balance
            }
            
            if item['account__account_type'] == AccountType.REVENUE:
                revenues.append(line)
                total_revenue += balance
            elif item['account__account_type'] == AccountType.EXPENSE:
                expenses.append(line)
                total_expense += balance
                
        revenues.sort(key=lambda x: x['account_code'])
        expenses.sort(key=lambda x: x['account_code'])
        
        net_income = total_revenue - total_expense
        
        return {
            "revenues": revenues,
            "total_revenue": total_revenue,
            "expenses": expenses,
            "total_expense": total_expense,
            "net_income": net_income
        }

class BalanceSheetService:
    @staticmethod
    def generate_balance_sheet(school, end_date=None, period_id=None):
        """
        Generates the Balance Sheet as of a specific date.
        Includes ASSET, LIABILITY, and EQUITY accounts.
        Calculates Net Income to balance the sheet.
        """
        # 1. Calculate Net Income first (Revenue - Expenses) up to the end date
        is_data = IncomeStatementService.generate_income_statement(school, end_date=end_date, period_id=period_id)
        net_income = is_data['net_income']
        
        # 2. Get Balance Sheet accounts
        qs = JournalLine.unfiltered_objects.filter(
            account__school=school,
            entry__status=JournalEntryStatus.POSTED,
            account__account_type__in=[AccountType.ASSET, AccountType.LIABILITY, AccountType.EQUITY]
        )
        
        if period_id:
            qs = qs.filter(entry__period_id=period_id)
        elif end_date:
            qs = qs.filter(entry__date__lte=end_date)
            
        account_totals = qs.values('account__id', 'account__account_code', 'account__name', 'account__account_type', 'account__normal_balance').annotate(
            total_debit=Sum('debit'),
            total_credit=Sum('credit')
        )
        
        assets = []
        liabilities = []
        equity = []
        
        total_assets = Decimal('0.00')
        total_liabilities = Decimal('0.00')
        total_equity = Decimal('0.00')
        
        for item in account_totals:
            debit = item['total_debit'] or Decimal('0.00')
            credit = item['total_credit'] or Decimal('0.00')
            
            if item['account__normal_balance'] == NormalBalance.DEBIT:
                balance = debit - credit
            else:
                balance = credit - debit
                
            line = {
                "account_id": item['account__id'],
                "account_code": item['account__account_code'],
                "account_name": item['account__name'],
                "balance": balance
            }
            
            if item['account__account_type'] == AccountType.ASSET:
                assets.append(line)
                total_assets += balance
            elif item['account__account_type'] == AccountType.LIABILITY:
                liabilities.append(line)
                total_liabilities += balance
            elif item['account__account_type'] == AccountType.EQUITY:
                equity.append(line)
                total_equity += balance
                
        # Add Net Income to Equity
        equity.append({
            "account_id": "net_income_calculated",
            "account_code": "---",
            "account_name": "Current Year Net Income",
            "balance": net_income
        })
        total_equity += net_income
        
        assets.sort(key=lambda x: x['account_code'])
        liabilities.sort(key=lambda x: x['account_code'])
        equity.sort(key=lambda x: x['account_code'])
        
        return {
            "assets": assets,
            "total_assets": total_assets,
            "liabilities": liabilities,
            "total_liabilities": total_liabilities,
            "equity": equity,
            "total_equity": total_equity,
            "total_liabilities_and_equity": total_liabilities + total_equity,
            "is_balanced": total_assets == (total_liabilities + total_equity)
        }

class CashFlowService:
    @staticmethod
    def generate_cash_flow(school, start_date=None, end_date=None, period_id=None):
        """
        Generates a simplified Direct Method Cash Flow Statement.
        Looks for accounts with 'cash' or 'bank' in the name/code (placeholder logic).
        """
        qs = JournalLine.unfiltered_objects.filter(
            account__school=school,
            entry__status=JournalEntryStatus.POSTED
        )
        
        if period_id:
            qs = qs.filter(entry__period_id=period_id)
        else:
            if start_date:
                qs = qs.filter(entry__date__gte=start_date)
            if end_date:
                qs = qs.filter(entry__date__lte=end_date)
                
        # For simplicity, we fetch all lines and group them manually.
        # In a real CF statement, we'd need cash flow tags on accounts or events.
        cash_accounts = Account.unfiltered_objects.filter(
            school=school, 
            account_type=AccountType.ASSET,
            name__icontains='cash'
        )
        
        bank_accounts = Account.unfiltered_objects.filter(
            school=school, 
            account_type=AccountType.ASSET,
            name__icontains='bank'
        )
        
        cash_account_ids = list(cash_accounts.values_list('id', flat=True)) + list(bank_accounts.values_list('id', flat=True))
        
        cash_lines = qs.filter(account_id__in=cash_account_ids)
        
        total_inflow = Decimal('0.00')
        total_outflow = Decimal('0.00')
        
        # We group by the journal entry description to give some context
        activities = []
        for line in cash_lines.select_related('entry'):
            if line.debit > 0:
                total_inflow += line.debit
                activities.append({
                    "date": line.entry.date,
                    "description": line.entry.description,
                    "type": "INFLOW",
                    "amount": line.debit
                })
            if line.credit > 0:
                total_outflow += line.credit
                activities.append({
                    "date": line.entry.date,
                    "description": line.entry.description,
                    "type": "OUTFLOW",
                    "amount": line.credit
                })
                
        return {
            "activities": activities,
            "total_inflow": total_inflow,
            "total_outflow": total_outflow,
            "net_cash_flow": total_inflow - total_outflow
        }

class AccountScheduleService:
    @staticmethod
    def generate_schedule(school, account_id, start_date=None, end_date=None, period_id=None):
        """
        Generates detailed ledger schedule for a specific account.
        """
        qs = JournalLine.unfiltered_objects.filter(
            account_id=account_id,
            account__school=school,
            entry__status=JournalEntryStatus.POSTED
        ).select_related('entry')
        
        if period_id:
            qs = qs.filter(entry__period_id=period_id)
        else:
            if start_date:
                qs = qs.filter(entry__date__gte=start_date)
            if end_date:
                qs = qs.filter(entry__date__lte=end_date)
                
        qs = qs.order_by('entry__date', 'entry__journal_number', 'id')
        
        lines = []
        running_balance = Decimal('0.00')
        
        account = Account.unfiltered_objects.get(id=account_id)
        
        for line in qs:
            if account.normal_balance == NormalBalance.DEBIT:
                running_balance += (line.debit - line.credit)
            else:
                running_balance += (line.credit - line.debit)
                
            lines.append({
                "date": line.entry.date,
                "journal_number": line.entry.journal_number,
                "description": line.description or line.entry.description,
                "reference": line.entry.reference,
                "debit": line.debit,
                "credit": line.credit,
                "running_balance": running_balance
            })
            
        return {
            "account_code": account.account_code,
            "account_name": account.name,
            "lines": lines,
            "closing_balance": running_balance
        }
