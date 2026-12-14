# Genesis OS — Learner Coach & Lessons Documentation Index

**Last Updated:** December 14, 2024  
**Status:** Consolidated & Verified

---

## 🎯 Quick Navigation

### **I'm a Teacher**
→ Read: [**How to Use the Lesson Planner**](#teacher-quick-start) *(practical guide)*

### **I'm a Developer**
→ Read: [**API Reference & Backend Architecture**](#developer-quick-start) *(technical reference)*

### **I'm a Product Manager / Coordinator**
→ Read: [**System Overview & Capabilities**](#product-overview) *(high-level vision)*

### **I'm Quality Assuring or Reviewing Code**
→ Read: [**Known Constraints & Edge Cases**](#quality-assurance) *(gotchas & limitations)*

---

## 📚 Official Documentation Files

This folder (`Website_Portal/lessons/`) contains the **official Learner Coach documentation**. All files are **canonical** and kept in sync with running code.

| File | Purpose | Audience | Status |
|---|---|---|---|
| **DOCUMENTATION.md** | Complete lessons app specification: models, API endpoints, frontend architecture, generation pipeline, honesty guards | Backend developers, architects | ✅ Current (consolidated Dec 14, 2024) |
| **PROMPTS.md** | AI service prompts for lesson plan and learner notes generation | AI engineers, prompt maintainers | ✅ Current |
| **This file (INDEX.md)** | Navigation guide and quick-start pointers | All audiences | ✅ New (Dec 14, 2024) |

### **Archived Files** (Consolidated into DOCUMENTATION.md)

- ✅ **LEARNER_PLAN_AUDIT.md** — Content merged into DOCUMENTATION.md § 9.1; original file still exists as reference

---

## ⚡ Quick Start Guides

### **Teacher Quick Start**

**Goal:** Generate your first lesson plan in 5 minutes

**Steps:**
1. Open **Staff > Lesson Planner**
2. Select **Subject** (e.g., Mathematics)
3. Select **Level** (e.g., Basic 5)
4. Select **Strand** (e.g., "Number") and **Sub-Strand** (e.g., "Number Operations")
5. Review auto-selected indicators (you can deselect if needed; max 8)
6. Keep **Document Type** as "Weekly Lesson Plan" (default)
7. Set **Duration** (e.g., 40 minutes per lesson) and **Week Number**
8. Click **"Generate Weekly Lesson Plan"**
9. Wait for outline + 1–5 lessons to generate (resumable if page refresh)
10. Click **"Download as Word"** or **"Print"**

**For Learner Notes Instead:**
- After Step 5, switch **Document Type** to "Learner Notes"
- System restricts to 1 selected indicator
- Click **"Generate Learner Notes"**
- Share with students or print for revision

**Tips:**
- *First time?* Try Mathematics Basic 5 — it has the most complete curriculum data
- *Stuck on generation?* The UI will show you which lesson phase failed and offer retry
- *Want to edit?* Click into any section of the generated plan to reword AI content

---

### **Developer Quick Start**

**Goal:** Understand the architecture and start working on a feature

**Read in this order:**

1. **[DOCUMENTATION.md § 1–2](./DOCUMENTATION.md#1-overview)** (5 min)
   - What the Lesson Planner does
   - High-level architecture diagram

2. **[DOCUMENTATION.md § 3.1](./DOCUMENTATION.md#31-data-models)** (10 min)
   - Data models: CurriculumIndicator, GeneratedLessonPlan, PublicPlanGeneration
   - Key fields and relationships

3. **[DOCUMENTATION.md § 3.5](./DOCUMENTATION.md#35-api-endpoints)** (5 min)
   - REST API routes you'll interact with
   - Example request/response bodies

4. **[DOCUMENTATION.md § 3.6](./DOCUMENTATION.md#36-ai-generation-pipeline)** (10 min)
   - How lesson plans are generated
   - AI service integration and fallback

5. **[DOCUMENTATION.md § 4](./DOCUMENTATION.md#4-frontend--react-components)** (10 min)
   - React component hierarchy
   - LessonPlanner shell, CurriculumSelector, LessonPlanView

6. **[Actual Code](../lessons/)** (30+ min)
   - `models.py` — data schema
   - `views.py` — API views
   - `ai_plan.py` — generation logic
   - `PortalFrontEnd/src/pages/Staff/LessonPlanner/` — React components

**Key Files:**
- Backend: `Website_Portal/lessons/models.py`, `views.py`, `ai_plan.py`
- Frontend: `PortalFrontEnd/src/pages/Staff/LessonPlanner/LessonPlanner.jsx`, `CurriculumSelector.jsx`, `LessonPlanView.jsx`
- Tests: `Website_Portal/lessons/tests.py`

---

### **Product Overview**

**What is the Learner Coach?**

The **Learner Coach** is an AI-powered system that generates two teaching artifacts for Ghanaian schools:

1. **GES 3-Phase Weekly Lesson Plans**
   - 1–5 complete lessons covering selected curriculum indicators
   - For teacher use in classroom preparation and presentation
   - Exportable as Word document or printable PDF
   - Can be used in full-screen "Smartboard Mode" for classroom display

2. **WAEC-Standard Assessment Questions**
   - Multiple choice, true/false, matching, fill-in-the-blank
   - Linked to curriculum indicators
   - Aligned with Bloom's taxonomy (Apply through Create)
   - Auto-scored for quality; teacher-approvable

**Who uses it?**
- **Teachers:** Plan lessons by selecting NaCCA curriculum indicators
- **Administrators:** View usage analytics and approve questions
- **Students (optional):** Generate learner notes for revision
- **Public visitors:** Generate without login (rate-limited)

**How is it deployed?**
- **Subdomain:** `learn.genesisengine.org`
- **Backend API:** `api.genesisengine.org/api/lessons/` and `/api/ai_coach_questions/`
- **Frontend:** React SPA hosted at `learn.genesisengine.org`

**Current Status (December 14, 2024):**
- **Lessons Generator:** 80% complete (core features working, polish needed)
- **Questions Generator:** 60% complete (backend working, frontend UI pending)
- **Phase 1 Timeline:** 4 weeks (stabilization & integration)

---

## 📖 Reference Documentation

### **Models & Database Schema**

| Model | Purpose | Location | Docs |
|---|---|---|---|
| `CurriculumSubject` | National subject | `lessons/models.py` | [§ 3.1](./DOCUMENTATION.md#31-data-models) |
| `CurriculumLevel` | Grade level (Basic 5, JHS 2, etc.) | `lessons/models.py` | [§ 3.1](./DOCUMENTATION.md#31-data-models) |
| `CurriculumStrand` | High-level topic area | `lessons/models.py` | [§ 3.1](./DOCUMENTATION.md#31-data-models) |
| `CurriculumSubStrand` | Sub-theme within strand | `lessons/models.py` | [§ 3.1](./DOCUMENTATION.md#31-data-models) |
| `CurriculumContentStandard` | Learning target | `lessons/models.py` | [§ 3.1](./DOCUMENTATION.md#31-data-models) |
| `CurriculumIndicator` | Granular NaCCA indicator (e.g., B5.1.1.1.1) | `lessons/models.py` | [§ 3.1](./DOCUMENTATION.md#31-data-models) |
| `GeneratedLessonPlan` | AI-generated lesson plan or learner notes | `lessons/models.py` | [§ 3.1](./DOCUMENTATION.md#31-data-models) |
| `PublicPlanGeneration` | Metadata for public generation requests | `lessons/models.py` | [§ 3.1](./DOCUMENTATION.md#31-data-models) |
| `PublicPlanFeedback` | Anonymous feedback on public plans | `lessons/models.py` | [§ 3.1](./DOCUMENTATION.md#31-data-models) |

### **API Endpoints**

**Public (Unauthenticated):**
- `GET /api/lessons/catalog/` — Curriculum hierarchy
- `GET /api/lessons/tree/?subject=&level=` — Full curriculum tree
- `POST /api/lessons/public/generate-plan/` — Generate without login
- `POST /api/lessons/public/feedback/` — Submit feedback

**Authenticated (Teachers):**
- `POST /api/lessons/generate-plan/` — Generate & save lesson plan
- `GET /api/lessons/plans/` — List your saved plans
- `PATCH /api/lessons/plans/<id>/` — Edit saved plan
- `POST /api/lessons/copilot/` — Run pedagogical AI assistant

Full table: [DOCUMENTATION.md § 3.5](./DOCUMENTATION.md#35-api-endpoints)

### **Frontend Components**

| Component | Purpose | File | Props | Status |
|---|---|---|---|---|
| `LessonPlanner.jsx` | Shell orchestrator | `PortalFrontEnd/src/pages/Staff/LessonPlanner/LessonPlanner.jsx` | `mode`, `planId` | ✅ Working |
| `CurriculumSelector.jsx` | Teacher-first drill-down (Subject → Level → Strand → Indicators) | `PortalFrontEnd/src/pages/Staff/LessonPlanner/CurriculumSelector.jsx` | `onSelectIndicators`, `mode` | ✅ Working |
| `LessonPlanView.jsx` | Document canvas with inline editing | `PortalFrontEnd/src/pages/Staff/LessonPlanner/LessonPlanView.jsx` | `plan`, `onSave` | ✅ Working |
| `SmartboardPresenter.jsx` | Full-screen classroom presentation mode | `PortalFrontEnd/src/pages/Staff/LessonPlanner/SmartboardPresenter.jsx` | `plan` | ✅ Working |

Full documentation: [DOCUMENTATION.md § 4](./DOCUMENTATION.md#4-frontend--react-components)

---

## 🔧 Configuration & Deployment

**Environment Variables:**
```bash
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4-turbo-preview
AI_REQUEST_TIMEOUT_SEC=50
LESSON_PLAN_PUBLIC_RATE_LIMIT=5/hour  # Per IP
LESSON_PLAN_AUTH_RATE_LIMIT=100/hour  # Per teacher
```

**Django Settings:**
```python
INSTALLED_APPS = ['lessons', 'ai_coach_questions']
REST_FRAMEWORK = {
    'DEFAULT_THROTTLE_CLASSES': ['lessons.throttles.*']
}
```

**Curriculum Seeding:**
```bash
python manage.py seed_curriculum --auto
```

Full configuration: [DOCUMENTATION.md § 6](./DOCUMENTATION.md#6-configuration-guide)

---

## ⚠️ Quality Assurance

### **Known Constraints & Edge Cases**

| Issue | Impact | Workaround |
|---|---|---|
| **Ambiguous indicator codes** | Same code can exist in multiple subjects (e.g., B5.1.1.1.1 in Math AND Science) | Always send `subject` + `level` to disambiguate |
| **Weekly plan max 8 indicators** | Teachers cannot select > 8 from one sub-strand | Select most critical indicators; can generate multiple weekly plans for variety |
| **Learner notes are single-indicator** | No "weekly learner notes" mode yet | Generate notes per indicator; compile manually or wait for Phase 2 |
| **Coverage mode timeout (90 sec)** | Indicators with many exemplars may leave some pending | Use "Regenerate" buttons for failed days |
| **Public rate limit** | 5 generations/hour per IP address | Increase session duration; encourage login for more capacity |
| **AI quality variance** | Generated questions sometimes score < 70 (needs refinement) | Use different Bloom level or question type; approve-with-warnings if content is acceptable |
| **Edit immutability** | Only original author can edit generated plans | Head teachers should be added to `_may_edit` check per school policy |

**Full list:** [DOCUMENTATION.md § 9](./DOCUMENTATION.md#9-known-constraints--edge-cases)

---

## 🤔 FAQs

**Q: Can I export a lesson plan as PDF?**  
A: Yes. Click the **"Print/PDF"** button in the viewer, or use your browser's native print-to-PDF.

**Q: How do I support a different language (Twi, Ga, etc.)?**  
A: Currently English only. Language support (Phase 2) requires updates to:
- `lessons/prompts.md` (add language-specific prompts)
- Frontend i18n setup
- Curriculum JSON files (optional localized exemplars)

**Q: Can I use the same question pool for multiple classes?**  
A: Yes! Generated questions are system-wide. Any teacher can search and reuse previously generated questions.

**Q: What happens if AI generation fails?**  
A: System falls back to deterministic templates with a visual warning. Click "Regenerate" to retry.

**Q: How is teacher privacy handled in public mode?**  
A: Anonymous visitors have no user account. Only anonymized metadata (IP hash, timing, feedback) is stored. The actual plan content stays in browser `localStorage`.

---

## 🔗 Related Systems

### **Genesis OS AI Coach Framework** (Broader Context)
- **Lessons Generator:** You are here ← (Course material generation)
- **Question Generator:** `Website_Portal/ai_coach_questions/` (Assessment generation)
- **Tutoring Engine:** Future phase (Interactive student tutoring)

**See:** `Website_Portal/ai_coach_questions/DOCUMENTATION.md` for Questions Generator spec

### **Portal Admin System** (Different App)
- Manages users, schools, academic years, grades
- Not documented here; see `management/docs/architecture/ARCHITECTURE_GUIDE.md`

---

## 🛠️ Maintenance & Updates

**Documentation Governance:**
- **Single source of truth:** `Website_Portal/lessons/DOCUMENTATION.md`
- **Supplementary:** `PROMPTS.md` (AI prompts), `LEARNER_PLAN_AUDIT.md` (archived UX findings)
- **Consolidated:** Index, quick-start guides, checklists (this file)

**When to Update:**
- ✅ **After adding a model field:** Update § 3.1 (Data Models)
- ✅ **After adding an API endpoint:** Update § 3.5 (API Endpoints)
- ✅ **After changing AI prompt:** Update `PROMPTS.md`
- ✅ **After discovering an edge case:** Update § 9 (Known Constraints)
- ⚠️ **Never:** Delete old documentation without migrating content

**Review Cycle:**
- Reviewed quarterly (every 12 weeks) for consistency with running code
- Last verified: December 14, 2024

---

## 📞 Support & Questions

**For Implementation Questions:**
- Refer to [DOCUMENTATION.md](./DOCUMENTATION.md)
- Check actual code in `lessons/` folder
- Ask in developer Slack channel

**For Teacher/User Questions:**
- Refer to this INDEX and **Teacher Quick Start** section
- Share link: `learn.genesisengine.org/help` (future)

**For Product/Strategy Questions:**
- Refer to [Executive Summary](./../../management/docs/EXECUTIVE_SUMMARY.md)
- Reference [Implementation Plan](./../../management/docs/IMPLEMENTATION_PLAN_PHASES.md)

---

**Last Updated:** December 14, 2024  
**Version:** 1.0  
**Status:** Ready for Production (Phase 1)
