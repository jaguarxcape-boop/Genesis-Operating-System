"""Canonical delegated capabilities exposed to school administrators."""

CAPABILITY_REGISTRY = {
    "academics.manage_academics": {
        "domain": "Academics",
        "label": "Manage Academics",
        "description": "Manage academic years, terms, departments, forms, and subjects.",
        "content_type": ("academics", "academicyear"),
    },
    "academics.manage_timetables": {
        "domain": "Academics",
        "label": "Manage Timetables",
        "description": "Manage timetables and teaching assignments.",
        "content_type": ("academics", "timetable"),
        "grants": [
            ("staff", "view_staff_records"),
        ],
    },
    "academics.manage_grading": {
        "domain": "Academics",
        "label": "Manage Grading",
        "description": "Manage grades, grading criteria, and report-card preparation.",
        "content_type": ("academics", "graderesult"),
    },
    "exams.manage_mock_exams": {
        "domain": "Academics",
        "label": "Manage Mock Exams",
        "description": "Manage mock examinations and candidate results.",
        "content_type": ("exams", "mockexamination"),
    },
    "students.manage_admissions_records": {
        "domain": "Students",
        "label": "Manage Admissions and Records",
        "description": "Manage student admissions, enrollment, and core records.",
        "content_type": ("students", "studentenrollment"),
        "grants": [
            ("students", "manage_admissions_records"),
            ("students", "manage_student_records"),
            ("students", "view_student_records"),
            ("accounts", "manage_admissions"),
        ],
    },
    "students.manage_discipline": {
        "domain": "Students",
        "label": "Manage Discipline",
        "description": "Manage incidents, conduct records, and disciplinary follow-up.",
        "content_type": ("students", "disciplinaryincident"),
    },
    "staff.manage_staff": {
        "domain": "Staff",
        "label": "Manage Staff",
        "description": "Manage staff profiles and employment records.",
        "content_type": ("staff", "staffprofile"),
        "grants": [
            ("staff", "manage_staff"),
            ("staff", "manage_staff_records"),
            ("staff", "view_staff_records"),
            ("staff", "manage_staff_assignments"),
        ],
    },
    "finance.manage_collections": {
        "domain": "Finance",
        "label": "Manage Collections & Tills",
        "description": "Manage cashier sessions, payments, receipts, and till shifts.",
        "content_type": ("finance", "cashiersession"),
        "grants": [
            ("finance", "access"),
            ("finance", "open_cash_session"),
            ("finance", "close_cash_session"),
            ("finance", "review_cash_session"),
            ("finance", "view_cashier_sessions"),
            ("finance", "manage_collections"),
            ("finance", "view_student_accounts"),
        ],
    },
    "finance.manage_billing": {
        "domain": "Finance",
        "label": "Manage Billing & Fees",
        "description": "Manage fee categories, fee structures, charges, and invoices.",
        "content_type": ("finance", "feestructure"),
        "grants": [
            ("finance", "access"),
            ("finance", "manage_billing"),
            ("finance", "view_student_accounts"),
        ],
    },
    "finance.manage_student_accounts": {
        "domain": "Finance",
        "label": "Manage Student Accounts & Ledgers",
        "description": "Manage student ledgers, waivers, and financial adjustments.",
        "content_type": ("finance", "studentfinancialprofile"),
        "grants": [
            ("finance", "access"),
            ("finance", "view_student_accounts"),
            ("finance", "manage_student_accounts"),
            ("finance", "view_student_financial_profile"),
            ("finance", "view_student_statements"),
        ],
    },
    "finance.manage_accounting_reports": {
        "domain": "Finance",
        "label": "Manage Accounting & Banking",
        "description": "Manage bank records, cashbook, cash positions, and accounting reports.",
        "content_type": ("finance", "bankaccount"),
        "grants": [
            ("finance", "access"),
            ("finance", "manage_bank_accounts"),
            ("finance", "view_cashbook"),
            ("finance", "manage_cashbook"),
            ("finance", "view_reports"),
            ("finance", "export_reports"),
            ("finance", "view_dashboard"),
            ("finance", "view_audit_logs"),
        ],
    },
    "finance.approve_expenses": {
        "domain": "Finance",
        "label": "Approve Expenses & Disbursements",
        "description": "Authorize expenditures, approve expense requisitions, and settle disputes.",
        "content_type": ("finance", "financesettings"),
        "grants": [
            ("finance", "access"),
            ("finance", "view_expenses"),
            ("finance", "manage_expenses"),
            ("finance", "approve_expenses"),
            ("finance", "manage_disputes"),
            ("finance", "manage_finance_settings"),
        ],
    },
    "finance.manage_payroll": {
        "domain": "Finance",
        "label": "Manage Payroll & Salaries",
        "description": "Manage salaries, payroll periods, runs, and approvals.",
        "content_type": ("finance", "payrollrun"),
        "grants": [
            ("finance", "access"),
            ("finance", "manage_payroll"),
        ],
    },
    "attendance.manage_attendance": {
        "domain": "Operations",
        "label": "Manage Attendance",
        "description": "Review attendance registers, corrections, and attendance alerts.",
        "content_type": ("attendance", "classattendancesession"),
    },
    "communications.manage_communications": {
        "domain": "Operations",
        "label": "Manage Communications",
        "description": "Create and send school announcements and broadcasts.",
        "content_type": ("communications", "announcement"),
    },
    "accounts.manage_roles_users": {
        "domain": "Executive Control",
        "label": "Manage Roles and Users",
        "description": "Manage staff accounts, delegated roles, and user assignments.",
        "content_type": ("accounts", "role"),
    },
    "accounts.manage_school_settings": {
        "domain": "Executive Control",
        "label": "Manage School Settings",
        "description": "Manage school profile, institutional settings, and calibration.",
        "content_type": ("accounts", "school"),
    },
}


def get_all_capabilities():
    return [
        {"code": code, **details}
        for code, details in CAPABILITY_REGISTRY.items()
    ]


def get_capabilities_by_domain():
    grouped = {}
    for capability in get_all_capabilities():
        grouped.setdefault(capability["domain"], []).append(capability)
    return grouped


def resolve_permission_codename(app_label, codename):
    code = f"{app_label}.{codename}"
    if code not in CAPABILITY_REGISTRY:
        raise KeyError(f"Unknown delegated capability: {code}")
    return code


def get_allowed_permission_codenames() -> set:
    """
    Returns a set of all canonical capability strings (e.g. 'finance.manage_collections')
    plus all granular permission strings granted by them (e.g. 'finance.manage_bank_accounts').
    """
    allowed = set(CAPABILITY_REGISTRY.keys())
    for details in CAPABILITY_REGISTRY.values():
        for grant in details.get("grants", []):
            allowed.add(f"{grant[0]}.{grant[1]}")
    return allowed


def expand_permissions_with_grants(permissions):
    """
    Given an iterable of Permission objects, expands any assigned canonical capabilities
    to include all underlying granted Permission objects found in the database.
    Returns a list of Permission objects.
    """
    from django.contrib.auth.models import Permission
    from django.db.models import Q

    perm_map = {f"{p.content_type.app_label}.{p.codename}": p for p in permissions}
    
    needed_grants = set()
    for code, p in list(perm_map.items()):
        if code in CAPABILITY_REGISTRY:
            for grant in CAPABILITY_REGISTRY[code].get("grants", []):
                grant_str = f"{grant[0]}.{grant[1]}"
                if grant_str not in perm_map:
                    needed_grants.add((grant[0], grant[1]))

    if needed_grants:
        q_filter = Q()
        for app_label, codename in needed_grants:
            q_filter |= Q(content_type__app_label=app_label, codename=codename)
        
        granted_perms = Permission.objects.filter(q_filter).select_related('content_type')
        for gp in granted_perms:
            perm_map[f"{gp.content_type.app_label}.{gp.codename}"] = gp

    return list(perm_map.values())
