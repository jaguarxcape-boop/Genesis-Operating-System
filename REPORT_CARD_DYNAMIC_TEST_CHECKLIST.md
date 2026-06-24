# Student Report Card Dynamic Test Checklist (Admin-Configurable)

## 0) Testing Status
- ✅ Tests run: **None yet**
- Focus: Verify the report card is **fully dynamic** (school/tenant admin-configurable) and removes hardcoded grading/copy/currency from `StudentReportCard.jsx`.

---

## 1) Preconditions (must be true)
- [ ] Admin has configured for the school/tenant (per `TODO_REPORT_CARD_DYNAMIC.md` categories):
  - [ ] **Grading Scale Setup**: grading scale rows (at minimum: `min_score`, `max_score`, `grade_value`)
  - [ ] **Score Weighting Setup**: header labels/weights (at minimum: `class_weight_percent`, `exam_weight_percent`, optional `total_weight_percent`)
  - [ ] **Report Card Copy / Lock Policy**:
    - [ ] `locked_title`, `locked_message`
    - [ ] `withheld_title`, `withheld_message`
    - [ ] `pending_badge_label`
- [ ] Tenant finance/currency is set correctly (UI uses payload/config; **no hardcoded `GH₵` string** in React).
- [ ] Student exists with a valid `term_id` that exercises:
  - [ ] Released state
  - [ ] Pending/Locked state
  - [ ] Withheld/Clearance blocked state

---

## 2) Critical-path Backend/API Tests

Primary endpoints impacted:
- [ ] `GET /api/student/report-card/`
- [ ] `GET /api/student/report-card/<term_id>/`

### 2.0 Response schema assertions (must hold for all relevant states)
For each successful call (and for `403` states where applicable), confirm payload includes:
- [ ] `grading_scale` **(array)** exists (non-null)
- [ ] `score_weighting` **(object)** exists (non-null)
- [ ] `report_text` **(object)** exists (non-null)

Confirm types/shape:
- [ ] `grading_scale[]` row objects include:
  - [ ] `min_score` (number)
  - [ ] `max_score` (number)
  - [ ] `grade_value` (string/number)
- [ ] `score_weighting` includes:
  - [ ] `class_weight_percent` (number)
  - [ ] `exam_weight_percent` (number)
  - [ ] `total_weight_percent` (number) **or documented default exists**
- [ ] `report_text` includes:
  - [ ] `locked_title`, `locked_message`
  - [ ] `withheld_title`, `withheld_message`
  - [ ] `pending_badge_label`

> If implementation adds extra keys (e.g., per-row remarks, currency helpers, template variables), document them and extend checklist keys accordingly.

### 2.1 Released (happy path)
- [ ] Response status is `200 OK`
- [ ] `grading_scale` reflects admin-configured boundaries + `grade_value`
- [ ] `score_weighting` reflects admin-configured header weights/labels
- [ ] `report_text` reflects configured badge/copy values where applicable
- [ ] No config fields are ignored: changing admin config changes API values (and therefore UI).

### 2.2 Withheld / Clearance blocked
- [ ] Clearance failure returns `403` (or your documented error contract)
- [ ] Response includes:
  - [ ] `withheld: true` (or documented equivalent)
  - [ ] withheld copy derived from `report_text` (or equivalent dynamic fields)
- [ ] Currency presentation:
  - [ ] UI does not assume/hardcode `GH₵`
  - [ ] API supplies currency info/format needed by UI (directly or via `finance.currency`/equivalent field)

### 2.3 Pending / Locked (term audit/pending release)
- [ ] Term not released returns `403` (or documented error contract)
- [ ] Locked UI content is sourced from API-provided `report_text` (no hardcoded English in React)

### 2.4 Shape and null safety / backward compatibility
- [ ] If any admin config is missing/incomplete, API still returns required keys:
  - [ ] `grading_scale`, `score_weighting`, `report_text`
  - [ ] and uses documented defaults where necessary
- [ ] React does not crash if optional fields (e.g., per-row remarks) are missing
- [ ] Partial config does not produce malformed shapes (no `undefined` where array/object is expected)

---

## 3) Critical-path Frontend / Web UI Tests
Component under test:
- **`PortalFrontEnd/src/pages/Student/StudentReportCard.jsx`**

### 3.1 Released state rendering
- [ ] Grading scale table rows render from `data.grading_scale`
- [ ] Column headers render from `data.score_weighting`:
  - [ ] No hardcoded `50% / 50% / 100%` (or similar) literals
  - [ ] Header labels/weights match API values
- [ ] Badge labels come from `data.report_text` (e.g., pending)
- [ ] **Hardcoded grading boundaries/grade outputs removed**:
  - [ ] No embedded min/max ranges
  - [ ] No embedded grade output strings that should come from `data.grading_scale`

### 3.2 Withheld/Locked state rendering
- [ ] Withheld title + messages come from `data.report_text`
- [ ] Locked title + messages come from `data.report_text`
- [ ] Arrears/balance currency is derived from payload/config:
  - [ ] No `GH₵` string literal in React
- [ ] “Go Back” behavior remains functional

### 3.3 Term switcher
- [ ] Term dropdown switches `term_id`
- [ ] Report updates and reflects correct dynamic config for the selected term

### 3.4 Print behavior
- [ ] Print view shows the same dynamic grading table and configured headings/copy
- [ ] No layout break when printing

### 3.5 Responsive behavior (minimum)
- [ ] On small screens, grading rows and headers remain readable (no overlap/truncation that breaks meaning)

### 3.6 Hardcoded-literal removal checks (Definition-level)
Run these as code review + runtime checks:
- [ ] `StudentReportCard.jsx` contains **no hardcoded grading ranges** (min/max boundary literals)
- [ ] `StudentReportCard.jsx` contains **no hardcoded grade output lists** that should be in `data.grading_scale`
- [ ] `StudentReportCard.jsx` contains **no hardcoded “locked/withheld/pending” copy strings**
- [ ] `StudentReportCard.jsx` contains **no hardcoded `GH₵` currency symbol/format**
- [ ] Any English titles/messages shown in the lock/withheld UI come from `data.report_text` (or an explicitly approved centralized constants file)

---

## 4) Admin Config Propagation Matrix (Admin → API → UI)

### 4.1 Grading Scale Setup
- [ ] Admin updates `min_score`, `max_score`, `grade_value`
- [ ] API: refresh `GET /api/student/report-card/<term_id>/`
- [ ] UI: grading table rows reflect updated ranges + `grade_value`

### 4.2 Score Weighting Setup
- [ ] Admin updates `class_weight_percent`, `exam_weight_percent`, (`total_weight_percent` if used)
- [ ] API: confirm `score_weighting` values changed in payload
- [ ] UI: column headers/weights reflect new values

### 4.3 Report Card Policies (lock/withheld/pending)
- [ ] Admin updates `locked_title`, `locked_message`
- [ ] API: trigger locked scenario; verify `report_text.locked_*` matches config
- [ ] UI: locked UI title/message matches config
- [ ] Admin updates `withheld_title`, `withheld_message`
- [ ] API: trigger withheld scenario; verify `report_text.withheld_*` matches config
- [ ] UI: withheld UI title/message matches config
- [ ] Admin updates `pending_badge_label`
- [ ] API: refresh released/pending payload
- [ ] UI: pending badge uses updated label

---

## 5) Pass/Fail Criteria (Definition of Done for Critical-path)
Mark the task “worked” only if **all** are true:
- [ ] React renders grading scale + score headers + lock/withheld/pending copy exclusively from API/config (`data.grading_scale`, `data.score_weighting`, `data.report_text`)
- [ ] `StudentReportCard.jsx` contains **no** hardcoded grading boundaries/outputs and **no** hardcoded lock/withheld/pending copy
- [ ] `StudentReportCard.jsx` does not hardcode `GH₵` (currency is derived from payload/config)
- [ ] Backend always returns required dynamic keys (`grading_scale`, `score_weighting`, `report_text`) with correct shapes/types
- [ ] Admin changes propagate immediately: API response changes, and UI updates accordingly (no stale caching/regression)

---

## 6) Remaining Thorough Testing Areas (optional later)
- [ ] Edge cases:
  - [ ] Config missing for some tenant → documented defaults are used; UI still renders
  - [ ] `grading_scale` empty → defined UI behavior (no crash)
  - [ ] Extremely large `grading_scale` lists → UI still renders + print works
  - [ ] Very long/Unicode school copy strings → no layout break
- [ ] Multi-tenant isolation:
  - [ ] School A admin config must not appear in School B report cards
- [ ] Regression across related pages:
  - [ ] Student dashboard, results archive, student grades, remarks
- [ ] Performance:
  - [ ] report-card API response time acceptable under realistic load
