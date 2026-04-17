# St. Francis Portal REST API Specification

**API Base:** `http://localhost:8000/api/`  
**Version:** 1.0 (In Development)  
**Authentication:** JWT Bearer Token  
**Default Response Code:** 200 OK (unless specified)

---

## Authentication & Authorization

### User Roles
- `ADMIN` — Super user; can manage users, academic settings, promotions
- `TEACHER` — Can enter grades, attendance, remarks; view assigned classes
- `STUDENT` — Can view grades, profile, report card, attendance

### Token Lifecycle
1. **Obtain Token:** `POST /api/token/`
2. **Refresh Token:** `POST /api/token/refresh/` (before expiry)
3. **Get Profile:** `GET /api/auth/me/` (validate token)
4. **Logout:** `POST /api/auth/logout/` (revoke refresh token)

---

## Auth Endpoints

### POST /api/token/
**Purpose:** Obtain JWT access and refresh tokens (login).

**Request:**
```json
{
  "username": "student001@example.com",
  "password": "password123"
}
```

**Response:** 200 OK
```json
{
  "access": "eyJ0eXAiOiJKV1QiLCJhbGc...",
  "refresh": "eyJ0eXAiOiJKV1QiLCJhbGc...",
  "user": {
    "id": 5,
    "username": "student001@example.com",
    "role": "STUDENT",
    "is_approved": true,
    "first_name": "John",
    "last_name": "Doe"
  }
}
```

**Errors:**
- 401 Unauthorized: Invalid username or password
- 400 Bad Request: Missing required fields

**Notes:**
- Access token lifetime: 60 minutes
- Refresh token lifetime: 7 days
- `is_approved` must be true; unapproved users cannot login

---

### POST /api/token/refresh/
**Purpose:** Refresh an expired access token.

**Request:**
```json
{
  "refresh": "eyJ0eXAiOiJKV1QiLCJhbGc..."
}
```

**Response:** 200 OK
```json
{
  "access": "eyJ0eXAiOiJKV1QiLCJhbGc...",
  "refresh": "eyJ0eXAiOiJKV1QiLCJhbGc..."
}
```

**Errors:**
- 401 Unauthorized: Invalid or expired refresh token
- 400 Bad Request: Refresh token is blacklisted (logged out)

---

### GET /api/auth/me/
**Purpose:** Get the authenticated user's profile and role-specific details.

**Authentication:** Required (Bearer token in Authorization header)

**Response:** 200 OK
```json
{
  "id": 5,
  "username": "student001@example.com",
  "role": "STUDENT",
  "is_approved": true,
  "first_name": "John",
  "last_name": "Doe",
  "other_names": "Peter",
  "is_staff": false,
  "is_superuser": false,
  "profile": {
    "type": "student_profile",
    "student_id": "STU2025001",
    "form": "Form 1",
    "school_form": {
      "id": 1,
      "name": "Form 1"
    },
    "current_enrollment": {
      "id": 10,
      "academic_year": "2025/2026",
      "enrolled_form": "Form 1"
    }
  }
}
```

**For TEACHER role:**
```json
{
  "id": 3,
  "username": "teacher001@example.com",
  "role": "TEACHER",
  "is_approved": true,
  "first_name": "Jane",
  "last_name": "Smith",
  "is_staff": true,
  "profile": {
    "type": "teacher_profile",
    "teacher_id": "TCH2025001",
    "form_classes": [
      {"id": 1, "name": "Form 1A", "form": "Form 1"},
      {"id": 2, "name": "Form 1B", "form": "Form 1"}
    ]
  }
}
```

**Errors:**
- 401 Unauthorized: Token missing or expired

---

### POST /api/auth/logout/
**Purpose:** Revoke the refresh token and invalidate the session.

**Authentication:** Required (Bearer token in Authorization header)

**Request:**
```json
{
  "refresh": "eyJ0eXAiOiJKV1QiLCJhbGc..."
}
```

**Response:** 204 No Content (no body)

**Errors:**
- 401 Unauthorized: Token missing or expired
- 400 Bad Request: Refresh token missing from request body

**Notes:**
- Client must discard access token from localStorage after this call
- Refresh token is added to blacklist; further refresh calls will fail
- Access token still valid until expiry (client clears it)

---

## Student Portal Endpoints

All student endpoints require `role == STUDENT` and `is_approved == true`.

### GET /api/student/dashboard/
**Purpose:** Get student dashboard summary (quick overview).

**Response:** 200 OK
```json
{
  "student": {
    "id": 5,
    "student_id": "STU2025001",
    "first_name": "John",
    "last_name": "Doe",
    "form": "Form 1"
  },
  "active_year": {
    "id": 1,
    "year": "2025/2026",
    "is_active": true
  },
  "active_term": {
    "id": 3,
    "name": "Term 3",
    "starts_at": "2026-04-01",
    "ends_at": "2026-06-30"
  },
  "enrollment": {
    "id": 10,
    "academic_year": "2025/2026",
    "enrolled_form": "Form 1"
  },
  "form_teacher": {
    "id": 3,
    "first_name": "Jane",
    "last_name": "Smith"
  },
  "grades_summary": {
    "total_subjects": 8,
    "grades_entered": 6,
    "average": 78.5,
    "latest_grades": [
      {"subject": "Mathematics", "grade": "A1", "score": 92},
      {"subject": "English", "grade": "B2", "score": 88}
    ]
  },
  "attendance_summary": {
    "total_school_days": 40,
    "days_present": 38,
    "days_absent": 2,
    "percentage": 95.0
  },
  "current_remark": {
    "id": 5,
    "text": "Excellent performance. Keep it up!",
    "created_by_first_name": "Jane",
    "created_by_last_name": "Smith",
    "created_at": "2026-04-14"
  }
}
```

**Errors:**
- 401 Unauthorized: Not authenticated
- 403 Forbidden: User is not a student or not approved

---

### GET /api/student/grades/
**Purpose:** Get full grade report for the current term.

**Query Parameters:**
- `term_id` (optional) — Fetch grades for specific term; defaults to active term

**Response:** 200 OK
```json
{
  "term": {
    "id": 3,
    "name": "Term 3",
    "year": "2025/2026"
  },
  "grades": [
    {
      "id": 45,
      "subject": "Mathematics",
      "teacher": "Jane Smith",
      "ca_total": 30,
      "exam_score": 62,
      "final_score": 92,
      "grade": "A1",
      "status": "complete"
    },
    {
      "id": 46,
      "subject": "English",
      "teacher": "John Kwame",
      "ca_total": 28,
      "exam_score": 60,
      "final_score": 88,
      "grade": "B2",
      "status": "complete"
    }
  ],
  "pagination": {
    "total": 8,
    "page": 1,
    "page_size": 10,
    "total_pages": 1
  }
}
```

**Errors:**
- 401 Unauthorized: Not authenticated
- 403 Forbidden: User is not a student
- 404 Not Found: Term does not exist

---

### GET /api/student/profile/
**Purpose:** Get student profile and enrollment details.

**Response:** 200 OK
```json
{
  "student": {
    "id": 5,
    "user_id": 5,
    "student_id": "STU2025001",
    "first_name": "John",
    "last_name": "Doe",
    "other_names": "Peter",
    "date_of_birth": "2010-03-15",
    "form": "Form 1"
  },
  "current_enrollment": {
    "id": 10,
    "academic_year": "2025/2026",
    "enrolled_form": "Form 1",
    "enrolled_on": "2025-09-01"
  },
  "form_teacher": {
    "id": 3,
    "first_name": "Jane",
    "last_name": "Smith",
    "email": "jane.smith@school.edu.ng"
  },
  "previous_enrollments": [
    {
      "academic_year": "2024/2025",
      "enrolled_form": "Form 1"
    }
  ]
}
```

**Errors:**
- 401 Unauthorized: Not authenticated
- 403 Forbidden: User is not a student

---

### GET /api/student/report-card/
**Purpose:** Get report card for a specific academic year and term.

**Query Parameters:**
- `year_id` (required) — Academic year ID
- `term_id` (required) — Term ID

**Response:** 200 OK
```json
{
  "student": {
    "id": 5,
    "student_id": "STU2025001",
    "display_name": "Doe, John Peter"
  },
  "academic_year": "2025/2026",
  "term": "Term 3",
  "enrollment": {
    "enrolled_form": "Form 1",
    "form_teacher": "Jane Smith"
  },
  "grades": [
    {
      "subject": "Mathematics",
      "teacher": "Jane Smith",
      "ca_total": 30,
      "exam_score": 62,
      "final_score": 92,
      "grade": "A1",
      "remarks": ""
    }
  ],
  "term_remark": "Excellent performance",
  "attendance": {
    "present": 38,
    "absent": 2,
    "total_days": 40,
    "attendance_percentage": 95.0
  },
  "print_url": "/api/student/report-card/print/?year_id=1&term_id=3",
  "generated_at": "2026-04-15T10:30:00Z"
}
```

**Errors:**
- 401 Unauthorized: Not authenticated
- 403 Forbidden: User is not a student
- 404 Not Found: Year or term not found

---

## Teacher Portal Endpoints

All teacher endpoints require `role == TEACHER` and `is_approved == true`.

### GET /api/teacher/dashboard/
**Purpose:** Get teacher dashboard (overview of classes and pending work).

**Response:** 200 OK
```json
{
  "teacher": {
    "id": 3,
    "teacher_id": "TCH2025001",
    "display_name": "Smith, Jane"
  },
  "form_classes": [
    {
      "id": 1,
      "name": "Form 1A",
      "form": "Form 1",
      "student_count": 35
    },
    {
      "id": 2,
      "name": "Form 1B",
      "form": "Form 1",
      "student_count": 32
    }
  ],
  "active_term": {
    "id": 3,
    "name": "Term 3",
    "starts_at": "2026-04-01",
    "ends_at": "2026-06-30"
  },
  "subject_assignments": [
    {
      "id": 10,
      "subject": "Mathematics",
      "class": "Form 1A",
      "grades_entered": 25,
      "grades_total": 35,
      "attendance_marked": 15,
      "attendance_total": 40
    }
  ],
  "pending_work": {
    "grades_to_enter": 45,
    "attendance_sessions": 10,
    "remarks_pending": 3
  }
}
```

**Errors:**
- 401 Unauthorized: Not authenticated
- 403 Forbidden: User is not a teacher

---

### GET /api/teacher/classes/
**Purpose:** Get list of classes assigned to the teacher.

**Query Parameters:**
- `term_id` (optional) — Filter by term; defaults to active term

**Response:** 200 OK
```json
{
  "classes": [
    {
      "id": 1,
      "name": "Form 1A",
      "form": "Form 1",
      "student_count": 35,
      "form_teacher": true,
      "subjects_taught": ["Mathematics", "Additional Mathematics"]
    },
    {
      "id": 2,
      "name": "Form 1B",
      "form": "Form 1",
      "student_count": 32,
      "form_teacher": false,
      "subjects_taught": ["Mathematics"]
    }
  ],
  "active_term": {
    "id": 3,
    "name": "Term 3"
  }
}
```

---

### GET /api/teacher/class/{id}/students/
**Purpose:** Get student roster for a specific class.

**Path Parameters:**
- `id` (required) — Class ID

**Response:** 200 OK
```json
{
  "class_id": 1,
  "class_name": "Form 1A",
  "form": "Form 1",
  "students": [
    {
      "id": 5,
      "student_id": "STU2025001",
      "display_name": "Doe, John Peter",
      "enrollment_id": 10
    },
    {
      "id": 6,
      "student_id": "STU2025002",
      "display_name": "Mensah, Ama Grace",
      "enrollment_id": 11
    }
  ],
  "pagination": {
    "total": 35,
    "page": 1,
    "page_size": 50
  }
}
```

---

### GET /api/teacher/marks/
**Purpose:** Get grades to enter for the current term.

**Query Parameters:**
- `subject_id` (optional) — Filter by subject
- `class_id` (optional) — Filter by class

**Response:** 200 OK
```json
{
  "term": {
    "id": 3,
    "name": "Term 3",
    "is_locked": false,
    "lock_date": "2026-06-30"
  },
  "assignments": [
    {
      "id": 100,
      "class": "Form 1A",
      "subject": "Mathematics",
      "students": [
        {
          "grade_id": 45,
          "student_id": "STU2025001",
          "display_name": "Doe, John",
          "ca_total": 30,
          "exam_score": 62,
          "final_score": 92,
          "grade": "A1",
          "is_complete": true
        }
      ]
    }
  ]
}
```

---

### POST /api/teacher/marks/
**Purpose:** Save or update grades for students.

**Authentication:** Required (Bearer token)

**Request:**
```json
{
  "term_id": 3,
  "subject_id": 5,
  "class_id": 1,
  "grades": [
    {
      "grade_id": 45,
      "student_id": "STU2025001",
      "ca_total": 30,
      "exam_score": 62
    },
    {
      "grade_id": 46,
      "student_id": "STU2025002",
      "ca_total": 28,
      "exam_score": 60
    }
  ]
}
```

**Response:** 200 OK
```json
{
  "success": true,
  "saved_count": 2,
  "grades": [
    {
      "grade_id": 45,
      "student_id": "STU2025001",
      "final_score": 92,
      "grade": "A1",
      "status": "saved"
    }
  ],
  "audit_log_id": 1234
}
```

**Errors:**
- 400 Bad Request: Invalid grade values, term locked, or field validation failed
- 403 Forbidden: Term is locked, term has ended, or no permission for subject/class
- 409 Conflict: Concurrent edit detected (another user modified same grade)

**Notes:**
- Requires `role == TEACHER` and `is_approved == true`
- Cannot enter grades if term is locked (`term.is_locked == true`)
- Each grade save is logged with teacher ID, timestamp, old/new values
- Signals fire to update StudentEnrollment status after grade entry

---

### POST /api/teacher/attendance/
**Purpose:** Mark attendance for a class session.

**Request:**
```json
{
  "class_id": 1,
  "attendance_date": "2026-04-15",
  "attendance_records": [
    {
      "student_id": "STU2025001",
      "status": "present"
    },
    {
      "student_id": "STU2025002",
      "status": "absent"
    }
  ]
}
```

**Response:** 200 OK
```json
{
  "success": true,
  "recorded_count": 35,
  "audit_log_id": 1235
}
```

---

### POST /api/teacher/remarks/
**Purpose:** Add end-of-term remarks for a class or individual student.

**Request (class remark):**
```json
{
  "class_id": 1,
  "term_id": 3,
  "remark_type": "class",
  "remark_text": "Excellent cohort. Keep up the good work."
}
```

**Request (individual student remark):**
```json
{
  "student_id": "STU2025001",
  "term_id": 3,
  "remark_type": "student",
  "remark_text": "John, your performance is outstanding. Well done!",
  "interest_points": "Strong in Mathematics, needs support in Literature"
}
```

**Response:** 200 OK
```json
{
  "success": true,
  "remark_id": 567,
  "created_at": "2026-04-15T10:30:00Z"
}
```

---

## Error Response Format

All error responses follow this format:

```json
{
  "detail": "User is not a teacher or not approved.",
  "error_code": "PERMISSION_DENIED",
  "timestamp": "2026-04-15T10:30:00Z"
}
```

### Common HTTP Status Codes

| Code | Meaning |
|------|---------|
| 200 | OK — Request succeeded |
| 201 | Created — Resource created |
| 204 | No Content — Success, no response body |
| 400 | Bad Request — Invalid input |
| 401 | Unauthorized — Token missing or expired |
| 403 | Forbidden — Insufficient permissions |
| 404 | Not Found — Resource does not exist |
| 409 | Conflict — Concurrent edit or state conflict |
| 500 | Server Error — Unexpected error |

---

## Implementation Notes

### Token Refresh Flow (Frontend)
1. On app load, restore access + refresh tokens from localStorage
2. On every API request, check if access token expires in < 5 minutes
3. If expiring soon, call `POST /api/token/refresh/` with refresh token
4. Update tokens and retry original request
5. If refresh fails with 400 (token blacklisted), redirect to login

### Audit Logging
- Teacher grade/attendance writes create `AttendanceAuditLog` entries
- Logs include: user ID, timestamp, action, old values, new values
- Used for compliance and dispute resolution

### Term Locking
- Once `term.is_locked == true` or `term.ends_at` has passed, no grade/attendance entries allowed
- Exception: Admins can override if they verify an error

### Signal-Driven Updates
- When grades are entered, signals sync StudentEnrollment and StudentProfile
- Promotions decided automatically based on grade thresholds
- Report cards and transcripts generated on-demand

---

**Version:** 1.0 Draft  
**Status:** Ready for implementation  
**Last Updated:** April 15, 2026
