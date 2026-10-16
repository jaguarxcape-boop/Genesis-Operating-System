# GenesisOS vs YourSchoolAid (YSA) — Competitive Comparison

*YSA data captured 2026‑09‑19 from yourschoolaid.com. GenesisOS data drawn from this repo (`docs/roadmap/pptx_text.txt`, `docs/subscription/subscription_details.json`, `PortalFrontEnd/src/pages/Marketing/**`, `Website_Portal/**`).*

---

## 1. Snapshot

| | **GenesisOS** | **YourSchoolAid (YSA)** |
|---|---|---|
| Positioning | "Agentic AI system" / multi‑tenant school management for Ghanaian basic, JHS & SHS schools, GES/NaCCA‑aligned | "More than just a school management system. School **Operating system**" — AI‑powered school management for Ghana/West Africa |
| Company | GenesisOs, a subsidiary of Red Orbit Solutions Ltd (registration ~Aug 2026) | YourSchoolAid (Ghana, Konongo‑area partner schools; TerraPlus Ghana partnership) |
| Traction | ~10 schools contacted, **0 paying, GH₵0 revenue** (per own Aug 2026 roadmap) | **40+ partner schools, 4,771 students, 264 staff, 21,546 report cards, 3,312 assessments** (self‑reported) |
| Funnel | Demo‑gated — "Book a Demo" / "Get Free Setup" (`MarketingNav.jsx`) | **Self‑serve** — "Get Started", Register Your Account, Teacher Login, Student Login |
| Public pricing | Pricing section on landing page, driven by the same catalog that seeds the DB (`subscriptionCatalog.js`) | Public package comparison + per‑student cost calculator |
| Tech (verifiable) | Django 6 + DRF + SimpleJWT; React 18/Vite/Zustand; PostgreSQL shared‑schema multi‑tenant; subdomain tenancy; Paystack, Brevo/anymail, Cloudinary, Sentry, Gemini, Vynfy SMS, Render | Not verifiable externally; site behaves like SSR/Next‑style with blog + sitemap; Ghana‑specific rails (mobile money, bank transfer, card, Gmail email integration) |

---

## 2. Pricing — the single biggest divergence

| Tier | GenesisOS (per student / **term**) | YSA (per student / **term**) |
|---|---|---|
| Entry | **GH₵10** — Core | **GH₵1** — Starter |
| Mid | **GH₵15** — Convenience | **GH₵3** — Basic |
| High | **GH₵25** — Super Intelligence | **GH₵5** — Standard |
| Top | — | **GH₵10** — Premium (LMS, portals, quizzes) |

Three things fall out of this:

1. **GenesisOS's entry tier is priced at YSA's top tier.** A school comparing GH₵10 for Core against GH₵10 for YSA Premium (which includes LMS + parent portal + student portal) will not choose Core.
2. **Your own roadmap pricing hypothesis was GH₵3/student/term** — which is *exactly* YSA's Basic tier. The shipped catalog (10/15/25, `subscription_details.json`, synced 2026‑09‑12) is 3–8× the internal hypothesis and hasn't been reconciled. That's an unresolved founder decision sitting in production, not just a doc.
3. YSA gives away **"Unlimited Students / Unlimited Staff"** language and a calculator; GenesisOS's per‑student model is fine, but the tier ladder needs a cheap wedge.

---

## 3. Feature matrix

### Where GenesisOS is genuinely stronger

| Capability | GenesisOS evidence | YSA |
|---|---|---|
| Academic lifecycle rigor | Term seal with pre‑flight integrity checks (grades COMPLETE, remarks COMPLETE, attendance complete, promotions resolved), atomic year archival, promotion engine (`academics/lifecycle.py`) | "Student Promotion" listed; no evidence of integrity gating |
| Results governance | Results clearance + financial withholding threshold, dispute settlement, VP oversight dashboards, report card template gallery | Not mentioned |
| Auditability | `SecurityAuditLog`, `GradeAuditLog`, `AttendanceAuditLog`, `FinancialAuditLog`, `FinanceSecurityEvent`, archive access logs | Not claimed |
| Multi‑tenancy isolation | Fail‑closed `TenantAwareManager` + `TenantMiddleware` + `save()` context injection; school‑bound custom subdomain | "Secure digital ecosystem" (marketing only) |
| Enterprise accounting | `finance_enterprise`: GL, `JournalEntry`/`JournalLine`, `PostingRule`, budgets, procurement, assets, inventory, grants, AP, cost/campus | Claimed as ERP tier feature list; unverifiable depth |
| Subscription gating at API layer | `HasSubscriptionFeature` permission class, `SubscriptionMiddleware`, Paystack invoicing (`GEN-SUB-`), plan↔feature codes | Packages advertised; no public evidence of per‑feature entitlement gating |
| Go‑to‑market machinery | Sales CRM (`InstitutionalLead` state machine, funnel analytics, SMS campaigns), tenant provisioning (`GenesisSeedingService`), ambassador program + wallet | "Sales" nav only |
| Legal/compliance pack | ToS, Privacy, DPA, subprocessor register (incl. Gemini data‑governance asks), order form, school service agreement, privacy audit | Privacy Policy + ToS only |
| AI **safety** posture | JSON‑only responses, strict JSON extraction rule, whitelisted `contextType` (grades/remarks only), 5 MB/200‑row/500‑char caps, dedicated throttle, feature‑gated, graceful degradation, provider adapter w/ retry (`portal/services/ai_service.py`, `vision_views.py`) | 19 AI tools; no stated guardrails |

### Where YSA is clearly stronger

| Capability | YSA | GenesisOS |
|---|---|---|
| **Lesson planning / scheme of work** | Core hook: weekly lesson notes in GES format (*Week 10 / Strand / Sub‑strand / daily starter, main activities, assessment*, PDF export) + AI Lesson Plan Generator | **Absent** — repo‑wide search for `lesson plan` / `LessonPlan` / `scheme of work` returns **zero results** |
| Teacher productivity AI suite | ~19 tools: lesson planner, PPT generator, quiz generator, notes generator, translator, chat support, plagiarism checker, debate coach, summarizer, proof reader, story creator, letter writer | 5 AI capabilities: narrative remarks, class analytics, exam readiness coach, AI grade capture, mock‑exam AI capture |
| **Parent portal** | Dedicated parent portal: notifications hub, performance tracking, fee/arrears, exam & grade notifications, **pick‑up authorization with face verification** | `PARENT` role exists and APIs are guardian‑email scoped, but **`Dashboard.jsx` routes PARENT → `/student/dashboard`**; no parent portal UI or routes |
| Attendance capture modes | Manual, QR, Student ID, **facial recognition**, staff sign‑in/out, attendance analytics, parent absence notifications | Teacher class‑register + bulk entry + absence SMS/email alerts; no QR/ID/facial capture |
| Teaching & learning / LMS | Online quiz portal w/ auto‑marking, homework system, full LMS, PDF/PPT upload, scheduled online classes, 3D visual learning hub, Word of the Day, flashcards, games, gamified learning | None of these modules exist |
| Ancillary school ops | Canteen management, e‑voting (with ID + facial verification), forms/certificate designer, notice board, library resources | Not present |
| Teacher/student resource portals | Teaching resources library, student dashboard with timetable access, quiz/assessment tracking | Student portal is read‑only results/attendance/remarks/finance/report card — solid but narrower |
| Demonstrated adoption | 40+ named partner schools, public awards programme, blog/content engine | 0 paying schools; landing page has no case studies or school list |
| Public content + SEO | `/blog` with 8+ posts, sitemap, per‑segment landing pages (`/schools`, `/students`, `/parents`, `/teachers`, `/sales`, `/get-started`, `/flashcards`, `/fun-and-games`, `/word-of-the-day`) | Single landing page + Privacy Policy; no blog, no SEO surface, no public pricing route in nav |

### Roughly at parity

- Student administration, staff/roles, class/form management, academic calendar, school profile.
- Assessment → report cards → broadsheets → bulk printing; SMS report cards (YSA lists SMS report cards; GenesisOS supports SMS broadcast + report card PDF/print).
- Finance: fee structures, invoicing, arrears, receipts, MoMo/bank/card channels, payment alerts. GenesisOS adds a **cashier/till session model with variance control** and receipt hash+QR; YSA adds a **canteen fee** category and expense/income monitoring.
- ERP/payroll: both claim payroll w/ Ghana statutory (SSNIT, PAYE, Tier 2/3). Note the inconsistency below.
- Timetable: both have it. GenesisOS has `Period`/`Room`/`SubjectAllocation` models **but its conflict detection is dead code** (duplicate `clean()` at `academics/models.py:507,544`).
- Messaging: bulk SMS + email, automated absence/payment notifications — GenesisOS via `communications` + `marketing/campaign_engine.py`; YSA via SMS gateway + Gmail integration, plus a claimed two‑way parent‑teacher channel GenesisOS lacks.

---

## 4. Contradictions and risks found while comparing

These matter more than the feature list, because YSA's credibility advantage is *execution evidence*, and ours is *engineering depth*. If the marketing claims don't match the repo, we lose the one thing we can win on.

1. **Landing page claims vs own roadmap.** `StatsSection.jsx` advertises **"500,000+ Receipts Processed"** and **"100,000+ Report Cards Generated"**, while Aug 2026 roadmap states ~10 schools contacted, **0 paying schools**, GH₵0 revenue. YSA's equivalent numbers (21,546 report cards, 4,771 students) are an order of magnitude smaller and internally plausible. Verify or remove these before go‑live — unverifiable volume claims are a credibility and advertising‑standards exposure, and schools do ask.
2. **"Staff Payroll Management\* — coming soon"** on the landing page (`subscriptionCatalog.js:123`) while `finance/payroll_models.py` + `payroll_views.py` + `PayrollPeriod` exist and `HasPayrollPermission` exists but is **a dead check that returns `True` for any authenticated user** (`finance/payroll_views.py:8‑15`). Pick a truth.
3. **Pricing ladder mismatch** (§2) — roadmap ₵3 vs catalog 10/15/25.
4. **Gemini model string**: `DEFAULT_GEMINI_MODEL = 'gemini-3.7-flash'` in `ai_service.py` and `GEMINI_DEFAULT_MODEL = 'gemini-3.7-flash'` in `vision_views.py` — confirm that model ID resolves in production before it's a launch‑day 404 on the flagship AI feature.
5. **YSA's own homepage artifact**: a lesson‑note CMS block ("Week: 10 Computing 9/19/2026 / Strand / Sub‑strand") renders above the hero, and its counters show the "0 +" pre‑animation values. Minor blemishes that suggest an early‑stage team too — useful competitive context, but don't be complacent: their *product surface* is still far wider.

---

## 5. Strategic read

**They beat you on breadth and funnel. You beat them on depth and governance.**

- YSA's wedge is **teacher time** (lesson plans, quizzes, PPTs) and **parent engagement** (portal, pick‑up verification, absence alerts) at GH₵1–5. Those are the two things a Ghanaian head teacher feels immediately. GenesisOS's wedge is **term‑end integrity, audit trails, results clearance, and real accounting** — things felt by proprietors, accountants and proprietors' auditors, but *not* in a 20‑minute demo.
- Sell to the **accountant/proprietor**, not the teacher, and your price survives. Sell to the teacher and YSA's GH₵3 Basic wins on value.

---

## 6. Prioritised parity/attack plan

| # | Action | Why | Effort signal |
|---|---|---|---|
| 1 | **Resolve the pricing ladder** — add a Starter floor near GH₵3–4 (limit: students capped, no AI, no online payments) so YSA's Basic isn't free‑advantaged | §2 — this is a commercial decision, not code | Catalog file + one plan row |
| 2 | **Ship Lesson Planner / Weekly Scheme of Work** (GES Strand/Sub‑strand, editable, PDF export), generated by the existing `AIService` | Closes the #1 visible gap; zero new AI infrastructure needed; feeds the existing term/class/subject graph already in `academics` | Medium — new app/model + one AI view |
| 3 | **Ship a Parent Portal** — reuse `PARENT` role, guardian‑email scoping (`students/api/guardian_verification_views.py`), `get_student_clearance()`, attendance + fees + receipts + report card | Role and API scoping already exist; only UI + a `Dashboard.jsx` dispatch branch is missing. Highest ROI on the board | Medium — frontend‑led |
| 4 | **Reconcile marketing numbers and feature truth** with the roadmap (StatsSection, payroll "coming soon") | Differentiator is credibility; YSA leads on evidence | Small |
| 5 | **Fix the blockers the own audit already logged** before scaling: academic‑year auto‑creation date overlap (`lifecycle_endpoints.py:84` — blocks end‑cycle), `Timetable` conflict detection, `AcademicTerm` closure check, `HasPayrollPermission`, split the 4099‑line `api_views.py`, add background jobs for billing (`BillingOperation` is inline; `docs/genesis-os-system-index.md` flags it as the first thing to break at scale) | YSA is already at 40+ schools; these are exactly the bugs that surface at that size | Large — phased |
| 6 | **Open a self‑serve trial** using the existing idempotent `GenesisSeedingService.provision_new_tenant()` + a public `/pricing` route | YSA converts without a human; currently require a demo | Medium |
| 7 | **Consider attendance capture modes** (QR / student ID) and parent absence notifications | "Parent Absence Notifications" is a listed YSA hook and the feature code `attendance_notification_sms` already exists in the catalog | Medium |
| 8 | Lower priority: online quiz/homework, e‑voting, canteen, library | Bundled by YSA, but they don't move a proprietor's buying decision the way 1–4 do | Defer |

---

**Caveats:** All YSA figures, module names and prices are their own published marketing and could not be independently verified. On the GenesisOS side the code and internal docs were read directly; where the repo and the marketing site disagree, both are flagged rather than picking one.
