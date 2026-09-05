from django.db import migrations


FEATURE_UPDATES = {
    "grade_entry_excel": (
        "Grade Entry - Excel Import",
        "Import grades from a prepared Excel or CSV template.",
    ),
    "grade_entry_ai": (
        "AI-Assisted Grade Entry",
        "Use AI to read and digitize physical grade sheets for review before saving.",
    ),
    "ai_remarks": (
        "AI Narrative Remarks",
        "Generate draft qualitative student remarks with AI for teacher review.",
    ),
    "attendance_notification_sms": (
        "Attendance SMS Alerts",
        "Automatically send SMS alerts to guardians when attendance events are recorded.",
    ),
    "attendance_notification_email": (
        "Attendance Email Alerts",
        "Automatically send email alerts to guardians when attendance events are recorded.",
    ),
    "mock_exam_excel": (
        "Mock Exam - Excel Import",
        "Import mock examination results from a prepared Excel template.",
    ),
    "mock_upload_ai_capture": (
        "Mock Exam - AI Capture",
        "Use AI to read mock examination sheets for review before importing results.",
    ),
    "comm_email": (
        "Email Broadcasts",
        "Send manual email announcements to students and guardians.",
    ),
    "comm_sms": (
        "SMS Broadcasts",
        "Send manual SMS announcements to students and guardians.",
    ),
    "enrollment_excel": (
        "Enrollment - Excel Import",
        "Bulk-import student enrollment records from an Excel or CSV file.",
    ),
    "finance_online": (
        "Online Fee Payments",
        "Create online school-fee payment links through Paystack.",
    ),
}


def normalize_catalogue(apps, schema_editor):
    feature_model = apps.get_model("accounts", "SubscriptionFeature")
    for code, (name, description) in FEATURE_UPDATES.items():
        feature_model.objects.filter(code=code).update(
            name=name,
            description=description,
        )

    feature_model.objects.filter(
        code__in=["attendance_sms", "attendance_email"]
    ).delete()


def reverse_catalogue(apps, schema_editor):
    # The aliases were ambiguous duplicates and are intentionally not restored.
    pass


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0008_school_email_template_absent_and_more"),
    ]

    operations = [
        migrations.RunPython(normalize_catalogue, reverse_catalogue),
    ]
