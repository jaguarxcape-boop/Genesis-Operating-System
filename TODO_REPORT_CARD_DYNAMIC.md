# TODO: Make Student Report Card Fully Dynamic (Admin-Configurable)

## Goal
Remove hardcoded report-card data in `StudentReportCard.jsx` and make the report-card grading scale, score-weight headers, and lock/withheld copy fully configurable by **school-level admin** (Admin Dashboard).

---

## 1) Audit current hardcoded items (Frontend)
- [ ] Identify all literals in `PortalFrontEnd/src/pages/Student/StudentReportCard.jsx` that should become dynamic:
  - [ ] Grading scale ranges + grade outputs (currently embedded in JSX)
  - [ ] Score weight labels (currently “50% / 50% / 100%” in headers)
  - [ ] Lock/withheld titles + messages (hardcoded English)
  - [ ] “Current Arrears: GH₵...” (currency symbol hardcoded)
  - [ ] Default remark text fallback
  - [ ] Branding fallback defaults (motto/address/phone/email) if tenant values are missing

Deliverable: a checklist of every hardcoded field and the data source it should use.

---

## 1.1) Leverage existing admin features (discovered)
From the existing frontend admin pages, we can reuse parts of the current grading infrastructure instead of building everything from scratch:
- [ ] `PortalFrontEnd/src/pages/Admin/AdminGradingSettings.jsx` already provides:
  - [ ] **Grading criteria/weightage** management (`ca_weightage`, `exam_weightage`) via `/admin/grading-criteria/`
  - [ ] **Results withholding policy** management via `PATCH /accounts/schools/${schoolId}/` (`results_withholding_threshold`)

Deliverable: list of existing endpoints/pages that can be extended to support:
- [ ] grading scale boundaries used by report card
- [ ] report card copy (lock/withheld/pending) configurable by school
- [ ] score-weight header labels driven from stored criteria/weightage


---

## 2) Admin Dashboard: add configuration screens (School level)
Create admin UIs (tenant-scoped) so school admins can set:

### 2.1 Grading Scale Setup
- [ ] Build Admin page: **Academics → Grading Scales**
- [ ] Scope configuration by at least:
  - [ ] `school_id` / tenant
  - [ ] Optional: `level` or `class_group`
  - [ ] Optional: `effective_term` / `year`
- [ ] Configure rows:
  - [ ] `min_score`
  - [ ] `max_score`
  - [ ] `grade_value` (string/number displayed on report)

### 2.2 Score Weighting Setup
- [ ] Build Admin page: **Academics → Score Weighting** (or integrate into Grading Scales page)
- [ ] Scope by:
  - [ ] tenant (required)
  - [ ] optional level/class group
  - [ ] optional effective term/year
- [ ] Configure:
  - [ ] `class_weight_percent`
  - [ ] `exam_weight_percent`
  - [ ] `total_weight_percent` (default 100)

### 2.3 Report Card Copy / Lock Policy
- [ ] Build Admin page: **Academics → Report Card Policies**
- [ ] Scope by tenant (required), optional effective term/year
- [ ] Configure copy fields:
  - [ ] `locked_title`
  - [ ] `locked_message`
  - [ ] `withheld_title`
  - [ ] `withheld_message` (template or backend-injected `message` + `balance`)
  - [ ] `pending_badge_label` (e.g., “Pending”)

### 2.4 Branding Defaults (only if not already present)
- [ ] If tenant branding exists, reuse it.
- [ ] If not, add optional fields:
  - [ ] `motto`
  - [ ] `address`
  - [ ] `phone`
  - [ ] `email`

Deliverable: admin UI CRUD + validation + tenant scoping.

---

## 3) Backend: extend report-card API contract
Update the `/student/report-card/` endpoint so the frontend receives:

- [ ] `grading_scale` (array of {min,max,grade})
- [ ] `score_weighting` ({class_weight_percent, exam_weight_percent, total_weight_percent})
- [ ] `report_text` (lock/withheld titles/messages/badge label)

Also ensure withheld/403 responses include what the UI needs:
- [ ] currency for arrears display (avoid hardcoded GH₵)
- [ ] formatted balance or currency + numeric arrears

Deliverable: stable response schema documented in code.

---

## 4) Frontend: remove hardcoded rendering
Update `StudentReportCard.jsx` to render from API fields:

- [ ] Replace grading scale JSX block with `data.grading_scale`
- [ ] Replace header weights with `data.score_weighting`
- [ ] Replace hardcoded lock/withheld UI copy with `data.report_text`
- [ ] Replace `GH₵` with backend-provided currency/format
- [ ] Replace default remark fallback with configurable value (or keep but centralized constant)

Deliverable: no grading scale/weighting/copy literals remain in the report component.

---

## 5) Migration strategy + defaults
- [ ] Provide initial default config records for existing schools
- [ ] Ensure backward compatibility if older records don’t have configs:
  - [ ] backend returns defaults
  - [ ] frontend gracefully handles missing fields (warn + fallback)

Deliverable: zero-breaking deploy.

---

## 6) Testing
- [ ] Test report rendering for multiple tenants:
  - [ ] standards-like grading (letters)
  - [ ] numeric grading scales
- [ ] Test lock/withheld states:
  - [ ] correct titles/messages from admin config
- [ ] Print/PDF check:
  - [ ] table pagination + scale table appears correctly

Deliverable: validated across tenant configurations.

---

## Files likely involved (to be confirmed)
- Frontend:
  - `PortalFrontEnd/src/pages/Student/StudentReportCard.jsx`
- Admin:
  - existing academics/grading configuration pages/components (to be located)
- Backend:
  - `/student/report-card/` endpoint + models/migrations for:
    - grading scale config
    - score weighting config
    - report card policy copy

---

## Completion criteria
- [ ] Admin can configure grading scale, weight labels, and lock/withheld copy.
- [ ] Student report card renders exclusively from backend-provided configuration.
- [ ] No hardcoded grading scale ranges/outputs remain.
- [ ] Withheld/arrears currency is not hardcoded (GH₵ removed).

