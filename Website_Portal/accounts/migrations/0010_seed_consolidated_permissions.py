from django.db import migrations


CAPABILITIES = [
    ("academics", "academicyear", "manage_academics", "Can manage academic years, terms, departments, forms, and subjects"),
    ("academics", "timetable", "manage_timetables", "Can manage timetables and teaching assignments"),
    ("academics", "graderesult", "manage_grading", "Can manage grades, grading criteria, and report cards"),
    ("exams", "mockexamination", "manage_mock_exams", "Can manage mock examinations and candidate results"),
    ("students", "studentenrollment", "manage_admissions_records", "Can manage student admissions and enrollment records"),
    ("students", "disciplinaryincident", "manage_discipline", "Can manage student discipline and conduct records"),
    ("staff", "staffprofile", "manage_staff", "Can manage staff profiles and employment records"),
    ("finance", "cashiersession", "manage_collections", "Can manage cashier sessions, payments, and receipts"),
    ("finance", "feestructure", "manage_billing", "Can manage fee structures, charges, and invoices"),
    ("finance", "studentfinancialprofile", "manage_student_accounts", "Can manage student ledgers, waivers, and adjustments"),
    ("finance", "bankaccount", "manage_accounting_reports", "Can manage bank records and accounting reports"),
    ("finance", "payrollrun", "manage_payroll", "Can manage payroll periods, runs, and approvals"),
    ("attendance", "classattendancesession", "manage_attendance", "Can review attendance registers and alerts"),
    ("communications", "announcement", "manage_communications", "Can create and send school announcements"),
    ("accounts", "role", "manage_roles_users", "Can manage delegated roles and user assignments"),
    ("accounts", "school", "manage_school_settings", "Can manage school profile and institutional settings"),
]


def seed_permissions(apps, schema_editor):
    content_type_model = apps.get_model("contenttypes", "ContentType")
    permission_model = apps.get_model("auth", "Permission")

    for app_label, model, codename, name in CAPABILITIES:
        content_type, _ = content_type_model.objects.get_or_create(
            app_label=app_label,
            model=model,
        )
        permission_model.objects.update_or_create(
            content_type=content_type,
            codename=codename,
            defaults={"name": name},
        )


def reverse_permissions(apps, schema_editor):
    content_type_model = apps.get_model("contenttypes", "ContentType")
    permission_model = apps.get_model("auth", "Permission")

    for app_label, model, codename, _ in CAPABILITIES:
        content_type = content_type_model.objects.filter(
            app_label=app_label,
            model=model,
        ).first()
        if content_type:
            permission_model.objects.filter(
                content_type=content_type,
                codename=codename,
            ).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0009_normalize_subscription_catalogue"),
        ("academics", "0003_add_pass_mark_to_gradingcriteria"),
        ("students", "0003_studentprofile_guardian_email_otp_and_more"),
        ("staff", "0002_remove_formassignment_unique_active_form_tutor_per_term_staff_and_more"),
        ("attendance", "0002_alter_classattendancesession_calendar_day_and_more"),
        ("exams", "0001_initial"),
        ("communications", "0004_announcement_debtor_form_and_more"),
        ("finance", "0007_add_finance_security_event"),
    ]

    operations = [
        migrations.RunPython(seed_permissions, reverse_permissions),
    ]
