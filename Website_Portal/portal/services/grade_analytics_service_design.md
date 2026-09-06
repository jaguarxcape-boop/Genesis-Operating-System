# Teacher Grade Analytics with AI

## Purpose

Provide teachers with qualitative analysis of verified grade and attendance data. The application calculates the facts; AI explains patterns and suggests practical teaching actions; the teacher remains responsible for decisions.

This document defines the design before implementation. It is not an implementation and does not change database schema or runtime behavior.

## Current Ownership

The existing analytics surfaces are:

- `portal/api/teacher_views.py` - `TeacherClassAnalyticsView` calculates class analytics.
- `PortalFrontEnd/src/pages/Staff/components/ClassAnalyticsTab.jsx` - renders class analytics.
- `PortalFrontEnd/src/pages/Staff/StaffAssignmentAnalytics.jsx` - renders subject-assignment analytics.
- `PortalFrontEnd/src/api/staff/teacher.js` - exposes analytics API calls.

The proposed calculation service belongs in this folder:

- `portal/services/grade_analytics_service.py`

## Responsibilities

### Application-owned calculations

The backend must calculate and validate:

- Student and class scope.
- Current term and comparison term.
- Student count and record completeness.
- Cumulative scores and total expected scores.
- Academic percentages.
- Class and subject averages.
- Median, highest, and lowest performance where enough data exists.
- Pass rate using the active grading criteria.
- Grade distribution.
- Strongest and weakest subjects or components.
- Attendance against expected open school days.
- Attendance bands and low-attendance students.
- Current-to-previous-term changes.
- Outliers and incomplete records.
- Student support groups.

AI must not recalculate authoritative numbers, modify grades, assign conduct ratings, or write database records.

### AI-owned interpretation

AI may:

- Explain important patterns in plain language.
- Describe strengths and areas needing attention.
- Suggest possible teaching interventions.
- Recommend follow-up questions for the teacher.
- Explain limitations and uncertainty.
- Produce class-level, subject-level, or student-level qualitative summaries.

AI must not:

- Claim that attendance caused academic performance.
- Diagnose a student.
- Invent family, health, motivation, intelligence, or behavioural explanations.
- Treat incomplete records as failures.
- Change, approve, or publish academic records.
- Assign or infer conduct ratings from marks or attendance.

## Trusted Analytics Context

The service should derive context from the authorized assignment and school records, not from a client-supplied set of facts.

Suggested context shape:

```json
{
  "scope": {
    "assignment_id": 12,
    "assignment_type": "FORM",
    "form": "Class 5A",
    "subject": null,
    "term": "SECOND_TERM",
    "academic_year": "2025/2026",
    "comparison_term": "FIRST_TERM"
  },
  "coverage": {
    "roster_count": 42,
    "academic_records_complete": 38,
    "academic_records_incomplete": 4,
    "attendance_records_complete": 40,
    "limitations": ["Previous-term records unavailable for 3 students."]
  },
  "academic": {
    "cumulative_score": 2876,
    "total_expected_score": 4200,
    "overall_percentage": 68.48,
    "class_average": 68.48,
    "previous_class_average": 63.1,
    "change_from_previous": 5.38,
    "pass_rate": 71.4,
    "grade_distribution": {},
    "subject_summary": [],
    "strong_areas": [],
    "areas_needing_attention": []
  },
  "attendance": {
    "expected_open_days": 90,
    "attended_days_total": 3210,
    "class_average_percentage": 91.2,
    "previous_class_average_percentage": 89.8,
    "change_from_previous": 1.4,
    "bands": {},
    "students_needing_follow_up": []
  },
  "support_groups": [],
  "student_summaries": []
}
```

Implementation must use numeric values for `expected_open_days`; the placeholder above should be corrected to a number before use.

### Metric rules

Academic percentage:

```text
cumulative score / total expected score x 100
```

The total expected score must come from active grading criteria and applicable subjects. It must not be hardcoded.

Attendance percentage:

```text
attended days / expected open school days x 100
```

Expected attendance uses open calendar days for the term. Holidays and closed days are excluded. The attendance model's `counts_as_attended` behavior is the source of truth.

Term comparison:

```text
current percentage - previous percentage
```

Use these interpretation bands unless school configuration later overrides them:

- Difference of 5 percentage points or more: meaningful change.
- Difference below 5 points: broadly stable.
- No previous data: do not create a comparison.

## Proposed API

```text
POST /api/staff/class-analytics-ai/
```

Request:

```json
{
  "assignment_id": 12,
  "type": "FORM",
  "analysis_scope": "CLASS",
  "tone": "PROFESSIONAL",
  "include_student_names": false
}
```

The endpoint must:

1. Authenticate the user.
2. Verify the user is authorized for the assignment.
3. Derive the roster and school from the assignment.
4. Calculate the trusted analytics context.
5. Send the context to the configured AI provider.
6. Validate the structured AI response.
7. Return the analysis with coverage and limitations.
8. Never persist or alter grades, attendance, conduct, or remarks automatically.

## Response Contract

```json
{
  "analysis": {
    "summary": "The class is making steady progress overall, with Mathematics requiring additional attention.",
    "key_findings": [
      {
        "title": "Mathematics needs attention",
        "evidence": "The Mathematics average is below the class average.",
        "severity": "MEDIUM",
        "confidence": "HIGH"
      }
    ],
    "strengths": [
      "Most students completed the required assessments.",
      "Overall class performance improved compared with the previous term."
    ],
    "support_groups": [
      {
        "label": "Students needing academic support",
        "count": 8,
        "reason": "Below the pass mark in two or more subjects.",
        "recommended_action": "Provide targeted revision and review progress after the next assessment."
      }
    ],
    "recommended_actions": [
      "Review the weakest Mathematics topics.",
      "Check attendance and academic records together for students requiring follow-up."
    ],
    "limitations": [
      "Four academic records are incomplete."
    ]
  },
  "metadata": {
    "generated_at": "2026-09-04T12:00:00Z",
    "provider": "gemini",
    "student_count": 42,
    "term": "SECOND_TERM",
    "comparison_term": "FIRST_TERM"
  }
}
```

The backend should reject or sanitize:

- Unknown severity or confidence values.
- Unsupported student IDs.
- Counts that exceed the roster.
- Findings without evidence.
- Empty summaries.
- Claims that contradict the trusted context.

## Prompt Contract

Use a stable system prompt with the verified data placed in a clearly marked data block.

```text
You are an educational data analyst assisting a classroom teacher.

Interpret the verified academic and attendance summary provided below.
Write clear, respectful, practical qualitative analysis.

The application has already calculated the numbers. Do not recalculate them.
Do not change grades, assign conduct ratings, diagnose students, or make
academic decisions on behalf of the teacher.

Rules:
1. Use only the supplied data.
2. Do not invent facts or causes.
3. Do not treat correlation as proof of causation.
4. Do not make health, family, intelligence, motivation, or psychological claims.
5. Treat incomplete records as incomplete, not as failures.
6. Mention limitations when data is missing.
7. Distinguish evidence from interpretation.
8. Use respectful, student-centred language.
9. Mention strengths as well as concerns.
10. Recommend practical classroom actions.
11. Do not expose student names unless explicitly requested.
12. Return only valid JSON matching the requested schema.

Interpretation guidance:
- A change of 5 or more percentage points may be described as meaningful.
- A smaller change should normally be described as broadly stable.
- Do not claim that attendance caused academic results.
- Use cautious wording such as 'may be associated with' when evidence is not conclusive.
- Students with missing scores must not be classified as failing.

<verified_analytics_data>
{SERVER_GENERATED_CONTEXT_JSON}
</verified_analytics_data>

Return exactly the documented response schema.
```

## Student-Level Analysis

Student-level analysis should be opt-in and use the same rules. Include:

- Current academic performance.
- Strongest and weakest subjects.
- Attendance against expected days.
- Previous-term change where available.
- Existing teacher-entered conduct and interests.
- Missing or incomplete records.

The response should contain one balanced summary, evidence-based observations, practical support actions, and limitations.

## Conduct Boundary

Conduct is teacher-led. The AI may use an already-entered conduct rating to shape wording, but the analytics service must not calculate or assign conduct from academic or attendance metrics.

If a future conduct scoring system is introduced, it should be based on teacher-observed dimensions such as respect, responsibility, cooperation, self-management, integrity, and participation. The final label must remain editable and teacher-approved.

## Privacy and Security

- Derive all records server-side from the authorized assignment.
- Do not trust client-provided metrics, rosters, or student group membership.
- Send the minimum data required for the selected analysis scope.
- Prefer anonymized student groups for class-level analysis.
- Do not log names, scores, attendance details, prompts, images, or provider payloads.
- Record privacy-safe audit metadata: user, school, assignment, scope, provider, latency, and outcome.
- Confirm provider retention, training, and regional processing settings.
- Apply request throttling and provider timeouts.

## Testing Plan

Backend tests should cover:

- Correct academic aggregation against active criteria.
- Correct expected attendance using open calendar days.
- Missing and incomplete grade records.
- Missing previous-term data.
- Correct improvement, stability, and decline classification.
- Tenant and assignment isolation.
- Unauthorized assignment access.
- Provider timeout, invalid JSON, and malformed schema.
- Student group counts and unknown IDs.
- No mutation of grade, attendance, conduct, or remark records.

Frontend tests should cover:

- Loading, success, empty, and error states.
- Class, subject, and student analysis scopes.
- Clear display of limitations and data coverage.
- No automatic record mutation.
- Review and export behavior if added.

## Implementation Order

1. Implement pure metric helpers with unit tests.
2. Implement `grade_analytics_service.py` using authorized database queries.
3. Add the API endpoint and permission checks.
4. Add provider invocation with mocked tests.
5. Validate the response contract server-side.
6. Add the teacher analytics UI and scope controls.
7. Add audit metadata and privacy review.
8. Run a controlled real-provider test only after mocked tests pass.
