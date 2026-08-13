# Genesis OS: Institutional Archives & Records — Technical Specification v2.0
### (Revised for Real-World Operational Workflows: Secretary, Headmaster/Assistant Headmaster, Finance Officer)

**Document status:** Revision of v1.0 (baseline architectural overview)
**Revision driver:** Stakeholder pain-point audit across three operational roles who consume archived data daily
**Scope of change:** New backend models, endpoints, frontend components, and data contracts. No breaking changes to existing v1.0 endpoints — all additions are additive/extending.

---

## 0. Why This Revision Exists

The v1.0 spec described a technically sound, read-only, year-scoped ledger system. It is correct as far as it goes. But it was built around a single mental model: *"an admin opens one sealed year and looks at one tab at a time."*

That model does not survive contact with how records are actually used in a Ghanaian JHS/SHS school office:

| Role | What v1.0 assumes they do | What they actually need to do |
|---|---|---|
| Secretary | Open a tab, view a table | Pull mixed, multi-year, print-ready, auditable extracts fast, under time pressure, often for someone standing at the counter |
| Headmaster / Asst. Headmaster | Look at one year's KPI cards | Compare trajectories across terms/years, catch decline before it becomes a crisis, defend decisions with evidence, brief the board |
| Finance Officer | View a list of completed transactions in a sealed year | Reconcile totals, track what's still owed across year boundaries, break down revenue by term/class/method, defend the numbers to auditors |

This revision closes those gaps. Every new item below is traced back to a specific stated pain point (marked **[Pain Point]**) so nothing is added just because it sounds nice.

---

## 1. Revised Architectural Overview

### 1.1 Core principle changes

1. **Archives are still immutable once sealed** — this does not change. `YearRolloverManager.archive_year()` remains the single seal point.
2. **NEW: Archives are now queryable *across* years, not just within one year.** A new cross-year query layer sits above the existing per-year views. This does not re-open sealed years for editing — it is read-only aggregation across multiple read-only sources.
3. **NEW: Every read/export action against sealed records is logged.** `[Pain Point — Secretary: no audit trail]`
4. **NEW: Financial "sealing" of a year does not sever a debtor's balance from the new year.** A carry-forward mechanism links unpaid balances forward. `[Pain Point — Finance: no debtor list carried forward]`

### 1.2 Updated data flow diagram

```mermaid
graph TD
    subgraph "Existing (v1.0) — unchanged"
        AY[AcademicYear - sealed]
        AYVS[ArchiveYearViewSet]
        AGVS[ArchiveGradeViewSet]
        AEVS[ArchiveEnrollmentViewSet]
        ATVS[ArchiveTransactionViewSet]
        AAV[ArchiveAttendanceView]
        ASHD[ArchiveStudentHistoryDrawer]
    end

    subgraph "NEW — Cross-Year Aggregation Layer"
        CYTE[CrossYearTrendEngine]
        CYRA[CohortRiskAnalyzer]
        BEE[BulkExportEngine]
        FRE[FinanceReconciliationEngine]
        DCF[DebtorCarryForwardService]
        AEL[ArchiveAccessLog]
    end

    AY --> AYVS
    AY --> AGVS
    AY --> AEVS
    AY --> ATVS
    AY --> AAV

    AGVS --> CYTE
    AEVS --> CYTE
    AAV --> CYTE
    CYTE --> CYRA

    AGVS --> BEE
    AEVS --> BEE
    AAV --> BEE
    ATVS --> BEE

    ATVS --> FRE
    ATVS --> DCF
    DCF -.carries balance into.-> AY

    BEE --> AEL
    CYTE --> AEL
    ASHD --> AEL
```

---

## 2. New Backend Data Models

These extend `Website_Portal/academics/models.py` and `Website_Portal/finance/models.py`. None of them modify existing sealed-year tables; they read from them or attach metadata alongside them.

### 2.1 `ArchiveAccessLog`
**[Pain Point — Secretary: no audit trail on who accessed/exported what]**

```python
class ArchiveAccessLog(models.Model):
    ACTION_CHOICES = [
        ("VIEW", "Viewed"),
        ("EXPORT_CSV", "Exported CSV"),
        ("EXPORT_PDF", "Exported PDF"),
        ("BULK_EXPORT", "Bulk Exported"),
        ("PRINT", "Printed"),
    ]
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT)
    academic_year = models.ForeignKey("academics.AcademicYear", on_delete=models.PROTECT)
    action = models.CharField(max_length=20, choices=ACTION_CHOICES)
    resource_type = models.CharField(max_length=50)   # e.g. "grades", "attendance", "finance"
    resource_scope = models.JSONField(default=dict)   # e.g. {"form": "JHS 2", "term": "Term 2"}
    student_id = models.IntegerField(null=True, blank=True)  # populated if a single-student record was touched
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [
            models.Index(fields=["academic_year", "timestamp"]),
            models.Index(fields=["user", "timestamp"]),
        ]
```

Every archive view (existing and new) writes one row here on access. This is non-blocking (fire-and-forget via Django signal or async task) so it never slows down the user-facing request.

### 2.2 `ArchiveSavedFilter`
**[Pain Point — Secretary: re-typing the same filters repeatedly, no persisted view state]**

```python
class ArchiveSavedFilter(models.Model):
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE)
    name = models.CharField(max_length=100)
    tab = models.CharField(max_length=30)  # "academic" | "enrollment" | "attendance" | "finance"
    filters = models.JSONField(default=dict)  # {"year_id": 3, "term": "Term 1", "form": "JHS 2"}
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("user", "name")
```

### 2.3 `PromotionDecisionRationale`
**[Pain Point — Headmaster: promotion status has no reasoning trail]**

```python
class PromotionDecisionRationale(models.Model):
    REASON_CHOICES = [
        ("ACADEMIC", "Academic Performance"),
        ("ATTENDANCE", "Attendance Threshold"),
        ("COMMITTEE", "Committee Decision"),
        ("DISCIPLINARY", "Disciplinary"),
        ("PARENT_REQUEST", "Parental / Guardian Request"),
        ("OTHER", "Other"),
    ]
    promotion_decision = models.OneToOneField(
        "academics.PromotionDecision", on_delete=models.CASCADE, related_name="rationale"
    )
    primary_reason = models.CharField(max_length=20, choices=REASON_CHOICES)
    supporting_average = models.DecimalField(max_digits=5, decimal_places=2, null=True)
    supporting_attendance_pct = models.DecimalField(max_digits=5, decimal_places=2, null=True)
    decided_by = models.ForeignKey("accounts.User", on_delete=models.SET_NULL, null=True)
    notes = models.TextField(blank=True)
    decided_at = models.DateTimeField(auto_now_add=True)
```

### 2.4 `StudentPerformanceFlag`
**[Pain Point — Headmaster: no decline/improvement flagging, must eyeball trends manually]**

```python
class StudentPerformanceFlag(models.Model):
    FLAG_TYPE_CHOICES = [
        ("ACADEMIC_DECLINE", "Academic Decline"),
        ("ACADEMIC_IMPROVEMENT", "Academic Improvement"),
        ("ATTENDANCE_DECLINE", "Attendance Decline"),
        ("CHRONIC_ABSENTEEISM", "Chronic Absenteeism"),
    ]
    student_id = models.IntegerField()
    academic_year = models.ForeignKey("academics.AcademicYear", on_delete=models.CASCADE)
    term = models.CharField(max_length=20)
    flag_type = models.CharField(max_length=30, choices=FLAG_TYPE_CHOICES)
    magnitude = models.DecimalField(max_digits=5, decimal_places=2)  # e.g. -12.5 (points dropped)
    baseline_term = models.CharField(max_length=20)  # term compared against
    generated_at = models.DateTimeField(auto_now_add=True)
    acknowledged_by = models.ForeignKey("accounts.User", null=True, on_delete=models.SET_NULL)
    acknowledged_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=["academic_year", "flag_type"])]
```

Generated by a scheduled/triggered job (`CohortRiskAnalyzer`, see §3.4) that runs whenever a term's grades and attendance are finalized — not just at year-seal time, so flags surface early, mid-year.

### 2.5 `DebtorCarryForward`
**[Pain Point — Finance: no outstanding balance view, no debtor list carried forward]**

```python
class DebtorCarryForward(models.Model):
    student_id = models.IntegerField()
    origin_year = models.ForeignKey(
        "academics.AcademicYear", on_delete=models.PROTECT, related_name="debts_originated"
    )
    outstanding_amount = models.DecimalField(max_digits=10, decimal_places=2)
    carried_into_year = models.ForeignKey(
        "academics.AcademicYear", on_delete=models.SET_NULL, null=True, related_name="debts_carried_in"
    )
    status = models.CharField(
        max_length=20,
        choices=[("OUTSTANDING", "Outstanding"), ("PARTIALLY_PAID", "Partially Paid"), ("SETTLED", "Settled")],
        default="OUTSTANDING",
    )
    settled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=["student_id", "status"])]
```

This record is created automatically by `YearRolloverManager.archive_year()` at seal time: any student ledger with `balance_due > 0` gets a `DebtorCarryForward` row, and it is re-surfaced as a "carried balance" line item on the student's new-year invoice — without ever mutating the sealed year's own transaction history.

---

## 3. New Backend Endpoints

All new endpoints live under `Website_Portal/academics/archive_views.py` (academic/enrollment/attendance items) and `Website_Portal/finance/archive_finance_views.py` (finance items), routed via `academics/archive_urls.py` and `finance/archive_finance_urls.py` respectively.

### 3.1 Secretary-facing endpoints

#### `GET /api/academics/archives/search/`
**[Pain Point: no free-text search across years]**

Free-text search by student name or admission number across **all sealed years at once**, without needing to know which year to open first.

| Param | Type | Required | Notes |
|---|---|---|---|
| `q` | string | yes | Matches name (fuzzy, trigram) or admission number (exact/prefix) |
| `year_ids` | comma-list of int | no | Restrict to specific years; default = all sealed years |
| `limit` | int | no | Default 25 |

Response:
```json
{
  "query": "Kojo Mensah",
  "results": [
    {
      "student_id": 10,
      "student_name": "Kojo Mensah",
      "admission_number": "ADA/S/2025/0001",
      "years_present": [
        { "year_id": 3, "label": "2023/2024", "form_name": "Form JHS 1" },
        { "year_id": 5, "label": "2024/2025", "form_name": "Form JHS 2" }
      ]
    }
  ],
  "total_matches": 1
}
```

Implementation note: backed by a `GIN` trigram index (`pg_trgm`) on `student_name` and a `btree` index on `admission_number` — this must stay performant even when searching across 10+ sealed years and tens of thousands of student-year rows.

#### `POST /api/academics/archives/bulk-export/`
**[Pain Point: no bulk/batch export — only per-tab CSV]**

Requests a combined export across multiple resource types and/or multiple years in a single job.

Request body:
```json
{
  "year_ids": [3, 4, 5],
  "resource_types": ["grades", "enrollment", "attendance", "finance"],
  "format": "xlsx",
  "scope": { "form": "JHS 2" }
}
```

- Synchronous for small requests (single year, single resource, under ~2,000 rows) — returns the file directly.
- Asynchronous for anything larger — returns a `job_id`, processed via Celery/RQ, polled via `GET /api/academics/archives/bulk-export/<job_id>/status/`, and the finished file is made available at a signed, expiring download URL.
- Output format for `xlsx` = one worksheet per resource type, one worksheet per year if multiple years requested, so nothing needs to be manually stitched together afterward.
- Every bulk export call writes an `ArchiveAccessLog` row with `action=BULK_EXPORT` and the full `resource_scope` used.

Response (sync case):
```json
{
  "status": "completed",
  "download_url": "/media/exports/archive_bulk_2026-07-05_9f31a.xlsx",
  "expires_at": "2026-07-06T00:00:00Z",
  "row_counts": { "grades": 412, "enrollment": 138, "attendance": 138, "finance": 276 }
}
```

#### `GET /api/academics/archives/<year_id>/print/<resource_type>/`
**[Pain Point: no print-friendly view — screens only]**

Returns a server-rendered, print-optimized PDF (via the existing PDF generation pipeline used for report cards) for any resource type: `grades`, `enrollment`, `attendance`, `finance`. Includes the official school letterhead, the "Sealed · YYYY/YYYY" watermark, and pagination footers — this is the same visual language as the on-screen "Museum/Historical" theme, rendered for paper.

| Param | Type | Notes |
|---|---|---|
| `form` | string | optional, filters to one class |
| `term` | string | optional |
| `orientation` | `portrait` \| `landscape` | default `landscape` for grade sheets, `portrait` for enrollment/attendance |

#### `GET /api/academics/archives/access-log/`
**[Pain Point: no audit trail — supports internal accountability, not punitive surveillance]**

Admin-only. Returns a filterable, paginated view of `ArchiveAccessLog`, so any disputed record ("who exported this?", "who looked at this student's file last month?") can be answered in seconds.

```json
{
  "results": [
    {
      "user": "Ama Serwaa (Secretary)",
      "action": "EXPORT_CSV",
      "resource_type": "grades",
      "resource_scope": { "year_id": 5, "form": "JHS 2", "term": "Term 2" },
      "timestamp": "2026-07-01T10:22:00Z"
    }
  ],
  "count": 1
}
```

#### Saved filters
- `GET /api/academics/archives/saved-filters/` — list current user's saved filters
- `POST /api/academics/archives/saved-filters/` — create one
- `DELETE /api/academics/archives/saved-filters/<id>/` — remove one

Backed directly by `ArchiveSavedFilter` (§2.2). The frontend store (§5) applies the user's `is_default=True` filter automatically on tab load, eliminating repeated re-selection of the same Term/Form combination every single session.

---

### 3.2 Headmaster/Assistant-Headmaster-facing endpoints

#### `GET /api/academics/archives/trends/student/<student_id>/`
**[Pain Point: student drawer exists, but no structured, chartable multi-year trend data]**

This *extends* (does not replace) `ArchiveStudentHistoryDrawer` by returning a normalized time-series specifically shaped for charting, rather than a flat historical dump.

```json
{
  "student_id": 10,
  "student_name": "Kojo Mensah",
  "academic_series": [
    { "year": "2023/2024", "term": "Term 1", "average": 74.2, "position": 5, "class_size": 32 },
    { "year": "2023/2024", "term": "Term 2", "average": 71.0, "position": 8, "class_size": 32 },
    { "year": "2023/2024", "term": "Term 3", "average": 65.5, "position": 14, "class_size": 32 },
    { "year": "2024/2025", "term": "Term 1", "average": 78.5, "position": 1, "class_size": 34 }
  ],
  "attendance_series": [
    { "year": "2023/2024", "term": "Term 3", "percentage": 71.0 },
    { "year": "2024/2025", "term": "Term 1", "percentage": 93.3 }
  ],
  "active_flags": [
    {
      "flag_type": "ACADEMIC_DECLINE",
      "term": "Term 3",
      "year": "2023/2024",
      "magnitude": -8.7,
      "acknowledged": false
    }
  ]
}
```

#### `GET /api/academics/archives/trends/cohort/`
**[Pain Point: no cohort-level trend view — everything scoped to one year at a time]**

Aggregate trend across a whole class/form/subject across multiple years, for spotting systemic decline (e.g. "has JHS 2 dropped two terms running?") rather than only individual-student decline.

| Param | Type | Notes |
|---|---|---|
| `form` | string | required, e.g. `"Form JHS 2"` |
| `subject_id` | int | optional — narrows to one subject |
| `year_ids` | comma-list | optional, defaults to all sealed years |

```json
{
  "form": "Form JHS 2",
  "series": [
    { "year": "2023/2024", "term": "Term 1", "cohort_average": 76.1, "student_count": 34 },
    { "year": "2023/2024", "term": "Term 2", "cohort_average": 73.4, "student_count": 34 },
    { "year": "2023/2024", "term": "Term 3", "cohort_average": 69.8, "student_count": 33 },
    { "year": "2024/2025", "term": "Term 1", "cohort_average": 68.2, "student_count": 36 }
  ],
  "trend_direction": "DECLINING",
  "consecutive_declining_terms": 3,
  "subject_breakdown": [
    { "subject_name": "Mathematics", "cohort_average": 61.4, "delta_from_prior_term": -6.2 },
    { "subject_name": "English Language", "cohort_average": 74.0, "delta_from_prior_term": 1.1 }
  ]
}
```

The `subject_breakdown` block directly answers **"which subjects are dragging JHS 2 down as a whole"** — the exact gap identified in the review.

#### `GET /api/academics/archives/flags/`
**[Pain Point: no proactive decline/improvement flagging]**

Returns all `StudentPerformanceFlag` records matching filters — this is the headmaster's "things that need my attention" queue.

| Param | Type | Notes |
|---|---|---|
| `year_id` | int | optional |
| `flag_type` | string | optional |
| `acknowledged` | bool | optional — default returns unacknowledged only |
| `form` | string | optional |

```json
{
  "results": [
    {
      "id": 88,
      "student_id": 10,
      "student_name": "Kojo Mensah",
      "form_name": "Form JHS 1",
      "flag_type": "ACADEMIC_DECLINE",
      "magnitude": -8.7,
      "term": "Term 3",
      "baseline_term": "Term 2",
      "generated_at": "2024-06-14T08:00:00Z",
      "acknowledged": false
    }
  ],
  "unacknowledged_count": 12
}
```

`PATCH /api/academics/archives/flags/<id>/acknowledge/` — headmaster marks a flag reviewed, optionally attaching a note (reuses the `notes` pattern from `PromotionDecisionRationale`).

**Flag generation thresholds** (configurable per school, sensible defaults):
- `ACADEMIC_DECLINE`: average drops ≥ 7.0 points term-over-term
- `ACADEMIC_IMPROVEMENT`: average rises ≥ 7.0 points term-over-term
- `ATTENDANCE_DECLINE`: attendance % drops ≥ 10 points term-over-term
- `CHRONIC_ABSENTEEISM`: attendance % < 75% for 2+ consecutive terms

#### `GET /api/academics/archives/<year_id>/promotions/<student_id>/rationale/`
**[Pain Point: promotion status badge has no "why" behind it]**

```json
{
  "student_id": 10,
  "promotion_status": "REPEATED",
  "primary_reason": "ACADEMIC",
  "supporting_average": 42.1,
  "supporting_attendance_pct": 68.0,
  "decided_by": "Mr. Adjei (Assistant Headmaster)",
  "notes": "Below 45% cumulative average across two consecutive terms; attendance also below policy threshold.",
  "decided_at": "2024-07-20T14:00:00Z"
}
```

`EnrollmentArchiveTab`'s promotion badge becomes clickable and opens this record inline — no more badges with no explanation behind them.

#### `GET /api/academics/archives/executive-summary/<year_id>/`
**[Pain Point: no exportable executive summary for board/inspector meetings]**

Single endpoint that assembles everything a headmaster needs for an external presentation into one payload (which the frontend then renders as a print/PDF-ready one-pager, reusing the `/print/` mechanism in §3.1).

```json
{
  "year_label": "2024/2025",
  "headline_kpis": {
    "total_enrolled": 412,
    "terms_completed": 3,
    "total_revenue": "184500.00",
    "overall_attendance_pct": 91.4,
    "promotion_rate_pct": 88.2
  },
  "academic_highlights": {
    "jhs_average": 82.4,
    "shs_average": 78.9,
    "top_performing_form": "Form JHS 3",
    "most_declined_form": "Form JHS 2",
    "consecutive_declining_forms": ["Form JHS 2"]
  },
  "attendance_highlights": {
    "chronic_absenteeism_count": 9,
    "forms_below_target": ["Form SHS 1"]
  },
  "finance_highlights": {
    "collection_rate_pct": 94.1,
    "outstanding_carried_forward": "9200.00"
  },
  "unacknowledged_flags_count": 12
}
```

---

### 3.3 Finance-officer-facing endpoints

#### `GET /api/finance/archives/<year_id>/reconciliation/`
**[Pain Point: no way to cross-check KPI revenue figure against the sum of individual ledger entries]**

```json
{
  "year_id": 5,
  "reported_total_revenue": "184500.00",
  "sum_of_transactions": "184500.00",
  "variance": "0.00",
  "status": "MATCHED",
  "breakdown_by_term": [
    { "term": "Term 1", "expected": "61500.00", "collected": "61500.00", "variance": "0.00" },
    { "term": "Term 2", "expected": "62000.00", "collected": "61200.00", "variance": "-800.00" },
    { "term": "Term 3", "expected": "61000.00", "collected": "61800.00", "variance": "800.00" }
  ]
}
```

If `status` is `MISMATCHED`, the response includes a `discrepancy_transactions` array listing the specific transaction IDs that fall outside expected billing records, so the finance officer isn't left to manually audit hundreds of rows to find the source of a mismatch.

#### `GET /api/finance/archives/<year_id>/breakdown/`
**[Pain Point: FinanceArchiveTab is a flat list — no grouping by term/class/payment method]**

| Param | Type | Notes |
|---|---|---|
| `group_by` | `term` \| `form` \| `payment_method` \| `term_form` | required |

```json
{
  "group_by": "payment_method",
  "groups": [
    { "key": "Mobile Money", "transaction_count": 210, "total_amount": "112300.00" },
    { "key": "Cash", "transaction_count": 58, "total_amount": "51200.00" },
    { "key": "Bank Transfer", "transaction_count": 8, "total_amount": "21000.00" }
  ],
  "grand_total": "184500.00"
}
```

#### `GET /api/finance/archives/outstanding/`
**[Pain Point: no aging/outstanding balance view — completed transactions only]**

Cross-year view (does not require picking a single `year_id`) of every currently-outstanding balance, backed by `DebtorCarryForward`.

| Param | Type | Notes |
|---|---|---|
| `status` | string | optional, default `OUTSTANDING,PARTIALLY_PAID` |
| `min_amount` | decimal | optional |
| `form` | string | optional (current-year form of the student) |

```json
{
  "results": [
    {
      "student_id": 44,
      "student_name": "Abena Owusu",
      "current_form": "Form JHS 2",
      "origin_year": "2023/2024",
      "outstanding_amount": "450.00",
      "status": "OUTSTANDING",
      "carried_into_year": "2024/2025"
    }
  ],
  "total_outstanding": "9200.00",
  "debtor_count": 21
}
```

#### `GET /api/finance/archives/trends/`
**[Pain Point: no multi-year financial trend — must manually export and merge spreadsheets]**

```json
{
  "series": [
    { "year": "2022/2023", "total_revenue": "162000.00", "collection_rate_pct": 89.5 },
    { "year": "2023/2024", "total_revenue": "175300.00", "collection_rate_pct": 91.2 },
    { "year": "2024/2025", "total_revenue": "184500.00", "collection_rate_pct": 94.1 }
  ],
  "trend_direction": "IMPROVING"
}
```

---

### 3.4 `CohortRiskAnalyzer` (background service, not directly exposed)

A scheduled job (runs on term-close, not only year-seal) that:
1. Pulls each student's current-term average and attendance %.
2. Compares against their prior term's figures.
3. Writes `StudentPerformanceFlag` rows where thresholds (§3.2) are crossed.
4. Aggregates per-form averages to detect cohort-level `consecutive_declining_terms`, feeding `GET /trends/cohort/`.

This is what makes flags **proactive** rather than something the headmaster has to notice by manually scrolling through the archive.

---

## 4. Updated Endpoint Mapping Table

| Endpoint URL | Method | Handler | Serves |
|---|---|---|---|
| `/api/academics/archives/years/` | GET | `ArchiveYearViewSet` | *(existing)* |
| `/api/academics/archives/<year_id>/summary/` | GET | `ArchiveYearViewSet.summary` | *(existing)* |
| `/api/academics/archives/<year_id>/grades/` | GET | `ArchiveGradeViewSet` | *(existing)* |
| `/api/academics/archives/<year_id>/enrollments/` | GET | `ArchiveEnrollmentViewSet` | *(existing)* |
| `/api/academics/archives/<year_id>/attendance/` | GET | `ArchiveAttendanceView` | *(existing)* |
| `/api/academics/archives/<year_id>/transactions/` | GET | `ArchiveTransactionViewSet` | *(existing)* |
| `/api/academics/archives/student-history/<student_id>/` | GET | `ArchiveStudentHistoryDrawer` | *(existing)* |
| `/api/academics/archives/search/` | GET | `ArchiveSearchView` | **NEW — Secretary** |
| `/api/academics/archives/bulk-export/` | POST | `BulkExportView` | **NEW — Secretary** |
| `/api/academics/archives/bulk-export/<job_id>/status/` | GET | `BulkExportStatusView` | **NEW — Secretary** |
| `/api/academics/archives/<year_id>/print/<resource_type>/` | GET | `ArchivePrintView` | **NEW — Secretary** |
| `/api/academics/archives/access-log/` | GET | `ArchiveAccessLogView` | **NEW — Secretary** |
| `/api/academics/archives/saved-filters/` | GET/POST | `SavedFilterViewSet` | **NEW — Secretary** |
| `/api/academics/archives/trends/student/<student_id>/` | GET | `StudentTrendView` | **NEW — Headmaster** |
| `/api/academics/archives/trends/cohort/` | GET | `CohortTrendView` | **NEW — Headmaster** |
| `/api/academics/archives/flags/` | GET | `PerformanceFlagViewSet` | **NEW — Headmaster** |
| `/api/academics/archives/flags/<id>/acknowledge/` | PATCH | `PerformanceFlagViewSet` | **NEW — Headmaster** |
| `/api/academics/archives/<year_id>/promotions/<student_id>/rationale/` | GET | `PromotionRationaleView` | **NEW — Headmaster** |
| `/api/academics/archives/executive-summary/<year_id>/` | GET | `ExecutiveSummaryView` | **NEW — Headmaster** |
| `/api/finance/archives/<year_id>/reconciliation/` | GET | `FinanceReconciliationView` | **NEW — Finance** |
| `/api/finance/archives/<year_id>/breakdown/` | GET | `FinanceBreakdownView` | **NEW — Finance** |
| `/api/finance/archives/outstanding/` | GET | `OutstandingBalanceView` | **NEW — Finance** |
| `/api/finance/archives/trends/` | GET | `FinanceTrendView` | **NEW — Finance** |

---

## 5. Frontend Store Updates

### 5.1 `archiveStore.js` — additions

```js
// existing fields unchanged: archivedYears, selectedYearId, summaryMetrics, terms, forms, studentHistory

// NEW
searchResults: [],
searchQuery: '',

bulkExportJob: {
  status: null,        // 'idle' | 'processing' | 'completed' | 'failed'
  jobId: null,
  downloadUrl: null,
  rowCounts: {},
},

savedFilters: {
  academic: null,
  enrollment: null,
  attendance: null,
  finance: null,
},

studentTrend: null,      // populated by GET /trends/student/<id>/
cohortTrend: null,       // populated by GET /trends/cohort/

performanceFlags: {
  items: [],
  unacknowledgedCount: 0,
},

executiveSummary: null,

financeReconciliation: null,
financeBreakdown: { groupBy: null, groups: [], grandTotal: null },
outstandingBalances: { items: [], totalOutstanding: null, debtorCount: 0 },
financeTrend: [],
```

### 5.2 New store actions

- `searchArchives(query, yearIds)`
- `requestBulkExport(payload)` / `pollBulkExportStatus(jobId)`
- `loadSavedFilter(tab)` / `saveFilter(tab, name, filters, isDefault)`
- `loadStudentTrend(studentId)`
- `loadCohortTrend(form, subjectId, yearIds)`
- `loadPerformanceFlags(filters)` / `acknowledgeFlag(flagId, note)`
- `loadPromotionRationale(yearId, studentId)`
- `loadExecutiveSummary(yearId)`
- `loadFinanceReconciliation(yearId)`
- `loadFinanceBreakdown(yearId, groupBy)`
- `loadOutstandingBalances(filters)`
- `loadFinanceTrend()`

**Behavioral rule:** on mount, every tab component first calls `loadSavedFilter(tab)` and applies the returned default filter set before its first data fetch — eliminating the "re-select Term/Form every session" friction identified by the secretary.

---

## 6. Updated API Wrappers (`PortalFrontEnd/src/api/admin/archives.js`)

```js
// existing wrappers unchanged: getYears, getSummaryMetrics, getGrades, getEnrollments,
// getAttendance, getTransactions, getStudentHistory

// NEW
export const searchArchives = (query, yearIds) => ...
export const requestBulkExport = (payload) => ...
export const getBulkExportStatus = (jobId) => ...
export const getPrintView = (yearId, resourceType, params) => ...   // returns blob/PDF
export const getAccessLog = (params) => ...
export const getSavedFilters = () => ...
export const saveFilter = (payload) => ...
export const deleteSavedFilter = (id) => ...

export const getStudentTrend = (studentId) => ...
export const getCohortTrend = (params) => ...
export const getPerformanceFlags = (params) => ...
export const acknowledgeFlag = (id, note) => ...
export const getPromotionRationale = (yearId, studentId) => ...
export const getExecutiveSummary = (yearId) => ...
```

New file: `PortalFrontEnd/src/api/finance/archiveFinance.js`

```js
export const getFinanceReconciliation = (yearId) => ...
export const getFinanceBreakdown = (yearId, groupBy) => ...
export const getOutstandingBalances = (params) => ...
export const getFinanceTrend = () => ...
```

---

## 7. Updated Component Hierarchy

```mermaid
graph TD
    AdminArchives[AdminArchives.jsx - Main Shell]
    KPIHalo[KPI Dashboard Cards]
    Tabs[Navigation Tab Selector]
    GlobalSearch[ArchiveGlobalSearch.jsx - NEW]
    BulkExportModal[BulkExportModal.jsx - NEW]

    AcademicArchiveTab[AcademicArchiveTab.jsx]
    EnrollmentArchiveTab[EnrollmentArchiveTab.jsx]
    AttendanceArchiveTab[AttendanceArchiveTab.jsx]
    FinanceArchiveTab[FinanceArchiveTab.jsx]

    MarkSheetTable[MarkSheetTable.jsx]
    ArchiveDrawer[ArchiveStudentHistoryDrawer.jsx]

    TrendChart[StudentTrendChart.jsx - NEW]
    CohortTrendPanel[CohortTrendPanel.jsx - NEW]
    FlagsInbox[PerformanceFlagsInbox.jsx - NEW]
    PromotionRationaleModal[PromotionRationaleModal.jsx - NEW]
    ExecSummaryView[ExecutiveSummaryView.jsx - NEW]

    ReconciliationPanel[FinanceReconciliationPanel.jsx - NEW]
    BreakdownChart[FinanceBreakdownChart.jsx - NEW]
    OutstandingLedger[OutstandingBalanceLedger.jsx - NEW]
    FinanceTrendChart[FinanceTrendChart.jsx - NEW]

    PrintPreviewModal[ArchivePrintPreviewModal.jsx - NEW]
    AccessLogPanel[ArchiveAccessLogPanel.jsx - NEW]

    AdminArchives --> KPIHalo
    AdminArchives --> GlobalSearch
    AdminArchives --> Tabs
    AdminArchives --> BulkExportModal
    AdminArchives --> AccessLogPanel

    Tabs --> AcademicArchiveTab
    Tabs --> EnrollmentArchiveTab
    Tabs --> AttendanceArchiveTab
    Tabs --> FinanceArchiveTab

    AcademicArchiveTab --> MarkSheetTable
    AcademicArchiveTab --> ArchiveDrawer
    AcademicArchiveTab --> CohortTrendPanel
    AcademicArchiveTab --> FlagsInbox
    ArchiveDrawer --> TrendChart

    EnrollmentArchiveTab --> PromotionRationaleModal

    AttendanceArchiveTab --> ArchiveDrawer
    AttendanceArchiveTab --> FlagsInbox

    FinanceArchiveTab --> ReconciliationPanel
    FinanceArchiveTab --> BreakdownChart
    FinanceArchiveTab --> OutstandingLedger
    FinanceArchiveTab --> FinanceTrendChart

    AdminArchives --> ExecSummaryView
    MarkSheetTable --> PrintPreviewModal
    EnrollmentArchiveTab --> PrintPreviewModal
    AttendanceArchiveTab --> PrintPreviewModal
    FinanceArchiveTab --> PrintPreviewModal
```

### 7.1 New component specifications

#### `ArchiveGlobalSearch.jsx`
- Persistent search bar in `AdminArchives.jsx` header, always visible regardless of active tab.
- Debounced (350ms) free-text input calling `searchArchives`.
- Results dropdown groups by student, showing every year that student appears in — clicking a year jumps directly into that year's context with the student's row pre-highlighted, skipping manual year/tab/filter navigation entirely.

#### `BulkExportModal.jsx`
- Checkbox list of resource types (`grades`, `enrollment`, `attendance`, `finance`).
- Multi-select year picker (chips, not a single dropdown).
- Format selector: `xlsx` (default, multi-sheet) / `csv` (zipped, one file per resource) / `pdf` (print-style, one file per resource).
- On submit: shows inline progress if async (`bulkExportJob.status`), then a download button once `completed`.

#### `StudentTrendChart.jsx`
- Line chart (recharts) of `average` and `attendance %` overlaid across terms/years, rendered inside `ArchiveStudentHistoryDrawer`.
- Markers on points where an `active_flags` entry exists, with a tooltip explaining the flag.

#### `CohortTrendPanel.jsx`
- Embedded inside `AcademicArchiveTab`, toggle-visible.
- Bar/line combo chart showing the selected form's average across terms/years.
- Highlights `consecutive_declining_terms` with a red banner: *"JHS 2 average has declined for 3 consecutive terms."*
- Sub-table: `subject_breakdown`, sortable by `delta_from_prior_term`, so the worst-performing subject surfaces at the top automatically.

#### `PerformanceFlagsInbox.jsx`
- A dedicated, badge-counted inbox (`unacknowledgedCount`) accessible from both `AcademicArchiveTab` and `AttendanceArchiveTab`.
- List of flags, each row: student name, flag type (color-coded), magnitude, term.
- "Acknowledge" button per row (optionally with a note) → `PATCH .../acknowledge/`.
- Filterable by form and flag type.

#### `PromotionRationaleModal.jsx`
- Opens when a promotion status badge is clicked in `EnrollmentArchiveTab`.
- Displays `primary_reason`, supporting average/attendance figures, decision-maker, notes, and decision date — turning an opaque badge into a defensible record.

#### `ExecutiveSummaryView.jsx`
- One-page, print-optimized layout consuming `GET /executive-summary/<year_id>/`.
- Sections: Headline KPIs, Academic Highlights, Attendance Highlights, Finance Highlights, Unacknowledged Flags count with a direct link into `PerformanceFlagsInbox`.
- "Export as PDF" button reuses `ArchivePrintPreviewModal`.

#### `FinanceReconciliationPanel.jsx`
- Shows `reported_total_revenue` vs `sum_of_transactions` side by side with a variance indicator (green check if matched, red warning with a "View Discrepancies" button if not).
- Per-term breakdown table with variance column.

#### `FinanceBreakdownChart.jsx`
- Toggle buttons: Group by Term / Form / Payment Method.
- Pie or bar chart (recharts) with a totals table beneath, matching the museum-ledger visual theme.

#### `OutstandingBalanceLedger.jsx`
- Cross-year table (not scoped to one `selectedYearId`) of every current debtor.
- Columns: Student, Current Form, Origin Year, Outstanding Amount, Status.
- Status badges match the existing color language (`OUTSTANDING` = red, `PARTIALLY_PAID` = amber, `SETTLED` = green) for visual consistency with `EnrollmentArchiveTab`'s promotion badges.
- Row click → jumps to that student's ledger detail (existing per-year `FinanceArchiveTab` scoped view).

#### `FinanceTrendChart.jsx`
- Multi-year line chart: `total_revenue` and `collection_rate_pct` across all sealed years, single screen, no manual spreadsheet merging required.

#### `ArchivePrintPreviewModal.jsx`
- Generic wrapper used by every tab's "Print" action.
- Fetches the PDF blob from `getPrintView`, renders in an in-browser preview pane, offers "Print" (browser print dialog) and "Download" actions.
- Every open of this modal logs an `ArchiveAccessLog` row with `action=PRINT`.

#### `ArchiveAccessLogPanel.jsx`
- Admin/Headmaster-only panel (permission-gated), accessible from `AdminArchives.jsx`.
- Filterable table of `ArchiveAccessLog` entries: who, what, when, scope.
- Exists purely for accountability — not intended as a punitive monitoring feature, and should be framed that way in the UI copy (e.g., "Records Activity Log" rather than "Surveillance").

---

## 8. Visual Styling Additions (`AdminArchives.css`)

Extends the existing "Museum/Historical sealed ledger" theme rather than introducing a new visual language:

- **Flag indicators**: small red/amber dot badges on `MarkSheetTable` rows and `AttendanceArchiveTab` rows where an active `StudentPerformanceFlag` exists — styled as a "wax drip" motif consistent with the wax-seal branding already in use.
- **Trend arrows**: subtle up/down chevrons next to cohort averages in `CohortTrendPanel`, using the existing gold (`var(--genesis-gold)`) for improvement and a muted brick-red for decline — avoiding harsh alert-red to stay in keeping with the parchment aesthetic.
- **Print stylesheet**: a dedicated `@media print` block ensuring the sepia background wash and paper-grain overlay do **not** print (would waste ink and obscure text) — print output should be clean black-on-white with just the gold hairline borders and letterhead retained.
- **Outstanding balance ledger**: uses the same "locked wax seal" iconography as sealed years, but in an unlit/greyscale variant, to visually communicate "this debt originated in a sealed year but is still active."

---

## 9. Non-Functional Requirements

### 9.1 Permissions
- `ArchiveAccessLogPanel` and `PromotionRationaleModal` (write actions) restricted to `Headmaster`, `Assistant Headmaster`, and `Admin` roles.
- `bulk-export` and `print` actions available to `Secretary`, `Finance Officer`, `Headmaster`, `Admin` — logged regardless of role.
- `outstanding` and `reconciliation` endpoints restricted to `Finance Officer`, `Headmaster`, `Admin`.
- Cross-year endpoints (`search`, `trends/*`, `outstanding`, `finance/trends`) must still respect tenant isolation — a school's data must never be queryable across tenants, even though it now spans multiple years within one tenant.

### 9.2 Performance
- All cross-year aggregation endpoints (`trends/*`, `search`, `finance/trends`) must be backed by materialized/cached aggregates refreshed on term-close and year-seal events — not computed live on every request, since summing across many sealed years on demand does not scale as archive history grows.
- `bulk-export` async threshold (~2,000 rows) is configurable per deployment, since school size varies significantly between a small basic school and a large SHS.

### 9.3 Data integrity
- `DebtorCarryForward` creation at seal time must be idempotent — re-running `archive_year()` (e.g., in a retry scenario) must not create duplicate carry-forward rows for the same student/year pair.
- `StudentPerformanceFlag` generation must be idempotent per student/term/flag_type — re-running the term-close job should update, not duplicate, existing flags.

### 9.4 Auditability
- `ArchiveAccessLog` rows are themselves immutable and excluded from any bulk-delete or data-retention purge shorter than the statutory record-keeping period for Ghanaian basic/secondary schools.

---

## 10. Suggested Implementation Phasing

| Phase | Scope | Rationale |
|---|---|---|
| **Phase 1** | `ArchiveAccessLog`, Global Search, Saved Filters, Print views | Lowest complexity, immediate day-to-day relief for the Secretary role, no new analytical engines required |
| **Phase 2** | Bulk Export Engine (sync path first, async later) | High-value, moderate complexity; unlocks compliance/reporting requests that currently take hours |
| **Phase 3** | `DebtorCarryForward`, Finance Reconciliation, Finance Breakdown, Finance Trend | Finance officer's reconciliation pain is acute at year-end; deliver before the next year-seal cycle |
| **Phase 4** | `PromotionDecisionRationale`, Cohort/Student Trend endpoints, `CohortRiskAnalyzer`, Performance Flags, Executive Summary | Highest complexity (new background job, threshold tuning); deliver once Phases 1–3 are stable and generating clean underlying data |

---

## 11. Summary of Pain Points Resolved

| Role | Pain Point | Resolved By |
|---|---|---|
| Secretary | No bulk/batch export | `BulkExportEngine`, `BulkExportModal.jsx` |
| Secretary | No print-friendly view | `ArchivePrintView`, `ArchivePrintPreviewModal.jsx` |
| Secretary | No cross-year search | `ArchiveSearchView`, `ArchiveGlobalSearch.jsx` |
| Secretary | No audit trail | `ArchiveAccessLog`, `ArchiveAccessLogPanel.jsx` |
| Secretary | Repeated filter re-entry | `ArchiveSavedFilter` |
| Headmaster | No cross-year/term trend view | `StudentTrendView`, `CohortTrendView` |
| Headmaster | No decline/improvement flagging | `StudentPerformanceFlag`, `CohortRiskAnalyzer`, `PerformanceFlagsInbox.jsx` |
| Headmaster | No subject-level cohort breakdown | `subject_breakdown` in cohort trend payload |
| Headmaster | Promotion status has no rationale | `PromotionDecisionRationale`, `PromotionRationaleModal.jsx` |
| Headmaster | No exportable executive summary | `ExecutiveSummaryView` |
| Finance | No outstanding/aging balance view | `DebtorCarryForward`, `OutstandingBalanceLedger.jsx` |
| Finance | No reconciliation support | `FinanceReconciliationView` |
| Finance | No grouped breakdown (term/class/method) | `FinanceBreakdownView` |
| Finance | No multi-year financial trend | `FinanceTrendView` |
| Finance | No debtor carry-forward across years | `DebtorCarryForward` linked at seal time |

