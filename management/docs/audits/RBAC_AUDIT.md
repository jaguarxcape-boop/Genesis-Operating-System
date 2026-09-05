# Comprehensive RBAC System Security Audit & Architecture Blueprint

**Platform**: Genesis OS (Multi-Tenant SaaS School Operating System)  
**Scope**: Django REST Backend (`Website_Portal/`) & React Frontend (`PortalFrontEnd/`)  
**Audit Date**: September 4, 2026  
**Auditor**: Antigravity Autonomous Security & Architecture Agent  
**Status**: READ-ONLY AUDIT COMPLETE  
**Artifacts Produced**:
- `management/docs/audits/RBAC_AUDIT.md` (This document)
- `management/docs/audits/rbac_inventory.json` (Machine-readable inventory with 153 features, routes, and endpoints)

---

## Executive Summary

Genesis OS currently implements a hybrid, transitional access control model that combines:
1. **A legacy role column** (`User.role = ADMIN | STAFF | STUDENT | PARENT | SALES | AMBASSADOR`) evaluated via hardcoded strings in backend views and frontend guards.
2. **A multi-tenant custom role model** (`accounts.Role` and `User.roles` M2M) designed for fine-grained delegation.
3. **Django's standard Permission framework** (`auth.Permission`), where permissions are granted to `accounts.Role` instances and merged into the user session.

While the foundation for fine-grained role delegation exists in the data model, **the enforcement layer suffers from severe architectural divergence, broken permission discovery, hardcoded role gates, and extensive cosmetic frontend authorization**. 

### Key Findings Summary:
- **Zero Granular Enforcement in Finance**: Over 20 administrative finance endpoints only check `IsAuthenticated` on the backend. The complex frontend permission gates (`finance.view_chart_of_accounts`, `finance.view_general_ledger`, `finance.approve_adjustment`, etc.) are 100% cosmetic in the UI. Any authenticated student or teacher can invoke these endpoints directly via HTTP.
- **The "Bypass-All" Outer Gate Leak**: In `PortalFrontEnd/src/routes/index.jsx:268`, the parent route for all administrative pages sets `allowStaffWithPerms={true}`. Any staff member with *a single permission* bypasses this gate. Because 10+ critical child admin routes (Security Logs, Billing, Report Card Templates, Results Clearance, Mock Exams, Attendance) omit inner `requiredPermission` gates, delegated staff gain unauthorized access to pages they should not see.
- **ADMIN Wildcard Asymmetry**: `accounts/backends.py:109` automatically grants all permissions to users where `user.role == 'ADMIN'`. However, `MeSerializer` calls `obj.get_all_permissions()` (`portal/api/api_serializers.py:139`), which returns `[]` (empty list) for admins lacking custom roles.
- **Delegated Staff Crash (500 Error)**: Endpoints such as `AdminCommunicationSettingsView` (`portal/api/admin/attendance_views.py:66, 92`) access `request.user.admin_profile.school`. Non-admin staff users lack an `AdminProfile`, causing an unhandled `RelatedObjectDoesNotExist` 500 error when accessed by delegated users.
- **Stale Documentation (Finding M5 in system index)**: `docs/genesis-os-system-index.md:412` claims custom roles have no effect on authorization. This claim is outdated: `TenantModelBackend` does merge `user.roles.all()` permissions into `get_all_permissions()`. However, views rarely inspect these permissions.
- **Fail-Open Dynamic Permissions**: DRF's `HasRequiredPermission` (`portal/api/permissions.py:151`) returns `True` if a viewset action is not explicitly listed in `required_permissions`. In `DisciplinaryIncidentViewSet`, standard CRUD actions (`create`, `update`, `destroy`) are omitted from `required_permissions`, leaving them wide open to any authenticated user.
- **Obsolete Codename & Blacklist Paradox**: `RoleViewSet.permissions()` (`accounts/api/views.py:40-43`) actively blacklists permissions like `manage_curriculum`, `manage_academic_calendar`, and `manage_staff_assignments`. Yet `routeManifest.js:95, 163` and `routes/index.jsx:349` require those exact blacklisted permissions, rendering them impossible to delegate.
- **Payroll Endpoint Bypass**: `HasPayrollPermission` (`finance/payroll_views.py:15`) contains a hardcoded `return True` for all authenticated users, leaving payroll generation and approval completely unprotected.

---

## 1. Data Model & Storage Architecture

### 1.1 `accounts.Role` Model
- **File & Lines**: [`Website_Portal/accounts/models.py:134-160`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/models.py#L134-L160)
- **Class**: `class Role(TenantAwareModel):`
- **Fields**:
  - `school`: FK to `accounts.School` via `TenantAwareModel` ([`portal/mixins.py:84`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/portal/mixins.py#L84)).
  - `name`: `CharField(max_length=100)`.
  - `slug`: `SlugField(max_length=100)`.
  - `description`: `TextField(blank=True)`.
  - `permissions`: `ManyToManyField('auth.Permission', blank=True, related_name='tenant_roles')`.
  - `is_system_role`: `BooleanField(default=False)`.
  - `created_at`, `updated_at`: `DateTimeField(auto_now_add/now)`.
- **Tenant Scoping & Constraints**:
  - `unique_together = ('school', 'slug')` ([`accounts/models.py:151`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/models.py#L151)).
  - Roles are strictly scoped per school tenant.
- **Linking to Django `Permission`**:
  - Uses standard Django `auth.Permission` through the `permissions` M2M field.
  - Custom roles hold collections of `Permission` objects from various applications.

### 1.2 `accounts.User` Role Fields
- **File & Lines**: [`Website_Portal/accounts/models.py:250-288`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/models.py#L250-L288)
- **Legacy Primary Role**:
  - `User.Role(models.TextChoices)`: `ADMIN`, `STAFF`, `STUDENT`, `PARENT`, `SALES`, `AMBASSADOR` ([`accounts/models.py:250-257`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/models.py#L250-L257)).
  - `role = models.CharField(max_length=20, choices=Role.choices, default=Role.STUDENT)` ([`accounts/models.py:278-282`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/models.py#L278-L282)).
  - Stored as a single string column on the `portal_user` table.
- **Custom Delegated Roles**:
  - `roles = models.ManyToManyField('accounts.Role', blank=True, related_name='users')` ([`accounts/models.py:287`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/models.py#L287)).
  - Stored via intermediate table `portal_user_roles`.
- **Database Migrations**:
  - Created in initial migration: [`Website_Portal/accounts/migrations/0001_initial.py:95-116`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/migrations/0001_initial.py#L95-L116).
  - Cross-tenant FK safety enforced via `TenantAwareModel.save()` calling `full_clean()`.

---

## 2. Server-Side Authorization & Enforcement

### 2.1 `TenantModelBackend` Mechanics
- **File & Lines**: [`Website_Portal/accounts/backends.py:5-119`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/backends.py#L5-L119)
- **Merging Custom Role Permissions**:
  - Lines 92-103 implement `get_all_permissions(self, user_obj, obj=None)`:
    ```python
    perms = super().get_all_permissions(user_obj, obj)
    for role in user_obj.roles.all():
        for perm in role.permissions.all():
            perms.add(f"{perm.content_type.app_label}.{perm.codename}")
    return perms
    ```
  - Note: Line 93 specifies `if obj is not None: return set()`. Object-level permission checks return empty sets.
- **The ADMIN Auto-Grant Wildcard**:
  - Line 109 in `has_perm`:
    ```python
    if getattr(user_obj, 'role', None) == 'ADMIN':
        return True
    ```
  - Line 116 in `has_module_perms`:
    ```python
    if getattr(user_obj, 'role', None) == 'ADMIN':
        return True
    ```
  - **Security Impact**: Any user with `role == 'ADMIN'` passes all `user.has_perm()` and `user.has_module_perms()` checks regardless of what permissions exist or are assigned.

### 2.2 Census of Backend Permission Classes
Across the entire backend, the following permission classes are defined and enforced:

| Permission Class | Location | Logic / Gating |
|---|---|---|
| `HasRequiredPermission` | [`portal/api/permissions.py:132-159`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/portal/api/permissions.py#L132-L159) | Reads `view.required_permissions[action]`. If ADMIN, returns `True`. If action not in dict, **returns True (fail-open)**. Otherwise calls `user.has_perm(p)`. |
| `HasSchoolManagementPermission` | [`portal/api/permissions.py:94-106`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/portal/api/permissions.py#L94-L106) | Checks `is_admin_or_manager(user)`. Returns True if ADMIN or holds `staff.manage_staff_records`, `academics.manage_academics`, `academics.manage_curriculum`, `accounts.manage_school_settings`, `finance.manage_fee_structures`. |
| `IsAdminOrManagerReadOnly` | [`portal/api/permissions.py:108-130`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/portal/api/permissions.py#L108-L130) | Full access for ADMIN or `is_admin_or_manager(user)`. Read-only (`SAFE_METHODS`) for `user.role == 'STAFF'`. Blocks all others. |
| `IsTeacherUser` | [`portal/api/permissions.py:29-40`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/portal/api/permissions.py#L29-L40) | Requires `user.is_authenticated`, `user.role == 'STAFF'`, and `hasattr(user, 'staff_profile')`. |
| `IsAcademicSessionActive` | [`portal/api/permissions.py:42-92`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/portal/api/permissions.py#L42-L92) | Blocks access if no active academic year exists. ADMIN users bypass inactive checks. Mutations blocked on ARCHIVED years. |
| `VisionExtractionPermission` | [`portal/api/permissions.py:161-185`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/portal/api/permissions.py#L161-L185) | Allows `is_superuser`, `ADMIN`, `STAFF` with `staff_profile`, or `academics.manage_academics`. |
| `HasSubscriptionFeature(code)`| [`portal/api/permissions.py:186-200`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/portal/api/permissions.py#L186-L200) | Verifies tenant subscription plan includes feature code. |
| `CanManageAcademics` | [`academics/view_common.py:93-112`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/academics/view_common.py#L93-L112) | ADMIN, or `academics.manage_academics`, `academics.manage_curriculum`, `academics.manage_academic_calendar`. |
| `CanManageTimetables` | [`academics/view_common.py:114-131`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/academics/view_common.py#L114-L131) | ADMIN, or `academics.manage_timetables`, `staff.manage_staff_assignments`. |
| `CanManageAcademicsOrTeacherReadOnly` | [`academics/view_common.py:133-158`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/academics/view_common.py#L133-L158) | Write access for ADMIN or `manage_academics` perms. Read access for any `STAFF`. |
| `IsTeacherOrAdminPermission` | [`academics/view_common.py:52-64`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/academics/view_common.py#L52-L64) | Authenticated and `role in ['ADMIN', 'TEACHER']`. |
| `InternalAdminPermission` | [`academics/view_common.py:66-74`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/academics/view_common.py#L66-L74) | Authenticated and `role == 'ADMIN'`. |
| `HasPayrollPermission` | [`finance/payroll_views.py:8-15`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/finance/payroll_views.py#L8-L15) | **Dead check: returns `True` unconditionally for any authenticated user.** |
| `CanManageCommunications` | [`communications/views.py:37-59`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/communications/views.py#L37-L59) | Safe methods open. Writes open to ADMIN, superuser, and **any user with `role == 'STAFF'` (bypassing perms)**. |

### 2.3 Census of `required_permissions` Maps in Backend
Only 6 ViewSets and 2 APIViews define `required_permissions`:

1. `UserViewSet` ([`accounts/views.py:65-75`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/views.py#L65-L75)):
   - `list`, `retrieve`, `pending`, `approve`, `approve_all`, `create`, `update`, `partial_update`, `destroy`:
     `['accounts.manage_users_roles', 'students.manage_student_records', 'staff.manage_staff_records']`
2. `RoleViewSet` ([`accounts/api/views.py:19-27`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/api/views.py#L19-L27)):
   - `list`, `retrieve`: `['accounts.manage_users_roles', 'students.manage_student_records', 'staff.manage_staff_records']`
   - `permissions`, `create`, `update`, `partial_update`, `destroy`: `['accounts.manage_users_roles']`
3. `StaffProfileViewSet` ([`staff/views.py:22-30`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/staff/views.py#L22-L30)):
   - `list`, `retrieve`, `create`, `update`, `partial_update`, `destroy`, `bulk_import`: `['staff.manage_staff_records']`
4. `StudentProfileViewSet` ([`students/views.py:43-50`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/students/views.py#L43-L50)):
   - `list`, `retrieve`: `['students.view_studentprofile', 'students.manage_student_records', 'students.manage_student_discipline', 'accounts.manage_admissions']`
   - `create`, `update`, `partial_update`, `destroy`: `['students.manage_student_records', 'accounts.manage_admissions']`
5. `DisciplinaryIncidentViewSet` ([`students/views.py:391-396`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/students/views.py#L391-L396)):
   - `bulk_log`, `resolve_incident`, `analytics`, `export_report`: `'students.manage_student_discipline'`
   - *CRITICAL*: Standard actions `list`, `retrieve`, `create`, `update`, `destroy` are omitted, making them **fail-open**.
6. `ConductTransactionViewSet` ([`students/views.py:708-710`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/students/views.py#L708-L710)):
   - `log_merit`: `'students.manage_student_discipline'` (all other actions fail-open).
7. `DisciplinaryAppealTaskViewSet` ([`students/views.py:770-772`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/students/views.py#L770-L772)):
   - `resolve_appeal`: `'students.manage_student_discipline'` (all other actions fail-open).
8. `BankAccountViewSet` ([`finance/bank_views.py:20-27`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/finance/bank_views.py#L20-L27)):
   - `list`, `retrieve`: `['finance.access']` (Phantom permission).
   - `create`, `update`, `partial_update`, `destroy`: `['finance.manage_bank_accounts']` (Phantom permission).
9. `FinanceSettingsView` ([`finance/settings_views.py:14-18`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/finance/settings_views.py#L14-L18)):
   - `GET`: `[]`
   - `PUT`, `PATCH`: `['manage_school_settings']` (Unprefixed string; fails in `ModelBackend`).

---

## 3. API Surface & Permission Discovery

### 3.1 Role CRUD API
- **File & Lines**: [`Website_Portal/accounts/api/views.py:14-90`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/api/views.py#L14-L90)
- **ViewSet**: `class RoleViewSet(viewsets.ModelViewSet):`
- **Endpoints**:
  - `GET /api/admin/accounts/roles/` — List tenant roles.
  - `POST /api/admin/accounts/roles/` — Create a custom role.
  - `GET /api/admin/accounts/roles/{id}/` — Retrieve role details.
  - `PUT/PATCH /api/admin/accounts/roles/{id}/` — Update role & permissions.
  - `DELETE /api/admin/accounts/roles/{id}/` — Delete custom role (system roles protected in [`RoleSerializer.validate:255`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/api/serializers.py#L255)).
  - `GET /api/admin/accounts/roles/permissions/` — List assignable permissions.
- **Serializers**:
  - `RoleSerializer` ([`accounts/api/serializers.py:212-282`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/api/serializers.py#L212-L282)).
  - `PermissionSerializer` ([`accounts/api/serializers.py:201-209`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/api/serializers.py#L201-L209)).
- **Permission Ceiling Enforcement**:
  - Enforced in `RoleSerializer.validate_permissions` ([`accounts/api/serializers.py:237-248`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/api/serializers.py#L237-L248)):
    Non-admin users cannot grant any permission string that is not returned by `user.get_all_permissions()`.

### 3.2 Flaws in the "All Assignable Permissions" Action
`RoleViewSet.permissions()` action ([`accounts/api/views.py:32-65`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/api/views.py#L32-L65)) suffers from four structural flaws:

1. **Explicit Exclusion of Finance**:
   While `"finance"` is included in `app_level_apps` ([`accounts/api/views.py:38`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/api/views.py#L38)), the logic exclusively harvests `model._meta.permissions`. None of the finance models define custom `Meta.permissions`. As a result, **zero finance permissions are returned by the endpoint**. Admins cannot delegate any finance access.
2. **Total Omission of Communications**:
   The `communications` app is not included in `app_level_apps` ([`accounts/api/views.py:36-39`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/api/views.py#L36-L39)). Model permissions like `communications.send_announcement` and `communications.manage_sms_credit` are invisible in the UI.
3. **Blacklisting Active Frontend Dependencies**:
   Lines 40-43 exclude `manage_academic_calendar`, `manage_curriculum`, `manage_staff_assignments`, and `manage_admissions` as "obsolete". Yet `routeManifest.js:95, 163` and `routes/index.jsx:349` require these exact permissions. Staff can never be granted access to these routes through custom roles.
4. **Ignoring Standard CRUD Permissions**:
   Standard Django model permissions (`view_*`, `add_*`, `change_*`, `delete_*`) are completely ignored.

---

## 4. Frontend Architecture & Enforcement Flow

### 4.1 `ProtectedRoute` Component
- **File & Lines**: [`PortalFrontEnd/src/components/Layout/ProtectedRoute.jsx:17-99`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/components/Layout/ProtectedRoute.jsx#L17-L99)
- **Role Evaluation**:
  ```javascript
  let hasRole = requiredRole
    ? Array.isArray(requiredRole)
      ? requiredRole.includes(user.role)
      : user.role === requiredRole
    : true;
  ```
- **The Staff Bypass Vulnerability** (Lines 55-60):
  ```javascript
  if (!hasRole && allowStaffWithPerms && user.role === 'STAFF') {
    const permissions = user?.permissions || [];
    if (permissions.length > 0) {
      hasRole = true;
    }
  }
  ```
  **Critical Flaw**: If `allowStaffWithPerms={true}`, *any* permission granted to a staff member (even `students.view_studentprofile`) satisfies `hasRole = true` and unlocks the parent layout.
- **The ADMIN Bypass Shortcut** (Lines 76-78):
  ```javascript
  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser;
  let isGranted = isSuperOrAdmin;
  ```
  Admins bypass all `requiredPermission` gates automatically.
- **Permission Checking** (Lines 80-85):
  Checks if `requiredPermission` is in `user.permissions` or satisfied by `useAuthStore.getState().hasPermission(perm)`.

### 4.2 Route Manifest & Sidebar Gating
- **Manifest**: [`PortalFrontEnd/src/routes/routeManifest.js:41-194`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/routes/routeManifest.js#L41-L194) (`ADMIN_ROUTE_MANIFEST`).
- **Sidebar Integration**: [`PortalFrontEnd/src/components/Layout/Sidebar.jsx:113-141`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/components/Layout/Sidebar.jsx#L113-L141).
  - Renders a "Delegated Management" section for staff holding permissions:
    ```javascript
    ADMIN_ROUTE_MANIFEST.filter(item => item.showInSidebar).map(item => {
      if (!hasRoutePermission(user, item.requiredPermissions)) return null;
      // ... renders link
    })
    ```
- **Asymmetry with `AdminNav`**:
  `AdminNav` in `Sidebar.jsx:320-375` hardcodes links to Command Center, System Calibrations, Security Logs, Enrollment Hub, Academics Core, Academic Records, Report Card Templates, Mock Exams, and Attendance without checking `hasRoutePermission`.
- **`authStore.hasPermission`**:
  [`PortalFrontEnd/src/store/authStore.js:27-33`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/store/authStore.js#L27-L33):
  ```javascript
  hasPermission: (permString) => {
    const user = get().user;
    if (!user) return false;
    if (user.role === 'ADMIN') return true;
    return user.permissions?.includes(permString) || false;
  }
  ```
- **Session Hydration**:
  `authStore.fetchUserData()` ([`authStore.js:141-176`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/store/authStore.js#L141-L176)) calls `/api/auth/me/`. Serializer `MeSerializer` ([`portal/api/api_serializers.py:139`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/portal/api/api_serializers.py#L139)) returns `sorted(list(obj.get_all_permissions()))` into `user.permissions`.

---

## 5. Comprehensive Feature & Endpoint Inventory

The complete inventory is serialized in [`management/docs/audits/rbac_inventory.json`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/management/docs/audits/rbac_inventory.json) (153 entries). The table below highlights critical routes and API endpoints across each major operational domain:

| Domain / Feature | Path / Endpoint | Frontend Gate | Required Permissions | Backend Gate | Assignable Today? | Gap Status |
|---|---|---|---|---|---|---|
| **Auth: Current User** | `/api/auth/me/` | `none` | None | `IsAuthenticated` | N/A | `none` |
| **Admin: Dashboard** | `/admin/dashboard` | `requiredRole` | `ADMIN` (Staff bypass) | `DashboardView` (`role == 'ADMIN'`) | No | `admin_wildcard` |
| **Admin: Security Logs** | `/admin/security-logs` | `none` (Leaked) | `accounts.view_security_logs` (Manifest) | `AdminSecurityLogsView` (`role != 'ADMIN'` check) | No | `frontend_only` |
| **Admin: Roles** | `/admin/roles` | `requiredPermission` | `accounts.manage_users_roles` | `RoleViewSet` (`HasRequiredPermission`) | Yes | `none` |
| **Admin: People** | `/admin/people` | `requiredPermission` | `staff.manage_staff_records`, `students.manage_student_records` | `UserViewSet` (`HasRequiredPermission`) | Yes | `none` |
| **Admin: Academics Core** | `/admin/academics` | `requiredPermission` | `academics.manage_academics` | `AcademicYearViewSet` (`CanManageAcademicCalendar`) | Yes | `none` |
| **Admin: Timetables** | `/admin/assignments` | `requiredPermission` | `academics.manage_timetables` | `TimetableViewSet` (`HasSchoolManagementPermission`) | No | `backend_only` |
| **Admin: Enrollments** | `/admin/enrollments` | `requiredPermission` | `students.manage_student_records` | `StudentEnrollmentViewSet` (`IsAdminOrManagerReadOnly`) | No | `backend_only` |
| **Admin: Disciplinary** | `/admin/disciplinary` | `requiredPermission` | `students.manage_student_discipline` | `DisciplinaryIncidentViewSet` (Fail-open CRUD) | Yes | `ungated` |
| **Admin: Report Card Templates**| `/admin/report-card-templates` | `none` (Leaked) | `academics.manage_academics` (Manifest) | `AdminReportCardTemplatesView` (`IsAuthenticated` only) | No | `ungated` |
| **Admin: Mock Exams** | `/admin/mock-exams` | `none` (Leaked) | `exams.manage_mock_exams` (Manifest) | `MockExaminationViewSet` (`IsAdminOrManagerReadOnly`) | No | `backend_only` |
| **Admin: Attendance Review** | `/admin/attendance-review` | `none` (Leaked) | `attendance.manage_attendance` (Intended) | `AdminAttendanceReviewView` (`role != 'ADMIN'` check) | No | `admin_wildcard` |
| **Admin: Attendance Config** | `/admin/attendance-config` | `none` (Leaked) | `attendance.manage_attendance` (Intended) | `AdminCommunicationSettingsView` (500 crash on staff) | No | `ungated` |
| **Finance: Hub** | `/admin/finance/hub` | `requiredPermission` | `finance.view_dashboard` | `FinanceDashboardWidgetsAPIView` (`IsAuthenticated` only) | No | `frontend_only` |
| **Finance: Settings** | `/admin/finance/settings` | `requiredPermission` | `finance.manage_finance_settings` | `FinanceSettingsView` (Buggy unprefixed perm) | No | `frontend_only` |
| **Finance: Fee Categories** | `/api/finance/fee-categories/` | `requiredPermission` | `finance.view_fee_categories` | `FeeCategoryViewSet` (`IsAuthenticated` only) | No | `frontend_only` |
| **Finance: Fee Structures** | `/api/finance/fee-structures/` | `requiredPermission` | `finance.view_fee_structures` | `FeeStructureViewSet` (`IsAuthenticated` only) | No | `frontend_only` |
| **Finance: Student Charges** | `/api/finance/student-charges/` | `requiredPermission` | `finance.view_student_charges` | `StudentChargeViewSet` (`IsAuthenticated` only) | No | `frontend_only` |
| **Finance: Payments** | `/api/finance/payments/` | `requiredPermission` | `finance.manage_collections`, `record_payment` | `StudentPaymentViewSet` (`IsAuthenticated` only) | No | `frontend_only` |
| **Finance: Cashier Sessions** | `/api/finance/cashier-sessions/` | `requiredPermission` | `finance.open_cash_session` | `CashierSessionViewSet` (`IsAuthenticated` only) | No | `frontend_only` |
| **Finance: Adjustments** | `/api/finance/adjustments/` | `requiredPermission` | `finance.create_adjustment`, `approve_adjustment` | `FinancialAdjustmentViewSet` (`IsAuthenticated` only) | No | `frontend_only` |
| **Finance: Bank Accounts** | `/api/finance/bank-accounts/` | `requiredPermission` | `finance.view_bank_accounts` | `BankAccountViewSet` (`finance.access` phantom) | No | `frontend_only` |
| **Finance: Gateways** | `/api/finance/payment-gateways/`| `requiredPermission` | `finance.manage_payment_gateways` | `PaymentGatewayViewSet` (`IsAuthenticated` only) | No | `frontend_only` |
| **Finance: Payroll Periods** | `/api/finance/payroll-periods/` | `none` | None | `HasPayrollPermission` (Always True) | No | `ungated` |
| **Comms: Announcements** | `/api/communications/announcements/`| `none` | None | `CanManageCommunications` (All STAFF allowed) | No | `ungated` |
| **Teacher: Grade Submit** | `/api/teacher/grades/submit/` | `requiredRole` | None (Teacher only) | `TeacherGradeSubmitView` (`IsTeacherUser`) | No | `none` |
| **Teacher: Bulk Attendance** | `/api/teacher/attendance/bulk/` | `requiredRole` | None (Teacher only) | `TeacherBulkAttendanceView` (`IsTeacherUser`) | No | `none` |

---

## 6. Identified Risks, Flaws & Anti-patterns

### Flaw 1: Cosmetic Security in Finance Module (CRITICAL)
- **Location**: [`Website_Portal/finance/billing_views.py:103`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/finance/billing_views.py#L103), [`gateway_views.py:112`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/finance/gateway_views.py#L112), [`cashier_views.py:63`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/finance/cashier_views.py#L63), [`payment_views.py:85`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/finance/payment_views.py#L85).
- **Detail**: Every ViewSet in `finance/` specifies only `permission_classes = [IsAuthenticated]`. Meanwhile, `PortalFrontEnd/src/routes/index.jsx:279-330` specifies 18 distinct permissions (`finance.view_dashboard`, `finance.view_chart_of_accounts`, `finance.approve_adjustment`, etc.).
- **Impact**: Any authenticated user can issue raw HTTP requests to record payments, approve adjustments, modify payment gateways, and alter fee structures.

### Flaw 2: The Outer Layout Gate Authorization Leak (HIGH)
- **Location**: [`PortalFrontEnd/src/routes/index.jsx:268`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/routes/index.jsx#L268).
- **Detail**: The admin layout route uses `<ProtectedRoute requiredRole="ADMIN" allowStaffWithPerms={true}>`. Any staff member with any permission passes this check. Ten child routes ([`lines 274, 353, 355, 357, 358, 359, 360, 361, 362, 364`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/routes/index.jsx#L274)) lack inner `requiredPermission` gates.
- **Impact**: Delegated staff gain access to pages such as Subscription & Billing, Report Card Template Gallery, Security Logs, and Results Clearance.

### Flaw 3: Hardcoded Admin Profile Crash Bug (HIGH)
- **Location**: [`Website_Portal/portal/api/admin/attendance_views.py:66, 92, 181, 397, 594`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/portal/api/admin/attendance_views.py#L66).
- **Detail**: Views execute `school = request.user.admin_profile.school`.
- **Impact**: If a delegated staff member attempts to manage communication settings or review attendance, accessing `admin_profile` throws a `RelatedObjectDoesNotExist` exception, returning a 500 Internal Server Error.

### Flaw 4: Fail-Open `HasRequiredPermission` Implementation (HIGH)
- **Location**: [`Website_Portal/portal/api/permissions.py:151-152`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/portal/api/permissions.py#L151-L152).
- **Detail**:
  ```python
  if not required_perm:
      return True
  ```
  If a ViewSet action is omitted from the `required_permissions` dictionary, access is granted to anyone authenticated.
- **Impact**: `DisciplinaryIncidentViewSet`, `ConductTransactionViewSet`, and `DisciplinaryAppealTaskViewSet` leave standard CRUD operations unguarded.

### Flaw 5: Phantom Permissions & Disconnects (MEDIUM)
- **Location**: [`PortalFrontEnd/src/routes/routeManifest.js:190`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/routes/routeManifest.js#L190), [`routes/index.jsx:354`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/PortalFrontEnd/src/routes/index.jsx#L354), [`finance/bank_views.py:21-26`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/finance/bank_views.py#L21-L26).
- **Detail**:
  - `accounts.view_security_logs` does not exist in Django permissions (`accounts.SecurityAuditLog` has standard name `accounts.view_securityauditlog`).
  - `manage_disputes` lacks an app prefix.
  - `finance.access` and `finance.manage_bank_accounts` do not exist in Django permissions.
  - `finance/settings_views.py:16` specifies `'manage_school_settings'` without the `'accounts.'` prefix, causing `user.has_perm()` to fail for non-admins.

### Flaw 6: Stale Architectural Claims (LOW)
- **Location**: [`docs/genesis-os-system-index.md:412`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/docs/genesis-os-system-index.md#L412) (Finding M5).
- **Detail**: Documents claim that custom roles on `User` are unused dead code. In reality, `TenantModelBackend` ([`accounts/backends.py:98-101`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/backends.py#L98-L101)) does merge custom role permissions into `user.get_all_permissions()`. The breakdown is not in the data model, but in the lack of view enforcement.

---

## 7. Concrete Architecture Blueprint & Recommendations

To transform Genesis OS into a secure, delegated multi-tenant system where administrators can assign fine-grained permissions to teachers and staff, implement the following four-part architectural plan:

### 7.1 Component 1: Central Permission Registry
Create a unified permission registry in `Website_Portal/portal/permissions_registry.py` that acts as the single source of truth for all assignable capabilities.

```python
# Website_Portal/portal/permissions_registry.py

PERMISSIONS_REGISTRY = {
    "academics": [
        ("manage_academics", "Can manage academic sessions, terms, and core calendars"),
        ("manage_timetables", "Can manage class schedules, timetables, and assignments"),
        ("manage_grades", "Can view and verify institutional grade entries"),
        ("manage_department_grades", "Can oversee department-specific grade records"),
    ],
    "accounts": [
        ("manage_school_settings", "Can manage school profile, grading scales, and settings"),
        ("manage_users_roles", "Can manage user accounts and custom role definitions"),
        ("view_security_logs", "Can inspect security audit logs"),
    ],
    "students": [
        ("manage_student_records", "Can manage student profiles, enrollments, and admissions"),
        ("manage_student_discipline", "Can log and resolve disciplinary incidents"),
    ],
    "staff": [
        ("manage_staff_records", "Can manage staff profiles and employment records"),
        ("manage_staff_assignments", "Can assign teachers to subjects and form classes"),
    ],
    "attendance": [
        ("manage_attendance", "Can review daily attendance and dispatch alerts"),
    ],
    "exams": [
        ("manage_mock_exams", "Can manage mock exam series, scales, and results"),
    ],
    "communications": [
        ("manage_announcements", "Can create and publish broadcast announcements"),
        ("manage_sms_credit", "Can view and top up SMS communication credits"),
    ],
    "finance": [
        ("view_dashboard", "Can view financial KPI widgets and overview"),
        ("manage_billing", "Can configure fee structures and generate charges"),
        ("manage_collections", "Can operate cashier sessions and record fee payments"),
        ("view_student_accounts", "Can inspect student ledger balances and statements"),
        ("manage_student_accounts", "Can apply fee waivers and financial adjustments"),
        ("manage_bank_accounts", "Can configure institution bank and MoMo accounts"),
        ("manage_finance_settings", "Can configure payment gateways and fiscal settings"),
        ("view_reports", "Can generate financial and trial balance reports"),
    ]
}
```

- Update `RoleViewSet.permissions()` ([`accounts/api/views.py:32-65`](file:///c:/Users/user/Documents/GitHub/Genesis-Operating-System-master/Website_Portal/accounts/api/views.py#L32-L65)) to query the database permissions matching `PERMISSIONS_REGISTRY`.
- Create a data migration in `accounts` to ensure all custom permissions in `PERMISSIONS_REGISTRY` exist in `auth_permission`.

### 7.2 Component 2: Fail-Closed Declarative Backend Enforcement
1. **Fix `HasRequiredPermission`**:
   Update `portal/api/permissions.py:151` to **fail-closed**:
   ```python
   if not required_perm:
       # If action is not defined in required_permissions, fail-closed!
       return False
   ```
2. **Standardize `required_permissions` Across ViewSets**:
   Equip all ViewSets in `finance/`, `academics/`, `students/`, and `staff/` with `permission_classes = [IsAuthenticated, HasRequiredPermission]` and complete action mappings.
3. **Resolve `admin_profile` Assumption**:
   Replace `request.user.admin_profile.school` across all views in `portal/api/admin/attendance_views.py` with:
   ```python
   from portal.tenant_context import get_current_school
   school = get_current_school() or request.user.school
   ```

### 7.3 Component 3: Frontend Manifest & Route Alignment
1. **Per-Route Guarding in `routes/index.jsx`**:
   Remove `allowStaffWithPerms={true}` from the outer admin layout route in `PortalFrontEnd/src/routes/index.jsx:268`. Instead, wrap each child admin route with `<ProtectedRoute requiredPermission="...">` using canonical strings from `PERMISSIONS_REGISTRY`.
2. **Automated Manifest Synchronization**:
   Update `routeManifest.js` to export exact permission arrays matching `PERMISSIONS_REGISTRY`. Ensure every sidebar link and route guard references `routeManifest.js` rather than maintaining duplicate strings.

### 7.4 Component 4: Seed Default Roles & Backfill Migration
Create a management command `python manage.py seed_system_roles` to seed default delegated roles for schools:
- **Vice Principal / Academic Director**: Assigned `academics.*`, `staff.manage_staff_assignments`, `students.manage_student_records`.
- **Bursar / Accountant**: Assigned `finance.*`, `students.manage_student_records`.
- **Disciplinary Master**: Assigned `students.manage_student_discipline`, `attendance.manage_attendance`.
- **Admissions Officer**: Assigned `students.manage_student_records`.

---

## Conclusion & Verification

This audit demonstrates that the core multi-tenancy model and role relationship are structurally sound, but enforcement has drifted between the backend DRF layer and the React frontend. By implementing the Central Permission Registry and switching from hardcoded string role gates to declarative `HasRequiredPermission` checks, Genesis OS can achieve secure, delegated, fine-grained access control across all institutional features.
