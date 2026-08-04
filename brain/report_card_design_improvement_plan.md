# Report Card Design Feature — Improvement Plan

## Information Gathered
- Found the admin “report card design” UI as `PortalFrontEnd/src/pages/Admin/ReportCardTemplateGallery.jsx`.
- Styling is in `PortalFrontEnd/src/pages/Admin/ReportCardTemplateGallery.css`.
- The current feature is a *template gallery + preview modal* with filters, sorting, and a “Continue to Designer” CTA.
- The templates are currently hard-coded in the component (no backend-driven list, no real persistence, no per-tenant/templates).
- The UX currently includes: skeleton loading, grouped sections, search + chips + curriculum/category/orientation/paper size filters, grid/list view toggle, and a preview modal.

## Key Gaps / Opportunities
1. Missing “Designer” workflow in this area (CTA sets a message only; no route/workflow integration here).
2. Templates are hard-coded, so you can’t: enable/disable per school, update templates without redeploy, or store template metadata/versions.
3. Preview is a static mock; it doesn’t show what data fields actually render (marks, remarks, signatures, student photo, conduct grade, etc.).
4. No “diff/changes” view (e.g., switching template should show which fields/features will change).
5. No accessibility polish beyond basic semantics; keyboard focus management for modal/sticky actions is limited.
6. Performance and maintainability issues: large inline arrays and complex filter logic in a single component.

## Plan (What to Improve)
### A) Connect the gallery to real backend-driven templates
- Add API endpoints to fetch templates and template metadata (per tenant/school, with versioning).
- Replace hard-coded `templates`/`sections` with fetched data.
- Persist “selected template” in state and optionally in the backend (so admins return later).

### B) Upgrade the “Preview” into a data-driven preview
- Use an endpoint that returns a compiled preview schema (fields included + sample data placeholders).
- Render preview using a template “capabilities” model (e.g., includes: QR, signatures, remarks, attendance, conduct grade).
- Show a “Preview with sample student” toggle to visualize real layout constraints.

### C) Add a clear “what changes if I choose this template?” panel
- When selecting a template, show:
  - Included fields (as checklist)
  - Missing fields compared to current template (if switching)
  - Pages, paper size, orientation
  - Compatibility notes (e.g., SHS vs Basic)

### D) Improve routing & workflow completion
- Make “Continue to Designer” navigate to a real designer route (e.g., `PATHS.ADMIN.REPORT_CARD_DESIGNER?...templateId=`).
- Carry templateId via query params or route params.

### E) UX/accessibility improvements
- Modal: focus trap + ESC-to-close + restore focus to previously focused element.
- Sticky action bar: ensure it doesn’t overlap content on small screens; add spacing and accessible labels.

### F) Refactor for maintainability & performance
- Extract:
  - template data loader hook
  - filtering/sorting utility functions
  - presentational components: FilterBar, TemplateCard, PreviewModal, StickyActions

## Dependent Files to Edit
- `PortalFrontEnd/src/pages/Admin/ReportCardTemplateGallery.jsx`
- `PortalFrontEnd/src/pages/Admin/ReportCardTemplateGallery.css`
- Likely add new files under `PortalFrontEnd/src/pages/Admin/...` or `PortalFrontEnd/src/components/...` for extracted components.
- Backend (Django): likely add/update APIs in `Website_Portal/portal/api/...` or `academics/...` depending on existing architecture.

## Followup steps
- Implement frontend gallery improvements.
- Implement backend templates API.
- Wire “Continue” into designer workflow.
- Test: run frontend build/lint and manually validate template selection + modal.


