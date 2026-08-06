from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status

from finance.reporting_engine import (
    TrialBalanceService,
    IncomeStatementService,
    BalanceSheetService,
    CashFlowService,
    AccountScheduleService
)

def _get_school(request):
    school = getattr(request, "school", None) or getattr(getattr(request, "user", None), "school", None)
    if not school:
        school_id = getattr(request, "school_id", None) or getattr(getattr(request, "user", None), "school_id", None)
        if school_id:
            from accounts.models import School
            school = School.objects.filter(id=school_id).first()
    return school

class TrialBalanceView(APIView):
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        school = _get_school(request)
        start_date = request.query_params.get('start_date')
        end_date = request.query_params.get('end_date')
        period_id = request.query_params.get('period_id')
        
        try:
            data = TrialBalanceService.generate_trial_balance(
                school=school,
                start_date=start_date,
                end_date=end_date,
                period_id=period_id
            )
            return Response(data, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

class IncomeStatementView(APIView):
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        school = _get_school(request)
        start_date = request.query_params.get('start_date')
        end_date = request.query_params.get('end_date')
        period_id = request.query_params.get('period_id')
        
        try:
            data = IncomeStatementService.generate_income_statement(
                school=school,
                start_date=start_date,
                end_date=end_date,
                period_id=period_id
            )
            return Response(data, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

class BalanceSheetView(APIView):
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        school = _get_school(request)
        end_date = request.query_params.get('end_date')
        period_id = request.query_params.get('period_id')
        
        try:
            data = BalanceSheetService.generate_balance_sheet(
                school=school,
                end_date=end_date,
                period_id=period_id
            )
            return Response(data, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

class CashFlowView(APIView):
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        school = _get_school(request)
        start_date = request.query_params.get('start_date')
        end_date = request.query_params.get('end_date')
        period_id = request.query_params.get('period_id')
        
        try:
            data = CashFlowService.generate_cash_flow(
                school=school,
                start_date=start_date,
                end_date=end_date,
                period_id=period_id
            )
            return Response(data, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

class AccountScheduleView(APIView):
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        school = _get_school(request)
        account_id = request.query_params.get('account_id')
        start_date = request.query_params.get('start_date')
        end_date = request.query_params.get('end_date')
        period_id = request.query_params.get('period_id')
        
        if not account_id:
            return Response({"error": "account_id is required."}, status=status.HTTP_400_BAD_REQUEST)
            
        try:
            data = AccountScheduleService.generate_schedule(
                school=school,
                account_id=account_id,
                start_date=start_date,
                end_date=end_date,
                period_id=period_id
            )
            return Response(data, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
