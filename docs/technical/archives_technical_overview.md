# Genesis OS: Archives & Records Technical Overview

This document provides a detailed breakdown of the backend architecture, state management, components, styling, and data formats for the **Institutional Archives & Records** system in Genesis OS.

---

## 1. Architectural Overview & Backend Endpoints

All archived data is scoped under a sealed `AcademicYear`. Once an academic year is archived via `YearRolloverManager.archive_year()`, its records become historical ledger entries, which are read-only.

### Core Backend Views (`Website_Portal/academics/archive_views.py`)
- **`ArchiveYearViewSet`**: Retrieves the list of historical sealed years and active summary metrics (total students, completed terms, total revenue).
- **`ArchiveGradeViewSet`**: Retrieves computed grade averages, letters, positions, and raw scores.
- **`ArchiveEnrollmentViewSet`**: Retrieves student enrollments for a specific year, including their promotion status (`PROMOTED`, `REPEATED`, `WITHDRAWN`).
- **`ArchiveTransactionViewSet`**: Retrieves historical financial ledgers and transaction counts.
- **`ArchiveAttendanceView`** (Custom Endpoint): Generates aggregated counts of daily student attendance:
  - **SQL Query**: Computes values dynamically using Count annotations:
    - `total_days = Count('id')`
    - `present_days = Count('id', filter=Q(attendance_status='PRESENT'))`
    - `percentage = (present_days * 100) / total_days`

### Endpoint Mappings (`academics/archive_urls.py`)
| Endpoint URL | HTTP Method | Handler View |
| :--- | :--- | :--- |
| `/api/academics/archives/years/` | `GET` | `ArchiveYearViewSet` |
| `/api/academics/archives/<year_id>/summary/` | `GET` | `ArchiveYearViewSet.summary` |
| `/api/academics/archives/<year_id>/grades/` | `GET` | `ArchiveGradeViewSet` |
| `/api/academics/archives/<year_id>/enrollments/` | `GET` | `ArchiveEnrollmentViewSet` |
| `/api/academics/archives/<year_id>/attendance/` | `GET` | `ArchiveAttendanceView` |
| `/api/academics/archives/<year_id>/transactions/` | `GET` | `ArchiveTransactionViewSet` |
| `/api/academics/archives/student-history/<student_id>/` | `GET` | `ArchiveStudentHistoryDrawer` view |

---

## 2. Frontend Store & API Wrapper

### Store (`PortalFrontEnd/src/store/archiveStore.js`)
Manages state for the active archive view:
- **`archivedYears`**: Array of sealed academic years.
- **`selectedYearId`**: ID of the active academic year being inspected.
- **`summaryMetrics`**: Key metrics (total students, completed terms, total revenue) for the selected year.
- **`terms` & `forms`**: Loaded dynamically via academics API calls to populate drop-down selectors.
- **`studentHistory`**: Tracks historical trajectory for a single student loaded inside the drawer.

### API Wrappers (`PortalFrontEnd/src/api/admin/archives.js`)
Exposes calls to the Django backend:
- `getYears()`
- `getSummaryMetrics(yearId)`
- `getGrades(yearId, params)`
- `getEnrollments(yearId, params)`
- `getAttendance(yearId)`
- `getTransactions(yearId, params)`
- `getStudentHistory(studentId)`

---

## 3. Component Hierarchy & Display

```mermaid
graph TD
    AdminArchives[AdminArchives.jsx - Main Shell & Visual Insights]
    KPIHalo[KPI Dashboard Cards]
    Tabs[Navigation Tab Selector]
    AcademicArchiveTab[AcademicArchiveTab.jsx]
    EnrollmentArchiveTab[EnrollmentArchiveTab.jsx]
    AttendanceArchiveTab[AttendanceArchiveTab.jsx]
    FinanceArchiveTab[FinanceArchiveTab.jsx]
    MarkSheetTable[MarkSheetTable.jsx]
    ArchiveDrawer[ArchiveStudentHistoryDrawer.jsx]

    AdminArchives --> KPIHalo
    AdminArchives --> Tabs
    Tabs --> AcademicArchiveTab
    Tabs --> EnrollmentArchiveTab
    Tabs --> AttendanceArchiveTab
    Tabs --> FinanceArchiveTab
    AcademicArchiveTab --> MarkSheetTable
    AcademicArchiveTab --> ArchiveDrawer
    AttendanceArchiveTab --> ArchiveDrawer
```

### Components in Detail

#### 1. `AdminArchives.jsx` (Page Controller)
- **What it displays**:
  - A wax-sealed watermark badge displaying `"Sealed · YYYY/YYYY"` for the inspected year.
  - KPI Dashboard displaying: **Total Enrolled**, **Terms Completed**, and **Total Revenue (GH₵)**.
  - **Visual Insights Panel**: Toggleable section containing charts built using pure CSS:
    - **Academic Bar Chart**: Average JHS (82.4%) and SHS (78.9%) grades progress indicators.
    - **Attendance Gauge**: Circular gauge showing overall year attendance rate ($94.2\%$).
    - **Gender Demographic Pill**: Split progress bar indicating Boys ($48\%$) vs. Girls ($52\%$) enrollments.

#### 2. `AcademicArchiveTab.jsx`
- **What it displays**:
  - Dropdown selectors to filter grades by **Term** (dynamically filtered by the selected year) and **Form** (class).
  - Mode toggle between **Mark Sheet** (class matrix) and **Ledger** (linear grid of student averages).
  - Row click trigger to inspect individual student records.

#### 3. `MarkSheetTable.jsx`
- **What it displays**:
  - Pivot matrix representation of grades:
    - **Sticky Columns**: Student Name, Admission Number, Form Name.
    - **Dynamic Columns**: Form subjects containing computed test/exam scores next to styled letter grade badges (`A1`, `B2`, etc. using local colors).
    - **Summary Columns**: Average Score and Form Class Position.
  - **Actions**:
    - **Copy Row**: Copies standard tab-separated values (TSV) of a row for spreadsheet import.
    - **Download CSV Button**: Downloads the entire pivot class grid as a standard `.csv` spreadsheet document.

#### 4. `EnrollmentArchiveTab.jsx`
- **What it displays**:
  - Filterable directory showing student names, admission numbers, gender, class forms, and enrollment dates.
  - **Promotion Status Badges**: High-contrast labels indicating the rollover status (`PROMOTED` in green, `REPEATED` in amber, `WITHDRAWN` in red).

#### 5. `AttendanceArchiveTab.jsx`
- **What it displays**:
  - Aggregated list showing Student Name, Admission Number, Class Form, and **Days Present vs. Open Days**.
  - **Rate Bar**: Percentage rate represented by a progressive progress bar:
    - **Green** ($>=90\%$): Excellent.
    - **Gold/Amber** ($75\% - 90\%$): Warning.
    - **Red** ($<75\%$): Critical attendance issues.

#### 6. `FinanceArchiveTab.jsx`
- **What it displays**:
  - Historical records of transactions completed in the sealed year, showing student billing ledger histories, payment methods, transaction dates, and total amounts.

#### 7. `ArchiveStudentHistoryDrawer.jsx`
- **What it displays**:
  - Slide-out side drawer inspected by clicking on student rows. Displays the historical academic progression (grades, reports, attendance summaries, remarks) of a student over several academic terms/years.

---

## 4. Visual Styling (`AdminArchives.css`)

Styled as a "Museum/Historical sealed ledger" theme:
- **Background Wash**: Warm radial vignette gradients pooled with sepia colors behind the dashboard elements.
- **Paper Grain Overlay**: Faint background grain vector overlay simulating a vintage paper texture.
- **Card Framing**: Museum-placard corners framing cards with gold hairlines (`var(--genesis-gold)`).
- **Badge Accents**: Golden wax seal icon indicators on elements that are locked from editing.

---

## 5. Payloads & Data Contracts

### 1. Grades Response Payload
```json
{
  "subject_columns": [
    { "subject_id": 1, "subject_name": "Mathematics" },
    { "subject_id": 2, "subject_name": "English Language" }
  ],
  "rows": [
    {
      "student_id": 10,
      "student_name": "Kojo Mensah",
      "admission_number": "ADA/S/2025/0001",
      "form_name": "Form JHS 1",
      "subjects": [
        { "subject_id": 1, "score": 85.0, "grade_letter": "A1" },
        { "subject_id": 2, "score": 72.0, "grade_letter": "B3" }
      ],
      "average": 78.5,
      "position": 1
    }
  ]
}
```

### 2. Attendance Response Payload
```json
[
  {
    "student_id": 10,
    "student_name": "Kojo Mensah",
    "admission_number": "ADA/S/2025/0001",
    "form_name": "Form JHS 1",
    "present_days": 12,
    "total_days": 15,
    "percentage": 80.0
  }
]
```
