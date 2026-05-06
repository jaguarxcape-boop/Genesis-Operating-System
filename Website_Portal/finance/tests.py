from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase, override_settings
from django.core.exceptions import ValidationError
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import School, User
from academics.models import AcademicTerm, AcademicYear, Department, SchoolForm
from portal.tenant_context import clear_current_school_id, set_current_school_id

from .engine import InvoiceGenerator, TransactionService
from .models import FeeCategory, FeeStructure, StudentLedgerAccount, Transaction
from .services import FinancialRolloverManager


@override_settings(ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"])
class TransactionViewSetIntegrityTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(
            name="St Francis Complex School",
            subdomain="st-francis-complex-school",
        )
        set_current_school_id(self.school.id)
        self.admin_user = User.objects.create_user(
            username="finance.admin",
            email="finance.admin@stfrancis.test",
            password="AdminPass123!",
            school=self.school,
            role=User.Role.ADMIN,
            first_name="Finance",
            last_name="Admin",
            is_approved=True,
        )
        student_user = User.objects.create_user(
            username="finance.student",
            email="finance.student@stfrancis.test",
            password="StudentPass123!",
            school=self.school,
            role=User.Role.STUDENT,
            first_name="Finance",
            last_name="Student",
            is_approved=True,
        )
        self.student = student_user.student_profile
        self.student.school = self.school
        self.student.guardian_email = "guardian@stfrancis.test"
        self.student.save()
        self.ledger, _ = StudentLedgerAccount.objects.get_or_create(
            school=self.school,
            student=self.student,
        )
        self.existing_tx = TransactionService.process_transaction(
            ledger=self.ledger,
            amount=Decimal("10.00"),
            transaction_type=Transaction.TransactionType.INVOICE,
            description="Opening invoice",
            operator=self.admin_user,
        )
        self.client.force_authenticate(user=self.admin_user)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

    def tearDown(self):
        clear_current_school_id()

    def test_transactions_are_create_and_read_only(self):
        list_url = "/api/finance/transactions/"
        detail_url = f"{list_url}{self.existing_tx.id}/"

        post_response = self.client.post(
            list_url,
            {
                "ledger": self.ledger.id,
                "amount": "25.00",
                "transaction_type": Transaction.TransactionType.PAYMENT,
                "description": "Cash payment",
                "payment_method": Transaction.PaymentMethod.CASH,
            },
            format="json",
        )
        self.assertEqual(post_response.status_code, 201)

        list_response = self.client.get(list_url)
        self.assertEqual(list_response.status_code, 200)

        detail_response = self.client.get(detail_url)
        self.assertEqual(detail_response.status_code, 200)
        self.assertEqual(detail_response.data["id"], self.existing_tx.id)

        put_response = self.client.put(
            detail_url,
            {
                "ledger": self.ledger.id,
                "amount": "999.00",
                "transaction_type": Transaction.TransactionType.PAYMENT,
                "description": "Illegal replacement",
            },
            format="json",
        )
        self.assertEqual(put_response.status_code, 405)

        patch_response = self.client.patch(
            detail_url,
            {"amount": "999.00"},
            format="json",
        )
        self.assertEqual(patch_response.status_code, 405)

        delete_response = self.client.delete(detail_url)
        self.assertEqual(delete_response.status_code, 405)


@override_settings(ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"])
class RolloverIntegrityTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(
            name="St Francis Complex School",
            subdomain="st-francis-rollover",
        )
        set_current_school_id(self.school.id)
        self.admin_user = User.objects.create_user(
            username="rollover.admin",
            email="rollover.admin@stfrancis.test",
            password="AdminPass123!",
            school=self.school,
            role=User.Role.ADMIN,
            first_name="Rollover",
            last_name="Admin",
            is_approved=True,
        )
        self.prev_year = AcademicYear.objects.create(
            school=self.school,
            year="2024/2025",
            starts_at=date(2024, 9, 1),
            ended_at=date(2025, 8, 31),
            year_status=AcademicYear.AcademicYearStatus.ACTIVE,
            is_active=False,
        )
        self.next_year = AcademicYear.objects.create(
            school=self.school,
            year="2025/2026",
            starts_at=date(2025, 9, 1),
            ended_at=date(2026, 8, 31),
            year_status=AcademicYear.AcademicYearStatus.INACTIVE,
            is_active=False,
        )
        self.first_term = AcademicTerm.objects.create(
            school=self.school,
            year=self.prev_year,
            term=AcademicTerm.AcademicTermChoices.FIRST_TERM,
            starts_on=date(2024, 9, 1),
            ends_on=date(2024, 12, 20),
        )
        self.second_term = AcademicTerm.objects.create(
            school=self.school,
            year=self.prev_year,
            term=AcademicTerm.AcademicTermChoices.SECOND_TERM,
            starts_on=date(2025, 1, 10),
            ends_on=date(2025, 4, 15),
        )
        self.third_term = AcademicTerm.objects.create(
            school=self.school,
            year=self.prev_year,
            term=AcademicTerm.AcademicTermChoices.THIRD_TERM,
            starts_on=date(2025, 5, 5),
            ends_on=date(2025, 8, 15),
        )
        self.next_first_term = AcademicTerm.objects.create(
            school=self.school,
            year=self.next_year,
            term=AcademicTerm.AcademicTermChoices.FIRST_TERM,
            starts_on=date(2025, 9, 1),
            ends_on=date(2025, 12, 20),
        )
        self.client.force_authenticate(user=self.admin_user)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

    def tearDown(self):
        clear_current_school_id()

    def create_student_ledger(self, username):
        user = User.objects.create_user(
            username=username,
            email=f"{username}@stfrancis.test",
            password="StudentPass123!",
            school=self.school,
            role=User.Role.STUDENT,
            first_name=username.title(),
            last_name="Student",
            is_approved=True,
        )
        student = user.student_profile
        ledger, _ = StudentLedgerAccount.objects.get_or_create(
            school=self.school,
            student=student,
        )
        return student, ledger

    def signed_success_total(self, ledger):
        total = Decimal("0.00")
        for tx in Transaction.unfiltered_objects.filter(ledger=ledger, status=Transaction.TransactionStatus.SUCCESS):
            if tx.transaction_type in [Transaction.TransactionType.INVOICE, Transaction.TransactionType.REFUND]:
                total -= tx.amount
            elif tx.transaction_type in [Transaction.TransactionType.PAYMENT, Transaction.TransactionType.ADJUSTMENT]:
                total += tx.amount
        return total

    def test_close_year_posts_option_a_rollover_pairs_and_is_idempotent(self):
        _, debt_ledger = self.create_student_ledger("debt.student")
        _, credit_ledger = self.create_student_ledger("credit.student")
        _, zero_ledger = self.create_student_ledger("zero.student")

        TransactionService.process_transaction(
            ledger=debt_ledger,
            amount=Decimal("500.00"),
            transaction_type=Transaction.TransactionType.INVOICE,
            description="Term 3 unpaid fee",
            term=self.third_term,
            operator=self.admin_user,
        )
        TransactionService.process_transaction(
            ledger=credit_ledger,
            amount=Decimal("200.00"),
            transaction_type=Transaction.TransactionType.PAYMENT,
            description="Overpayment credit",
            term=self.third_term,
            operator=self.admin_user,
        )

        response = self.client.post(
            "/api/finance/ops/close_year/",
            {"year_id": self.prev_year.id},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["rolled_over"], 2)

        debt_ledger.refresh_from_db()
        credit_ledger.refresh_from_db()
        zero_ledger.refresh_from_db()
        self.assertEqual(debt_ledger.balance, Decimal("-500.00"))
        self.assertEqual(credit_ledger.balance, Decimal("200.00"))
        self.assertEqual(zero_ledger.balance, Decimal("0.00"))

        debt_close = Transaction.unfiltered_objects.get(
            ledger=debt_ledger,
            reference_number=f"YEAR-CLOSE:{self.prev_year.id}:LEDGER:{debt_ledger.id}:CLOSE",
        )
        debt_open = Transaction.unfiltered_objects.get(
            ledger=debt_ledger,
            reference_number=f"YEAR-CLOSE:{self.prev_year.id}:LEDGER:{debt_ledger.id}:OPEN",
        )
        self.assertEqual(debt_close.transaction_type, Transaction.TransactionType.ADJUSTMENT)
        self.assertEqual(debt_close.term, self.third_term)
        self.assertEqual(debt_open.transaction_type, Transaction.TransactionType.INVOICE)
        self.assertEqual(debt_open.term, self.next_first_term)

        credit_close = Transaction.unfiltered_objects.get(
            ledger=credit_ledger,
            reference_number=f"YEAR-CLOSE:{self.prev_year.id}:LEDGER:{credit_ledger.id}:CLOSE",
        )
        credit_open = Transaction.unfiltered_objects.get(
            ledger=credit_ledger,
            reference_number=f"YEAR-CLOSE:{self.prev_year.id}:LEDGER:{credit_ledger.id}:OPEN",
        )
        self.assertEqual(credit_close.transaction_type, Transaction.TransactionType.REFUND)
        self.assertEqual(credit_close.term, self.third_term)
        self.assertEqual(credit_open.transaction_type, Transaction.TransactionType.ADJUSTMENT)
        self.assertEqual(credit_open.term, self.next_first_term)

        self.assertFalse(
            Transaction.unfiltered_objects.filter(
                ledger=zero_ledger,
                reference_number__startswith=f"YEAR-CLOSE:{self.prev_year.id}:",
            ).exists()
        )
        self.assertEqual(debt_ledger.balance, self.signed_success_total(debt_ledger))
        self.assertEqual(credit_ledger.balance, self.signed_success_total(credit_ledger))
        self.assertEqual(zero_ledger.balance, self.signed_success_total(zero_ledger))

        second_response = self.client.post(
            "/api/finance/ops/close_year/",
            {"year_id": self.prev_year.id},
            format="json",
        )
        self.assertEqual(second_response.status_code, 400)
        self.assertEqual(
            Transaction.unfiltered_objects.filter(
                reference_number__startswith=f"YEAR-CLOSE:{self.prev_year.id}:",
            ).count(),
            4,
        )

    def test_term_rollover_uses_service_pair_without_changing_net_balance(self):
        student, ledger = self.create_student_ledger("term.debt")
        TransactionService.process_transaction(
            ledger=ledger,
            amount=Decimal("75.00"),
            transaction_type=Transaction.TransactionType.INVOICE,
            description="Term 1 fee",
            term=self.first_term,
            operator=self.admin_user,
        )

        posted = InvoiceGenerator.carry_over_balance(student, self.second_term, self.admin_user)

        self.assertTrue(posted)
        ledger.refresh_from_db()
        self.assertEqual(ledger.balance, Decimal("-75.00"))
        self.assertEqual(
            Transaction.unfiltered_objects.filter(
                ledger=ledger,
                reference_number__startswith=f"TERM-ROLLOVER:{self.second_term.id}:LEDGER:{ledger.id}:",
            ).count(),
            2,
        )
        self.assertEqual(ledger.balance, self.signed_success_total(ledger))

    def test_financial_rollover_manager_uses_service_pair(self):
        _, ledger = self.create_student_ledger("service.debt")
        TransactionService.process_transaction(
            ledger=ledger,
            amount=Decimal("125.00"),
            transaction_type=Transaction.TransactionType.INVOICE,
            description="Previous year fee",
            term=self.third_term,
            operator=self.admin_user,
        )
        self.next_year.year_status = AcademicYear.AcademicYearStatus.ACTIVE
        self.next_year.save()

        success, _message = FinancialRolloverManager.carry_forward_balances(
            self.school,
            self.next_year,
            self.admin_user,
        )

        self.assertTrue(success)
        ledger.refresh_from_db()
        self.assertEqual(ledger.balance, Decimal("-125.00"))
        self.assertEqual(
            Transaction.unfiltered_objects.filter(
                ledger=ledger,
                reference_number__startswith=f"YEAR-ROLLOVER:{self.next_year.id}:LEDGER:{ledger.id}:",
            ).count(),
            2,
        )
        self.assertEqual(ledger.balance, self.signed_success_total(ledger))


@override_settings(ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"])
class FeeStructureIntegrityTests(TestCase):
    def setUp(self):
        self.school = School.objects.create(
            name="St Francis Fee School",
            subdomain="st-francis-fees",
        )
        set_current_school_id(self.school.id)
        self.year = AcademicYear.objects.create(
            school=self.school,
            year="2026/2027",
            starts_at=date(2026, 9, 1),
            ended_at=date(2027, 8, 31),
            year_status=AcademicYear.AcademicYearStatus.INACTIVE,
            is_active=False,
        )
        self.term = AcademicTerm.objects.create(
            school=self.school,
            year=self.year,
            term=AcademicTerm.AcademicTermChoices.FIRST_TERM,
            starts_on=date(2026, 9, 1),
            ends_on=date(2026, 12, 20),
        )
        self.department = Department.objects.create(
            school=self.school,
            name=Department.DepartmentChoices.JHS,
        )
        self.form = SchoolForm.objects.create(
            school=self.school,
            name="Basic 7",
            code="B7",
            department=self.department,
        )
        self.category = FeeCategory.objects.create(
            school=self.school,
            name="Tuition",
        )

    def tearDown(self):
        clear_current_school_id()

    def create_student_ledger(self):
        user = User.objects.create_user(
            username="fee.student",
            email="fee.student@stfrancis.test",
            password="StudentPass123!",
            school=self.school,
            role=User.Role.STUDENT,
            first_name="Fee",
            last_name="Student",
            is_approved=True,
        )
        student = user.student_profile
        student.form = self.form
        student.department = self.department
        student.save()
        ledger, _ = StudentLedgerAccount.objects.get_or_create(
            school=self.school,
            student=student,
        )
        return student, ledger

    def test_duplicate_general_fee_structure_raises_validation_error(self):
        FeeStructure.objects.create(
            school=self.school,
            category=self.category,
            academic_year=self.year,
            amount=Decimal("100.00"),
        )

        with self.assertRaises(ValidationError):
            FeeStructure.objects.create(
                school=self.school,
                category=self.category,
                academic_year=self.year,
                amount=Decimal("150.00"),
            )

    def test_general_and_form_specific_fee_structures_can_coexist(self):
        FeeStructure.objects.create(
            school=self.school,
            category=self.category,
            academic_year=self.year,
            amount=Decimal("100.00"),
        )
        form_specific = FeeStructure.objects.create(
            school=self.school,
            category=self.category,
            academic_year=self.year,
            form=self.form,
            amount=Decimal("250.00"),
        )

        self.assertEqual(form_specific.amount, Decimal("250.00"))

    def test_billing_uses_most_specific_fee_structure_once_per_category(self):
        student, ledger = self.create_student_ledger()
        FeeStructure.objects.create(
            school=self.school,
            category=self.category,
            academic_year=self.year,
            amount=Decimal("100.00"),
        )
        FeeStructure.objects.create(
            school=self.school,
            category=self.category,
            academic_year=self.year,
            form=self.form,
            amount=Decimal("250.00"),
        )

        count, billed = InvoiceGenerator.apply_fees_to_student(
            student=student,
            term=self.term,
            form=self.form,
        )

        self.assertEqual(count, 1)
        self.assertEqual(billed, Decimal("250.00"))
        ledger.refresh_from_db()
        self.assertEqual(ledger.balance, Decimal("-250.00"))
        invoice = Transaction.unfiltered_objects.get(
            ledger=ledger,
            transaction_type=Transaction.TransactionType.INVOICE,
            category=self.category,
        )
        self.assertEqual(invoice.amount, Decimal("250.00"))


@override_settings(ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"])
class DebtAgingIntegrityTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(
            name="St Francis Aging School",
            subdomain="st-francis-aging",
        )
        set_current_school_id(self.school.id)
        self.admin_user = User.objects.create_user(
            username="aging.admin",
            email="aging.admin@stfrancis.test",
            password="AdminPass123!",
            school=self.school,
            role=User.Role.ADMIN,
            first_name="Aging",
            last_name="Admin",
            is_approved=True,
        )
        self.client.force_authenticate(user=self.admin_user)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

    def tearDown(self):
        clear_current_school_id()

    def create_ledger(self, username):
        user = User.objects.create_user(
            username=username,
            email=f"{username}@stfrancis.test",
            password="StudentPass123!",
            school=self.school,
            role=User.Role.STUDENT,
            first_name=username.title(),
            last_name="Student",
            is_approved=True,
        )
        return StudentLedgerAccount.objects.get(student=user.student_profile)

    def post_transaction(self, ledger, amount, transaction_type, days_ago):
        tx = TransactionService.process_transaction(
            ledger=ledger,
            amount=Decimal(str(amount)),
            transaction_type=transaction_type,
            description=f"{transaction_type} {amount}",
            operator=self.admin_user,
        )
        timestamp = timezone.now() - timedelta(days=days_ago)
        Transaction.unfiltered_objects.filter(pk=tx.pk).update(timestamp=timestamp)
        tx.timestamp = timestamp
        return tx

    def aging_buckets(self):
        response = self.client.get("/api/finance/ops/reports/")
        self.assertEqual(response.status_code, 200)
        return {item["name"]: item["value"] for item in response.data["debt_aging"]}, response.data

    def test_unpaid_invoice_from_45_days_ago_is_31_to_60_days(self):
        ledger = self.create_ledger("aging.one")
        self.post_transaction(ledger, "100.00", Transaction.TransactionType.INVOICE, 45)

        buckets, data = self.aging_buckets()

        self.assertEqual(buckets["31-60 Days"], 100.0)
        self.assertEqual(data["debt_aging_students"][0]["buckets"]["31-60 Days"], 100.0)

    def test_partial_payment_does_not_reset_old_invoice_aging(self):
        ledger = self.create_ledger("aging.partial")
        self.post_transaction(ledger, "100.00", Transaction.TransactionType.INVOICE, 45)
        self.post_transaction(ledger, "40.00", Transaction.TransactionType.PAYMENT, 1)

        buckets, _data = self.aging_buckets()

        self.assertEqual(buckets["31-60 Days"], 60.0)
        self.assertEqual(buckets["Current"], 0.0)

    def test_fifo_payment_covers_old_invoice_before_current_invoice(self):
        ledger = self.create_ledger("aging.fifo")
        self.post_transaction(ledger, "100.00", Transaction.TransactionType.INVOICE, 100)
        self.post_transaction(ledger, "80.00", Transaction.TransactionType.INVOICE, 20)
        self.post_transaction(ledger, "100.00", Transaction.TransactionType.PAYMENT, 1)

        buckets, _data = self.aging_buckets()

        self.assertEqual(buckets["91-180 Days"], 0.0)
        self.assertEqual(buckets["Current"], 80.0)

    def test_zero_balance_student_is_not_reported_in_aging(self):
        ledger = self.create_ledger("aging.zero")
        self.post_transaction(ledger, "100.00", Transaction.TransactionType.INVOICE, 45)
        self.post_transaction(ledger, "100.00", Transaction.TransactionType.PAYMENT, 1)

        buckets, data = self.aging_buckets()

        self.assertTrue(all(value == 0.0 for value in buckets.values()))
        self.assertEqual(data["debt_aging_students"], [])


@override_settings(
    ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"],
    PAYSTACK_SECRET_KEY="sk_test_finance",
    PAYSTACK_PUBLIC_KEY="pk_test_finance",
)
class PaystackIntegrityTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(
            name="St Francis Paystack School",
            subdomain="st-francis-paystack",
        )
        set_current_school_id(self.school.id)

    def tearDown(self):
        clear_current_school_id()

    def create_student_user(self, username, email="student@stfrancis.test", guardian_email=None):
        user = User.objects.create_user(
            username=username,
            email=email,
            password="StudentPass123!",
            school=self.school,
            role=User.Role.STUDENT,
            first_name=username.title(),
            last_name="Student",
            is_approved=True,
        )
        profile = user.student_profile
        profile.guardian_email = guardian_email
        profile.save()
        self.client.force_authenticate(user=user)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))
        return user, profile, StudentLedgerAccount.objects.get(student=profile)

    def test_payment_initialization_fails_without_student_or_guardian_email(self):
        _user, _profile, _ledger = self.create_student_user("pay.noemail", email=None, guardian_email=None)

        with patch("finance.views_student.PaystackService") as paystack_mock:
            response = self.client.post(
                "/api/finance/student-portal/pay/initialize/",
                {"amount": "50.00"},
                format="json",
            )

        self.assertEqual(response.status_code, 400)
        self.assertIn("valid student or guardian email", response.data["detail"])
        paystack_mock.assert_not_called()
        self.assertEqual(Transaction.unfiltered_objects.count(), 0)

    def test_payment_initialization_uses_school_student_reference(self):
        _user, profile, _ledger = self.create_student_user("pay.init", email="payer@stfrancis.test")
        paystack_instance = patch("finance.views_student.PaystackService").start().return_value
        self.addCleanup(patch.stopall)
        paystack_instance.initialize_transaction.return_value = {
            "status": True,
            "data": {
                "access_code": "access-123",
                "authorization_url": "https://paystack.test/pay",
            },
        }

        response = self.client.post(
            "/api/finance/student-portal/pay/initialize/",
            {"amount": "50.00"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        reference = response.data["reference"]
        self.assertTrue(reference.startswith(f"PAY-{self.school.id}-{profile.id}-"))
        call_kwargs = paystack_instance.initialize_transaction.call_args.kwargs
        self.assertEqual(call_kwargs["reference"], reference)
        self.assertEqual(call_kwargs["metadata"]["school_id"], self.school.id)
        self.assertEqual(call_kwargs["metadata"]["student_profile_id"], profile.id)
        self.assertEqual(Transaction.unfiltered_objects.count(), 0)

    def test_successful_verification_posts_payment_through_transaction_service(self):
        user, profile, ledger = self.create_student_user("pay.success", email="payer.success@stfrancis.test")
        reference = f"PAY-{self.school.id}-{profile.id}-abc123"

        with patch("finance.views_student.PaystackService") as paystack_mock, patch(
            "finance.views_student.TransactionService.process_transaction",
            wraps=TransactionService.process_transaction,
        ) as process_mock:
            paystack_mock.return_value.verify_transaction.return_value = {
                "status": True,
                "data": {
                    "status": "success",
                    "amount": 7500,
                    "metadata": {
                        "base_amount": 75.0,
                        "school_id": self.school.id,
                        "student_profile_id": profile.id,
                        "student_user_id": user.id,
                    },
                },
            }
            response = self.client.post(
                "/api/finance/student-portal/pay/verify/",
                {"reference": reference},
                format="json",
            )

        self.assertEqual(response.status_code, 200)
        process_mock.assert_called_once()
        ledger.refresh_from_db()
        self.assertEqual(ledger.balance, Decimal("75.00"))
        tx = Transaction.unfiltered_objects.get(reference_number=reference)
        self.assertEqual(tx.status, Transaction.TransactionStatus.SUCCESS)
        self.assertEqual(tx.transaction_type, Transaction.TransactionType.PAYMENT)

    def test_failed_verification_posts_failed_transaction_for_audit(self):
        _user, profile, ledger = self.create_student_user("pay.failed", email="payer.failed@stfrancis.test")
        reference = f"PAY-{self.school.id}-{profile.id}-failed123"

        with patch("finance.views_student.PaystackService") as paystack_mock, patch(
            "finance.views_student.TransactionService.process_transaction",
            wraps=TransactionService.process_transaction,
        ) as process_mock:
            paystack_mock.return_value.verify_transaction.return_value = {
                "status": False,
                "message": "Payment failed",
            }
            response = self.client.post(
                "/api/finance/student-portal/pay/verify/",
                {"reference": reference},
                format="json",
            )

        self.assertEqual(response.status_code, 400)
        process_mock.assert_called_once()
        ledger.refresh_from_db()
        self.assertEqual(ledger.balance, Decimal("0.00"))
        tx = Transaction.unfiltered_objects.get(reference_number=reference)
        self.assertEqual(tx.status, Transaction.TransactionStatus.FAILED)
        self.assertEqual(tx.amount, Decimal("0.00"))

    def test_verification_rejects_reference_for_different_student(self):
        _user, _profile, _ledger = self.create_student_user("pay.owner", email="owner@stfrancis.test")
        other_user = User.objects.create_user(
            username="pay.other",
            email="other@stfrancis.test",
            password="StudentPass123!",
            school=self.school,
            role=User.Role.STUDENT,
            first_name="Other",
            last_name="Student",
            is_approved=True,
        )
        reference = f"PAY-{self.school.id}-{other_user.student_profile.id}-abc123"

        with patch("finance.views_student.PaystackService") as paystack_mock:
            response = self.client.post(
                "/api/finance/student-portal/pay/verify/",
                {"reference": reference},
                format="json",
            )

        self.assertEqual(response.status_code, 403)
        paystack_mock.assert_not_called()
