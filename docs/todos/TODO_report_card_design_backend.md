# TODO - Report Card Design (Backend-first implementation)

## Step 1: Backend API (admin)
- [ ] Add admin API endpoints for:
  - [ ] GET list of report card templates (tenant-aware)
  - [ ] GET template preview schema (layout-only schema + placeholders)
- [ ] Wire endpoints into `Website_Portal/portal/api/api_urls.py`
- [ ] Implement view classes in `Website_Portal/portal/api/admin_views.py`

## Step 2: Frontend wiring
- [ ] Add frontend API wrapper(s) under `PortalFrontEnd/src/api/admin/*.js`
- [ ] Replace hard-coded templates in `ReportCardTemplateGallery.jsx` with fetched templates
- [ ] Update Preview modal to use preview schema endpoint

## Step 3: QA
- [ ] Run frontend build/lint (if available)
- [ ] Manual smoke test: load admin template gallery, filter/search, select template, open preview
- [ ] Confirm modal remains responsive and shows schema fields

