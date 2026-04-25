# Frontend/Backend Migration Roadmap

Comprehensive plan to convert the St. Francis Portal from server-rendered Django to a React SPA with a DRF backend API.

**Timeline:** 10 weeks | **Current Phase:** Phase 1

---

## Phase 1: Foundation & Handoff Stabilization ✅ IN PROGRESS

**Timeline:** Weeks 1-2 | **Target Date:** April 29, 2026

### Task 1.1: Git Setup & Branch Strategy
- [x] Create feature branch: `feature/frontend-backend-split`
- [x] Update `.gitignore` for Python + Node.js artifacts
- [ ] Clean up git history (document first 2 commits)

**Status:** Branch ready. .gitignore created.

### Task 1.2: API Contract Specification
- [ ] Create `API_SPEC.md` with all endpoint definitions
- [ ] Document auth flow (login, refresh, me, logout)
- [ ] Document student endpoints (dashboard, grades, profile, report card)
- [ ] Document teacher endpoints (dashboard, classes, marks)
- [ ] Get approval from frontend/backend team

**Deliverable:** `API_SPEC.md` (see Website_Portal/API_SPEC.md)

### Task 1.3: Settings Validation & Token Blacklist
- [ ] Add `rest_framework_simplejwt.token_blacklist` to INSTALLED_APPS
- [ ] Update SIMPLE_JWT['BLACKLIST_AFTER_ROTATION'] to True
- [ ] Run migrations to enable token blacklist
- [ ] Add AUTH_USER_MODEL to REST_FRAMEWORK config
- [ ] Verify logout works end-to-end

**Risk Mitigation:** Without this, logout tokens won't be revoked.

---

## Phase 2: Frontend Shell ⏱️ BLOCKED (waiting for Phase 1)

**Timeline:** Weeks 2-3 | **Start Date:** April 30, 2026

- Install React Router, Zustand, Axios
- Build folder structure (api/, store/, pages/, components/)
- Create Zustand auth store (login, token storage, refresh)
- Create API client with interceptors
- Build Login page + ProtectedRoute
- Test app bootstrap (restore tokens, validate on load)

**Deliverable:** React app can login and call `/api/auth/me/` successfully

---

## Phase 3: Backend Service Layer ⏱️ BLOCKED

**Timeline:** Weeks 3-4 | **Start Date:** April 30, 2026

- Extract StudentService from views_student.py
- Extract TeacherService from views_teacher.py
- Create comprehensive api_serializers.py
- Add unit tests for services
- Verify signals still fire correctly

**Deliverable:** Reusable service layer; both templates and API use same business logic

---

## Phase 4: Student Portal Migration ⏱️ BLOCKED

**Timeline:** Weeks 4-6 | **Start Date:** May 14, 2026

- Build critical read-only endpoints (dashboard, grades, profile)
- Build React pages with API integration
- Verify feature parity with old template UI
- Keep old `/portal/` routes live during transition

**Deliverable:** Student portal reaches feature parity in React

---

## Phase 5: Teacher Portal Migration ⏱️ BLOCKED

**Timeline:** Weeks 6-10 | **Start Date:** May 28, 2026

**Weeks 6-8:** Read-only workflows
- Dashboard, class list, student roster

**Weeks 8-10:** Write workflows (high risk)
- Grade entry, attendance, remarks
- Audit logging, date/term locking
- Signal-driven grade creation

**Deliverable:** Teacher portal fully functional in React

---

## Phase 6: Admin Portal (Optional) ⏱️ BLOCKED

**Timeline:** TBD | **Recommendation:** Keep Django admin for now

- Low user volume
- Complex custom admin interface
- Migrate only if necessary

---

## Critical Risk Mitigations

| Risk | Status | Mitigation |
|------|--------|-----------|
| Token blacklist incomplete | 🔴 Phase 1 | Add to INSTALLED_APPS, run migrations |
| Signal-driven grade creation | ⚠️ Phase 3 | Extract to GradeService used by both views + API |
| One-way switch to React | ✅ Planned | Keep /portal/ live; parallel run Django + Vite |
| React build sandbox issues | ⚠️ TODO | Test `npm run build` locally on Windows |

---

## Success Criteria by Phase

### Phase 1 ✅
- [x] .gitignore created
- [ ] API_SPEC.md documented and approved
- [ ] Token blacklist working (logout revokes tokens)
- [ ] Django manage.py check passes
- [ ] Git branch clean and ready for feature work

### Phase 2 ✅
- [ ] React can login and store tokens
- [ ] Token refresh interceptor works
- [ ] /api/auth/me/ returns user profile
- [ ] ProtectedRoute guards pages
- [ ] Frontend dev server runs (localhost:5173)

### Phase 4 ✅
- [ ] Student dashboard API + React page
- [ ] Grades API + React page
- [ ] Profile API + React page
- [ ] Report card API + React page
- [ ] Parity verified vs old template
- [ ] Old /portal/dashboard still works

### Phase 5 ✅
- [ ] Teacher dashboard API + React page
- [ ] Classes API + React page
- [ ] Marks entry API + React form
- [ ] Attendance API + React form
- [ ] Audit logs recorded
- [ ] Parity verified vs old template

---

## Commands Reference

### Phase 1 Execution
```bash
# Backend: Fix token blacklist
cd Website_Portal
python manage.py migrate

# Django health check
python manage.py check

# Frontend: Prepare for Phase 2
cd ../PortalFrontEnd
npm install
```

### Running Dev Servers (Phase 2 onwards)
```bash
# Terminal 1: Backend
cd Website_Portal
python manage.py runserver 0.0.0.0:8000

# Terminal 2: Frontend
cd PortalFrontEnd
npm run dev
```

Backend: http://127.0.0.1:8000  
Frontend: http://localhost:5173

---

## Phase Completion Checklist

- [ ] **Phase 1:** Foundation stable (git, API spec, settings fixed)
- [ ] **Phase 2:** Frontend shell ready (login works, can call API)
- [ ] **Phase 3:** Service layer extracted (tests pass, signals verified)
- [ ] **Phase 4:** Student portal migrated (feature parity, old routes kept)
- [ ] **Phase 5:** Teacher portal migrated (read + write complete)
- [ ] **Phase 6:** Admin (optional) migrated or kept in Django

---

**Last Updated:** April 15, 2026  
**Next Review:** April 22, 2026 (after Phase 1)
