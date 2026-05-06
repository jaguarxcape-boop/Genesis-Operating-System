# HOD (Head of Department) Data Structure and Exposure - Django Backend Analysis

## 1. HOD Model Definition

### **1.1 TeacherProfile Model - Designation Field**
**File:** [Website_Portal/staff/models.py](Website_Portal/staff/models.py#L65)

```python
class TeacherProfile(TenantAwareModel):
    # ... other fields ...
    
    class Designation(models.TextChoices):
        SUBJECT_TEACHER = 'SUBJECT_TEACHER', 'Subject Teacher'
        CLASS_TEACHER = 'CLASS_TEACHER', 'Class Teacher'
        HOD = 'HOD', 'Head of Department (HOD)'  # Line 65
        VICE_PRINCIPAL = 'VICE_PRINCIPAL', 'Vice Principal'
        PRINCIPAL = 'PRINCIPAL', 'Principal'
        ADMIN_STAFF = 'ADMIN_STAFF', 'Administrative Staff'
        OTHER = 'OTHER', 'Other'
    
    designation = models.CharField(
        max_length=50, 
        choices=Designation.choices, 
        default=Designation.SUBJECT_TEACHER
    )
    department = models.ForeignKey(
        Department, 
        on_delete=models.SET_NULL, 
        blank=True, 
        null=True, 
        related_name='teachers'
    )
```

### **1.2 Department Model - HOD Assignment**
**File:** [Website_Portal/academics/models.py](Website_Portal/academics/models.py#L337)

```python
class Department(TenantAwareModel):
    class DepartmentChoices(models.TextChoices):
        EARLY_GRADE = 'EARLY_GRADE', 'Early Grade'
        LOWER_PRIMARY = 'LOWER_PRIMARY', 'Lower Primary'
        UPPER_PRIMARY = 'UPPER_PRIMARY', 'Upper Primary'
        JHS = 'JHS', 'Jhs'

    name = models.CharField(choices=DepartmentChoices.choices, max_length=50)
    
    # ForeignKey to TeacherProfile with reverse relation
    head_of_department = models.ForeignKey(
        'staff.TeacherProfile', 
        on_delete=models.SET_NULL, 
        blank=True, 
        null=True, 
        related_name='department_headed'  # Reverse relation
    )
```

**Key Relationship:**
- A teacher can head **zero or more** departments (one-to-many via reverse relation `department_headed`)
- A department can have **zero or one** head (ForeignKey, nullable)

---

## 2. HOD Serializers

### **2.1 TeacherProfileSummarySerializer - API Exposure**
**File:** [Website_Portal/portal/api/api_serializers.py](Website_Portal/portal/api/api_serializers.py#L55-L77)

```python
class TeacherProfileSummarySerializer(serializers.ModelSerializer):
    """Lightweight teacher profile — included inside /api/auth/me/ for teacher users."""
    department_name = serializers.CharField(source='department.name', read_only=True)
    is_hod = serializers.SerializerMethodField()

    class Meta:
        model = TeacherProfile
        fields = [
            'employee_id',
            'department_name',
            'qualification',
            'specialization',
            'status',
            'is_active',
            'is_hod',  # HOD flag
        ]

    def get_is_hod(self, obj):
        """Check if teacher heads any department"""
        return obj.department_headed.exists()
```

**Logic:**
- `is_hod` is a computed field that returns `True` if the teacher has any related departments where they are the head
- Query: `TeacherProfile.department_headed.exists()` → checks reverse relation

### **2.2 DepartmentSerializer - HOD Name Exposure**
**File:** [Website_Portal/academics/serializers.py](Website_Portal/academics/serializers.py#L31-L44)

```python
class DepartmentSerializer(serializers.ModelSerializer):
    head_of_department_name = serializers.SerializerMethodField()

    class Meta:
        model = Department
        fields = '__all__'
        read_only_fields = ['school']

    def get_head_of_department_name(self, obj):
        if obj.head_of_department and obj.head_of_department.user:
            return obj.head_of_department.user.get_full_name()
        return "Unassigned"
```

---

## 3. Dashboard Data Endpoints

### **3.1 MeSerializer - Authentication Endpoint**
**File:** [Website_Portal/portal/api/api_serializers.py](Website_Portal/portal/api/api_serializers.py#L90-L124)

**Endpoint:** `GET /api/auth/me/`

```python
class MeSerializer(serializers.ModelSerializer):
    """
    Full 'who am I?' response — returned by GET /api/auth/me/
    Includes the user's role-specific profile (student or teacher) if it exists.
    """
    full_name = serializers.SerializerMethodField()
    role_display = serializers.CharField(source='get_role_display', read_only=True)
    student_profile = StudentProfileSummarySerializer(read_only=True)
    teacher_profile = TeacherProfileSummarySerializer(read_only=True)  # Contains is_hod
    admin_profile = AdminProfileSummarySerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'first_name',
            'last_name',
            'other_names',
            'full_name',
            'role',
            'role_display',
            'is_approved',
            'is_staff',
            'is_superuser',
            'student_profile',
            'teacher_profile',  # Contains HOD info
            'admin_profile',
        ]
```

**Response Structure for Teacher User:**
```json
{
  "id": 1,
  "username": "teacher_001",
  "email": "teacher@school.com",
  "role": "TEACHER",
  "teacher_profile": {
    "employee_id": "T001",
    "department_name": "Lower Primary",
    "qualification": "Bachelor Degree",
    "specialization": "General",
    "status": "ACTIVE",
    "is_active": true,
    "is_hod": true  // ← HOD Status
  }
}
```

### **3.2 Teacher Dashboard Endpoint**
**File:** [Website_Portal/portal/api/api_views.py](Website_Portal/portal/api/api_views.py#L914-L1000)

**Endpoint:** `GET /api/dashboard/` (role-based routing)

```python
def _get_teacher_dashboard(self, user):
    """Build teacher dashboard data using current system models"""
    try:
        teacher_profile = user.teacher_profile
    except AttributeError:
        return Response({'detail': 'Teacher profile not found.'}, status=404)
    
    school = teacher_profile.school
    active_year = AcademicYear.objects.filter(
        school=school, 
        is_active=True
    ).order_by('-updated_at', '-pk').first()
    
    active_term = AcademicTerm.objects.filter(
        school=school, 
        is_active=True, 
        year=active_year
    ).order_by('-updated_at', '-pk').first() if active_year else None
    
    # ... dashboard data compilation ...
    
    dashboard_data = {
        'role': 'TEACHER',
        'active_year': active_year.year if active_year else 'N/A',
        'active_term': active_term.get_term_display() if active_term else 'N/A',
        'classes_count': len(form_tutor_data),
        'subjects_count': subject_assignments.count(),
        'students_count': total_students,
        'pending_corrections': pending_grades_count,
        'form_tutor_assignments': [...],
        # Note: HOD-specific data not included here; check is_hod in /api/auth/me/
    }
```

### **3.3 Setup Roadmap Endpoint - HOD Readiness Check**
**File:** [Website_Portal/portal/api/api_views.py](Website_Portal/portal/api/api_views.py#L1076)

**Endpoint:** `GET /api/setup/roadmap/`

```python
# Pillar 4: Governance & Faculty
staff_ready = count_teachers > 0
hods_ready = Department.objects.filter(
    school=school, 
    head_of_department__isnull=False
).exists()  # Check if ANY department has a HOD assigned
tutors_ready = FormAssignmentToTeacher.unfiltered_objects.filter(
    term__year__school=school, 
    is_active=True
).exists()

roadmap = {
    'staff_ready': staff_ready,
    'hods_ready': hods_ready,  # ← HOD readiness flag
    'tutors_ready': tutors_ready,
    # ...
}
```

---

## 4. HOD Role Checks & Permissions

### **4.1 Permission Classes**
**File:** [Website_Portal/portal/api/permissions.py](Website_Portal/portal/api/permissions.py#L1-50)

```python
class IsTeacherUser(permissions.BasePermission):
    message = 'Teacher access only.'

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and getattr(user, 'role', None) == 'TEACHER'
            and hasattr(user, 'teacher_profile')
        )
```

**Note:** Currently, there is **no specific HOD permission class** defined. HOD check relies on:
- Teacher's `designation` field (designation='HOD')
- OR checking if teacher heads any department via `teacher_profile.department_headed.exists()`

### **4.2 HOD Assignment Flow**
The HOD role is assigned through:

1. **Admin Interface** - [Website_Portal/academics/admin.py](Website_Portal/academics/admin.py#L28-L35)
   ```python
   class DepartmentAdmin(TenantAwareAdminMixin, admin.ModelAdmin):
       list_display = ['name', 'head_of_department', 'form_count', 'subject_count']
   ```
   Admin selects a `TeacherProfile` as `head_of_department` on the `Department` model.

2. **Staff Serializer** - [Website_Portal/staff/serializers.py](Website_Portal/staff/serializers.py#L1-60)
   HOD information is included in teacher profile admin serializer for CRUD operations.

---

## 5. Data Structure Summary

| Component | Location | Purpose |
|-----------|----------|---------|
| **HOD Designation Choice** | `staff.models.TeacherProfile.Designation.HOD` | Marks teacher role as HOD |
| **Department Head FK** | `academics.models.Department.head_of_department` | Assigns a teacher to manage a department |
| **HOD Status Flag** | `portal.api.api_serializers.TeacherProfileSummarySerializer.is_hod` | Boolean indicating if teacher heads any dept |
| **Department HOD Name** | `academics.serializers.DepartmentSerializer.head_of_department_name` | Exposes HOD name in department data |
| **Setup Readiness** | `portal.api.api_views.SetupRoadmapView.hods_ready` | Checks if institution has HOD assignments |
| **Auth Endpoint** | `GET /api/auth/me/` → `teacher_profile.is_hod` | Client receives HOD status on login |

---

## 6. Example Query Patterns

### **Find All HODs**
```python
from staff.models import TeacherProfile
from academics.models import Department

# Method 1: Teachers with HOD designation
hods = TeacherProfile.objects.filter(designation='HOD')

# Method 2: Teachers heading any department
hods = TeacherProfile.objects.filter(department_headed__isnull=False).distinct()

# Method 3: Get department with HOD info
departments_with_hods = Department.objects.filter(
    head_of_department__isnull=False
).select_related('head_of_department__user')
```

### **Check if Teacher is HOD**
```python
teacher = TeacherProfile.objects.get(id=1)
is_hod = teacher.department_headed.exists()  # True if heads any dept
```

### **Get HOD's Department**
```python
teacher = TeacherProfile.objects.get(id=1)
departments = teacher.department_headed.all()  # QuerySet of departments headed
```

---

## 7. Frontend Integration Points

**Where HOD data is exposed to frontend:**

1. **Login Response** → `GET /api/auth/me/` returns `teacher_profile.is_hod`
2. **Teacher Dashboard** → Uses `is_hod` flag to conditionally render HOD-specific UI
3. **Setup Checklist** → `GET /api/setup/roadmap/` returns `hods_ready` status
4. **Department Listing** → `GET /api/departments/` includes `head_of_department_name`

---

## 8. Notes & Observations

- **No dedicated HOD endpoint** currently exists; HOD status is embedded in `MeSerializer` response
- **HOD verification is permission-less**: The `is_hod` flag is readable by all authenticated users for a teacher profile
- **Soft HOD role**: The `designation` field on `TeacherProfile` is separate from the `head_of_department` FK on `Department`—a teacher can have:
  - `designation='HOD'` but `department_headed=[]` (designated but not assigned)
  - `designation='SUBJECT_TEACHER'` but `department_headed=[dept1]` (assigned but not formally designated)
- **Multi-department heads** supported: A single teacher can head multiple departments (1-to-N reverse relation)

