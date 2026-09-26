
# Genesis OS

## Proposal for [SCHOOL NAME]

**Prepared for:** [SCHOOL NAME] — [Headmaster / Proprietor name, title]
**Prepared by:** GenesisOs, a subsidiary of Red Orbit Solutions Limited
**Date:** [DATE] · **Validity:** 30 days from the date above
**Your platform address:** `[subdomain].genesisengine.org`

---

## 1. Executive summary

[Headmaster / Proprietor name], thank you for the time you gave us. This document sets out what we propose
to run for [SCHOOL NAME], what it costs, and exactly what your GH₵15 per student per term buys you.

Three points, up front:

1. **Your first term is free.** We are proposing a free launch for [SCHOOL NAME] covering
   [FIRST TERM, e.g. Term 1 of 2026/2027]. You pay nothing until [FIRST BILLABLE TERM]. We would rather
   earn your second term than sell you your first.
2. **You are not buying software. You are buying the work we do so that you never have to.** The
   subscription covers the security of your student and finance records, access to the platform from any
   phone or laptop with or without a server on your compound, training for your staff, and the entire
   technical estate — hosting, databases, backups, updates, monitoring, support — that a school would
   otherwise have to buy, power and employ someone to run.
3. **No server. No constant electricity. No IT officer.** Genesis OS runs in the cloud. Your school needs
   nothing but a phone, a laptop and internet. If your power goes off, your records do not go off with it.

---

## 2. Your school, as we understand it

| | |
|---|---|
| **School** | [SCHOOL NAME] |
| **Level** | [JHS / SHS / Basic composite / etc.] |
| **Location** | [LOCATION] |
| **Approximate enrolment** | [NUMBER] students |
| **Current system** | [CURRENT SYSTEM — e.g. paper registers / Excel / another platform / none] |
| **What you told us hurts most** | [PAIN POINTS from discovery — verbatim where possible] |
| **Modules you asked about** | [MODULES INTERESTED] |

Please correct anything we have wrong before you read further — the proposal is built on this section, and
we would rather be corrected now than after go-live.

---

## 3. What Genesis OS is

Genesis OS is a multi-tenant, cloud-based school management platform built specifically for Ghanaian basic,
JHS and SHS institutions, designed around the GES/NaCCA academic calendar and reporting expectations.

It is not a collection of spreadsheets placed online. It is one connected system in which the academic
calendar, student records, staff records, grading, attendance, fees and reporting all reference the same
data — so a mark entered by a teacher appears on the report card, the broadsheet, the ranking and the
student portal without anyone re-typing it.

**One school, one walled-off space.** Every school on Genesis OS has its own isolated records. The
isolation is enforced *fail-closed* — if the platform cannot positively identify which school a request
belongs to, it returns no data at all rather than the wrong school's data. Your records are never stored
in a shared pool that another school can reach.

---

## 4. Included in every Genesis OS plan

These are not upgrades. They are the system itself, and [SCHOOL NAME] gets all of them:

- **Student Information System** — enrolment, admission numbers, class/form placement, guardians, records
- **Staff Management** — staff records, teacher profiles, subject and form-teacher assignments, roles
- **Grades & Report Cards** — mark entry, continuous assessment, grading criteria, automatic totals, grade
  letters, remarks, report cards, broadsheets and rankings
- **Digital Attendance** — class registers, bulk attendance entry, daily and termly attendance records
- **Basic Fee Management** — fee categories and structures per form, automatic student ledgers, receipts,
  arrears tracking and outstanding-balance reporting
- **Academic calendar** — academic years, terms, departments, forms, subjects and timetable periods
- **Portals** — administrative dashboard, teacher workspace, and student access to results and attendance
- **Roles & permissions** — an administrator, a teacher and an accountant each see only what their role
  permits. A teacher cannot open the finance ledger.
- **Audit trails** — who changed what, and when, across security, grades, attendance and financial records

---

## 5. What your GH₵15 per student per term actually pays for

Most software proposals sell features. We would rather be precise about what you are buying, because four
of the five things below are **work we do and costs we carry on your behalf** — not buttons on a screen.

### 5.1 Security and data protection — you are paying for your records to be safe

Your school holds children's names, ages, guardians, health notes, marks and money. That is exactly the
kind of data that must never leak, and securing it properly is not something a school can do with a
padlocked cupboard.

What the subscription covers:

- **Tenant isolation, enforced fail-closed.** Every record belongs to exactly one school and is filtered by
  school context on every single request. If the platform cannot identify the school, it returns nothing.
  Cross-school access requires defeating the platform, not merely mistyping a URL.
- **Role-based access control.** Permissions are checked on the server, not just hidden in the interface.
  Hiding a button is not security; refusing the request is.
- **Complete audit trails.** Security events, grade changes, attendance edits, financial actions and archive
  access are logged, so a disputed mark or a missing payment can be traced to a person and a timestamp
  rather than argued about.
- **Hardened authentication.** Individual accounts, token-based sessions, password controls for staff and
  students — no shared "admin" login circulating on a staff-room noticeboard.
- **Isolated, append-only audit storage.** Security logs are held separately from your operational database
  on independent infrastructure, so a problem in your live records cannot erase the evidence of how it
  happened.
- **A contractual data-protection framework.** You receive a Data Processing Agreement, a written privacy
  policy, a published subprocessor register (Paystack, Cloudinary, Sentry, Render, Neon, Brevo) and a named
  privacy and security-incident contact. The school owns its data; GenesisOs processes it only to run the
  service.
- **Breach notification commitments.** If a confirmed or reasonably suspected personal-data incident
  affects your data, we notify you without undue delay with the facts, the data categories, likely
  consequences and mitigation steps.

### 5.2 Accessibility — reachable from anywhere, with no server and no constant power of your own

This is the pillar that saves Ghanaian schools the most money, and the one most often overlooked when
comparing prices.

- **Nothing to install.** No software to buy, no per-computer licensing, no technician visit to set it up.
  Genesis OS runs in a browser your staff already have.
- **No server on your compound.** We do not ship you a machine. You do not need a server room, a locked
  office, an air-conditioned cabinet or a dedicated desk to keep it running. There is no hardware for a
  power surge, a dusty room, a thunderstorm or an accidental knock to destroy.
- **No constant electricity required — for you.** This is the honest, central point. Genesis OS is hosted in
  professional data centres with their own power, cooling, generators and redundancy. **When the light goes
  off at [SCHOOL NAME], your records do not go off with it.** Your staff can keep working from a phone on
  mobile data, and your guardians can still be reached, because the machine serving your school is not in
  your compound and is not running on your prepaid meter. You do not buy diesel, you do not service a
  generator and you do not replace a UPS battery in order to keep your school management system alive.
- **No IT officer on your payroll.** Running a school server is a real job — patching, backing up,
  restoring, antivirus, upgrades, disk space, "the system is slow today". The subscription takes that job
  off your staff list entirely.
- **Wherever the work actually happens.** A headmaster can review term results from home. A teacher can
  enter marks from a phone. An accountant can check arrears from a laptop on mobile data. Everyone sees the
  same live records, not last week's export emailed around.
- **Works on the devices your people already own.** The portal is responsive across phones, tablets and
  laptops, with light and dark themes, and with keyboard- and screen-reader-accessible controls rather than
  drag-only interactions.
- **Multiple portals, one source of truth.** Administrators, teachers and students each get a view
  appropriate to their role over the same underlying records — no parallel copies to reconcile.
- **Reaching families through channels they already have.** Attendance alerts and announcements can go out
  by **SMS to a guardian's phone** and by email, so parents do not need to install an app or own a
  smartphone to stay informed.
- **Local payment rails.** School fees can be paid online through Paystack-supported channels — mobile money,
  card and bank — with automatic receipting, instead of cash crossing a desk unrecorded.

### 5.3 Training and hand-holding — you are paying for your staff to actually use it

Software that staff abandon after three weeks is money thrown away. We treat adoption as part of what you
bought, not as an afterthought.

- **Structured setup *with* you, not *to* you.** We walk your administrator through the Genesis Sequence in
  §9 phase by phase, in the order the system requires, so nothing has to be undone later.
- **Your school's own identity, configured.** Motto, mission, logo and colours are set up so your reports
  and portals look like [SCHOOL NAME], not like a generic vendor product.
- **Role-by-role training.** Administrators, teachers and accounts staff are each shown their own screens
  and their own responsibilities — teachers learn mark entry and attendance registers, administrators learn
  promotion and term closure, accounts staff learn fee structures and student ledgers.
- **Bulk data migration, done with you.** Your existing student and staff lists do not need to be retyped
  record by record — enrolment and grade data can be imported from a prepared Excel/CSV template, and we
  help you get that template right the first time.
- **Support for the duration.** A named support contact and a published support address for questions,
  faults and training follow-ups — not a feedback form into a void.
- **Continuity when staff change.** Staff leave, and knowledge leaves with them. Because the platform
  enforces the process instead of depending on one person's habits, a new teacher becomes productive in
  days rather than weeks.
- **Plain-English documentation.** Appendix B translates every technical term used in this proposal. You
  should never have to sign something you cannot read.

### 5.4 The technology you will never have to own — we carry it

This is the balance of the subscription, and the part schools most often underestimate. Everything in the
table below is engineered, paid for, monitored and maintained by us on your behalf.

| What a school would otherwise have to arrange | What Genesis OS does instead |
|---|---|
| A server and a server room | Hosted infrastructure (Render) — nothing on your site |
| Uninterruptible power, a generator, diesel, servicing | Data-centre-grade power with redundancy at the host |
| A UPS and its battery replacements | Not your equipment, not your problem |
| A dedicated internet line for the server | Any internet connection your staff already have |
| Database administration and tuning | Managed PostgreSQL, maintained for you |
| Daily backups, and someone to verify them | Automated daily backups of the operational **and** audit databases |
| Point-in-time recovery after a disaster | Up to 7 days of recovery to a specific minute for catastrophic incidents |
| Off-site copies of your data | A nightly encrypted dump to independent off-site storage, so we are not hostage to a single provider |
| Recovery after one school's accident | School-scoped daily data extraction, restorable for your school alone — fixing a mistake at [SCHOOL NAME] must never require rolling back another school's live records |
| Fault detection | Application error tracking and alerting (Sentry), so faults are found before you report them |
| File, photo and document storage | Managed media storage and delivery (Cloudinary) |
| Email delivery to guardians | Transactional email infrastructure (Brevo) |
| SMS delivery to guardians | Ghanaian SMS gateway integration, with sender-ID registration handled through the platform |
| SSL certificates, domains, DNS | Provisioned and renewed for you on your school subdomain |
| Software updates, security patches, new features | Deployed centrally — you are always on the current version |
| Capacity planning as enrolment grows | We scale the infrastructure as your numbers grow |
| A technical person on your payroll | Not required |

**Put plainly:** the fee is not only for the software your staff log into. It is for us to host, secure,
patch, back up, monitor, support and improve the entire platform on your behalf — and to keep it reachable
when your power and your internet are not.

---

## 6. Recommended package for [SCHOOL NAME]: Convenience

We recommend the **Convenience** tier. It is the middle tier, and for a school moving off paper or
spreadsheets it is the point at which the system stops being a records store and starts **doing
administrative work for you**.

**Convenience includes everything in §4, plus:**

| Included capability | What it does for [SCHOOL NAME] |
|---|---|
| **Enrollment – Excel import** | Load your existing student list in bulk from an Excel/CSV file instead of typing it in one child at a time |
| **Grade entry – Excel import** | Import marks from a prepared Excel template per class and subject |
| **Attendance SMS alerts** | Automatically SMS a guardian when an attendance event is recorded — the absence conversation happens the same day, not at end of term |
| **Attendance email alerts** | The same alerts by email for guardians who prefer it |
| **SMS broadcasts** | Send announcements to selected guardians or groups |
| **Email broadcasts** | Send written announcements and notices to guardians and staff |
| **Online fee payments** | Create Paystack payment links so parents pay by mobile money, card or bank and are automatically receipted |

**Why this tier rather than Core:** Core digitises your records, but your office staff still do the
importing, the alerting and the chasing by hand. Convenience is where the platform begins handling those
tasks itself — attendance alerts go out automatically, bulk data arrives by import instead of by hand, and
fee payments come in with receipts attached instead of cash on a desk.

**Why not Super Intelligence:** that tier adds AI-assisted grade capture, AI narrative remarks, AI class
analytics, AI exam-readiness coaching and AI mock-exam digitisation at GH₵25 per student per term. Those are
genuinely useful, but they are a second-phase decision — they change how your teachers write, not whether
your school's records are secure, accurate and reachable. Start on Convenience, prove the value, and
upgrade in a later term if the AI features earn it.

---

## 7. The free launch

We are proposing a **free launch** for [SCHOOL NAME], not a trial with a countdown and a credit card.

| | |
|---|---|
| **Free launch period** | [FREE LAUNCH START] to [FREE LAUNCH END] |
| **Covered term(s)** | [e.g. Term 1 of the 2026/2027 academic year] |
| **What you pay during the free launch** | **GH₵0 in subscription fees** |
| **Billing begins** | [FIRST BILLABLE TERM] |
| **Commitment required from you** | None. You may walk away at the end of the free launch without penalty. |
| **What we ask in return** | Honest feedback, and permission to use [SCHOOL NAME] as a reference if we have earned it. |

The free launch is a real, modelled state in our billing system, not a marketing gesture — your school is
set up and used at no charge, and the subscription is switched on when the paid term begins.

**Why we do this.** You are being asked to move your school's academic and financial records onto a system
built by a company you have not worked with before. The reasonable response to that is scepticism. The
free launch is how we remove the risk from your side of the table: use it through a full term cycle, at a
live term's workload, before you pay anything.

---

## 8. Investment summary

| | |
|---|---|
| **Plan** | Convenience |
| **Price** | **GH₵15.00 per active student per term** |
| **Billing cycle** | Per term |
| **Billing formula** | active student count × GH₵15.00 |
| **Free launch** | [FIRST TERM] — GH₵0 |
| **Implementation / setup fee** | None |
| **Payment method** | Online via Paystack (mobile money, card, bank) against a Genesis OS subscription invoice |
| **Invoice reference format** | `GEN-SUB-…` |

### Worked examples

| Active students | Per term (GH₵15/student) | Per academic year (3 terms) |
|---|---|---|
| 200 | GH₵3,000 | GH₵9,000 |
| 300 | GH₵4,500 | GH₵13,500 |
| 400 | GH₵6,000 | GH₵18,000 |
| 600 | GH₵9,000 | GH₵27,000 |
| 800 | GH₵12,000 | GH₵36,000 |

**Put differently:** the Convenience tier costs **GH₵45 per student per academic year** — under GH₵4 per
student per month — and in exchange no member of your staff spends a day on report-card arithmetic, no
register is lost to a rainstorm, no parent claims they were never told their child was absent, and no one at
[SCHOOL NAME] has to keep a server alive through a power cut.

### What is not included

We would rather list exclusions than have them discovered later:

1. **SMS message credit.** The *capability* to send attendance alerts and broadcasts is enabled on this
   plan. The messages themselves are sent through a Ghanaian gateway that charges per message, so credit is
   **topped up by the school** from your portal — which also means you control and can cap that spend
   instead of us bundling an invisible margin into it. Note also that a school sender ID must be registered
   with the gateway before messages can go out under your school's name; the platform manages that
   application process with you.
2. **Internet and data.** Your staff need a connection (fixed or mobile data).
3. **Devices.** Phones, tablets and computers your staff use.
4. **Payroll.** Not part of this proposal. (See the note in §12.)
5. **Bespoke custom development** outside the modules listed in §4 and §6, if ever required.
6. **Optional future modules**, such as parent-portal expansion, if you choose to add them later.

---

## 9. Implementation — how [SCHOOL NAME] goes live

Your school's space is provisioned for you on the platform with your own subdomain
(`[subdomain].genesisengine.org`). Setup then follows a fixed sequence, because each step depends on the one
before it — classes cannot hold students, and students cannot be billed, until the academic structure
exists. Going in order is what prevents rework in week three.

| Phase | What happens | Where | Who leads |
|---|---|---|---|
| **1. Institutional identity** | School motto, mission statement and official logo set up | Setup wizard | Genesis OS, with your admin |
| **2. Portal branding** | Your primary and secondary colours applied across the portals so the system reflects [SCHOOL NAME] | Setup wizard | Genesis OS |
| **3. Academic clock** | Current academic year and active term initialised — every attendance, grade and fee record is anchored to these | Academics | Your admin |
| **4. Academic structure** | Departments (e.g. JHS, Primary), forms/classes (e.g. Basic 7A), subjects and period structure created | Academics | Your admin, guided |
| **5. Staff onboarding** | Staff records created, department heads and form teachers appointed, roles assigned, logins issued | People (Staff) | Your admin, guided |
| **6. Fee architecture** | Fee categories (tuition, PTA and so on) and fee structures per form defined so ledgers generate correctly | Finance | Your admin + accounts staff |
| **7. Population** | Students enrolled into their forms, inheriting the structure, teacher assignments and billing defined above | People (Students) | Your admin, bulk import supported |

**Indicative timeline** (to be confirmed against your term dates):

- **Days 1–3** — provisioning, Phases 1–2, and agreement of your fee structure and academic calendar with us
- **Days 3–7** — Phases 3–4: academic year, term, departments, forms and subjects
- **Week 2** — Phases 5–6: staff records, appointments and logins; fee categories and structures
- **Weeks 2–3** — Phase 7: bulk student import; role-by-role staff training
- **Weeks 3–4** — live running in parallel with your existing method for the remainder of the free launch

You do not have to migrate a full academic history before you start. The recommended approach is to import
the current student and staff population, run the live term properly, and bring historical records across
afterwards if you want them in the platform.

---

## 10. What we need from [SCHOOL NAME]

So that expectations are clear on both sides, these are the responsibilities that sit with the school:

- Provide accurate and complete school information for setup.
- Confirm the school has authority to share the student, staff and financial records being placed on the
  platform, and give any parent/guardian notices or approvals that law or school policy requires.
- Designate an internal administrator (with a deputy, ideally) who owns the system inside the school.
- Create, approve, suspend and remove user accounts for staff and students, and assign appropriate roles.
- Ensure only authorised people use the platform, and tell us promptly when staff leave or when an account
  may have been misused.
- Notify us promptly of any suspected security incident involving your account or records.
- Provide existing student and staff data in Excel/CSV form for bulk import.
- Use the platform lawfully, including in line with applicable education, finance, child-safeguarding and
  data-protection requirements.
- Nominate the staff who will attend each training session, and release them for it. Training is where the
  subscription is either realised or wasted.

---

## 11. Your data: ownership, export and exit

**The records are yours.** [SCHOOL NAME] owns and controls the student, guardian, staff, academic, finance
and operational records held in the platform. Genesis OS does not acquire ownership of your data because it
is stored on our infrastructure.

**What we are permitted to do with it.** Only what is necessary to run, secure, support, maintain and back
up the service for you, under the Data Processing Agreement — and nothing else.

**Getting your data out.** Upon formal request from [SCHOOL NAME]'s designated administrator, or on termination or expiry of your subscription, we will prepare and provide an export of your school's data in a reasonably accessible, machine-readable format. On termination, this export is provided within an agreed export window (proposed: **[30] days after termination**). Supported export formats to be confirmed in the order form, with CSV/XLSX and document exports as the expected baseline.

**Deletion.** After the export window, data is deleted or securely disposed of in line with our deletion
procedures, backup practices and legal obligations — except where retention is required by law or reasonably
needed for security, audit, finance, dispute or compliance purposes. Note the honest position: academic and
financial records of Ghanaian schools must be kept for several years, so a full historical purge is not
something either of us can promise while statute requires retention.

**You are not locked in by your own data.** Because exports are provided upon request, the cost of leaving is
your decision to make on the merits each term — not a consequence of your records being held to ransom.

---

## 12. Terms at a glance

| | |
|---|---|
| **Provider** | GenesisOs, a subsidiary of Red Orbit Solutions Limited |
| **Platform address** | `[subdomain].genesisengine.org` |
| **Governing law** | The laws of the Republic of Ghana |
| **Agreement structure** | Signed Order Form → Data Processing Agreement → School Service Agreement → Terms of Service → Privacy Policy |
| **Free launch** | [FIRST TERM] — no subscription fees |
| **Paid pricing thereafter** | GH₵15.00 per active student per term, Convenience tier |
| **Billing cycle** | Per term |
| **Payment due** | [e.g. 14 days from invoice] |
| **Taxes / VAT** | [included / excluded — to be confirmed] |
| **Implementation fee** | None |
| **Payroll module** | Not included in this proposal |
| **Liability cap during free launch** | [Nominal figure to be agreed — required by the Service Agreement for a free launch where no fees are paid] |
| **Liability cap once paying** | Limited to the amounts paid by the school for the applicable service period, as set out in the Service Agreement |
| **Suspension** | Access may be suspended immediately for security, legal or platform-integrity reasons; for non-payment we provide written notice and a reasonable cure period first |
| **Termination** | As agreed in the Order Form, with a transition period for data export where operationally feasible |

We are being deliberately explicit about two things here. **Payroll is excluded** — it is not part of what
is quoted, and we would rather say so than imply coverage we do not have. And the **free-launch liability
cap is an open blank**: our own Service Agreement requires a nominal cap to be agreed where no fees are
paid, so we will not sign a document that leaves our exposure undefined.

---

## 13. Acceptance and next steps

**If this proposal is acceptable to you, the path is three steps:**

1. **Indicate your acceptance** by completing and signing the Genesis OS Order Form (attached), which
   attaches this proposal's scope, price, free-launch dates and data-export terms to the standard service
   documents.
2. **Reserve your launch slot.** On signature we provision your school, reserve your subdomain and agree
   the setup dates in §9 against your term calendar.
3. **Meet the implementation team** for the Phase 1–2 session, and nominate your internal administrator.

**If something here is wrong**, tell us what it is. The pricing tier, the module list, the free-launch
period and the implementation dates are all negotiable before signature; after signature they become
expectations. We would rather spend another conversation now.

**Open questions we would like answered at the next meeting:**

1. Confirm the academic year and term in which you would want the free launch to run.
2. Confirm your active student count, so we can finalise the paid-term figure.
3. Confirm which fee categories the school currently charges (tuition, PTA, feeding, examination and so on)
   so the fee architecture is right the first time.
4. Confirm who will be the designated school administrator and their deputy.
5. Confirm whether historical records (past years) should be migrated, and how far back.

### Signatures

**For GenesisOs (a subsidiary of Red Orbit Solutions Limited)**

Name: ......................................  Title: ......................................

Signature: ......................................  Date: ......................................

**For [SCHOOL NAME]**

Name: ......................................  Title: ......................................

Signature: ......................................  Date: ......................................

---

## Appendix A — Plan comparison

| | **Core** | **Convenience** *(recommended)* | **Super Intelligence** |
|---|---|---|---|
| **Price per student per term** | GH₵10 | **GH₵15** | GH₵25 |
| Everything in §4 (SIS, staff, grades & report cards, attendance, fee ledgers, calendar, portals, roles, audit trails) | Included | Included | Included |
| Email broadcasts | Included | Included | Included |
| Enrollment – Excel import | — | Included | Included |
| Grade entry – Excel import | — | Included | Included |
| Attendance SMS alerts | — | Included | Included |
| Attendance email alerts | — | Included | Included |
| SMS broadcasts | — | Included | Included |
| Online fee payments (Paystack) | — | Included | Included |
| AI-assisted grade entry | — | — | Included |
| AI narrative remarks | — | — | Included |
| AI class analytics | — | — | Included |
| AI examination-readiness coach | — | — | Included |
| Mock exam – Excel import and AI capture | — | — | Included |
| **Indicative annual cost per student (3 terms)** | GH₵30 | **GH₵45** | GH₵75 |

---

## Appendix B — Plain-English glossary

| Term | What it actually means |
|---|---|
| **Multi-tenant** | One system serving many schools at once, with each school's data walled off from every other school's |
| **Tenant isolation** | The guarantee that one school can never see or touch another school's records |
| **Fail-closed** | If the system cannot be certain which school a request belongs to, it returns nothing rather than risking the wrong school's data |
| **Cloud-based / hosted** | The system runs on our servers in a professional data centre, not on a machine in your school |
| **Server** | The computer that stores and serves the data. Ours, not yours — so it stays up when your power does not |
| **Role-based access control (RBAC)** | Each user only gets the permissions their role needs; a teacher cannot open the finance ledger |
| **Authentication / authorization** | Authentication proves who you are (login); authorization decides what you are allowed to do once you are in |
| **Audit trail / audit log** | An automatic, tamper-evident record of who did what, and when |
| **Append-only** | Records can be added but not quietly altered or erased — the evidence of a mistake survives the mistake |
| **Backup** | A separate copy of your data, kept so it can be restored if something goes wrong |
| **Point-in-time recovery** | The ability to restore the database to a specific minute in the past — for example, to just before an accidental mass deletion |
| **Encryption** | Scrambling data so it cannot be read without the key |
| **Subprocessor** | A third-party service we use to run part of the platform on your behalf, such as hosting, email delivery or payment processing |
| **Data Processing Agreement (DPA)** | The contract that says what we may and may not do with your school's data |
| **Uptime** | The proportion of time the platform is available and working |
| **Provisioning** | Creating your school's own dedicated space on the platform for the first time |
| **Subdomain** | Your school's own web address, e.g. `yourschool.genesisengine.org` |
| **Free launch** | The initial period in which your school uses the platform with no subscription fee |
| **Per student, per term** | The billing basis: the number of active students multiplied by the price, charged once each academic term |
| **Active student** | A student enrolled and active in a form for that term |
| **Bulk import** | Loading many records at once from an Excel or CSV file instead of typing them in individually |
| **Sender ID** | The name that appears as the sender on an SMS, e.g. your school's name; it must be registered with the mobile networks in advance |
| **Paystack** | The Ghanaian payment provider that processes mobile money, card and bank payments and returns them receipted |
| **VAT** | Value-added tax, where applicable to the service |

---

## Appendix C — Internal: claims traceability

**Do not send this appendix. It exists so every claim above can be re-verified if challenged.**

| Claim in this proposal | Source |
|---|---|
| Convenience = GH₵15/student/term; Core 10; Super Intelligence 25; GHS; per-term billing | `docs/subscription/subscription_details.json` (`plans`, `pricing`) |
| Convenience feature set (Excel imports, attendance SMS/email, SMS/email broadcasts, online payments) | `docs/subscription/subscription_details.json` — `CONVENIENCE.feature_codes` |
| Non-gated platform baseline (SIS, staff, grades & report cards, attendance, fee management) | `PortalFrontEnd/src/pages/Marketing/landing-sections/subscriptionCatalog.js` — `PLATFORM_BASELINE` |
| Included modules list (§4) | `docs/legal/GENESIS_OS_ORDER_FORM_TEMPLATE.md` §3 |
| Free launch is a real modelled state; default status | `Website_Portal/accounts/models.py` — `SchoolSubscription.Status.FREE_LAUNCH` (default) |
| Billing formula, invoice prefix, Paystack | `docs/subscription/subscription_details.json` — `billing_engine.term_bill_formula`, `invoice_reference_prefix` |
| Per-student price can be overridden per school for negotiated deals | `Website_Portal/accounts/models.py` — `SchoolSubscription.effective_price_per_student` |
| Fail-closed tenant isolation | `.agents/AGENTS.md` — `TenantAwareManager` / `TenantMiddleware` ("Fail-closed: No school context → empty queryset") |
| Server-side permission enforcement | `.agents/AGENTS.md`; `docs/competitive/yourschoolaid-analysis.md` §3 |
| Audit logs (security, grade, attendance, financial, archive access) | `docs/competitive/yourschoolaid-analysis.md` §3 — "Auditability" row |
| Audit DB isolated on independent infrastructure (Neon); not rolled back with tenant data | `docs/backup_strategy.md` §5 |
| Daily backups of both databases; 7-day PITR; nightly encrypted off-site dump | `docs/backup_strategy.md` §2 |
| School-scoped daily extraction + targeted per-tenant restoration | `docs/backup_strategy.md` §3 |
| Subprocessor list (Paystack, Cloudinary, Sentry, Render, Neon, Brevo) | `docs/legal/GENESIS_OS_SCHOOL_SERVICE_AGREEMENT.md` §13 |
| Breach notification commitment | `docs/legal/GENESIS_OS_SCHOOL_SERVICE_AGREEMENT.md` §12 |
| School owns its data; limited licence to process; export on termination | `GENESIS_OS_SCHOOL_SERVICE_AGREEMENT.md` §7, §10; `GENESIS_OS_DATA_PROCESSING_AGREEMENT.md` §11 |
| Governing law (Ghana); agreement order of precedence | `docs/legal/GENESIS_OS_SCHOOL_SERVICE_AGREEMENT.md` §2, §15 |
| Liability cap; nominal cap required for a free launch | `docs/legal/GENESIS_OS_SCHOOL_SERVICE_AGREEMENT.md` §14 |
| Suspension rules (immediate for security; notice + cure for non-payment) | `docs/legal/GENESIS_OS_SCHOOL_SERVICE_AGREEMENT.md` §9 |
| School responsibilities (§10) | `docs/legal/GENESIS_OS_SCHOOL_SERVICE_AGREEMENT.md` §5 |
| Setup sequence, phases 1–7 and their order | `brain/c9a0c412-22f3-44a8-a503-96c16d9a891c/institutional_setup_roadmap.md` |
| SMS credit is school-topped-up, not bundled; sender-ID registration via the platform | `management/docs/audits/RBAC_AUDIT.md` (permission `communications.manage_sms_credit` — "Can view and top up SMS communication credits"); `Website_Portal/communications/sender_id_service.py` |
| Responsive portals, light/dark themes, accessible controls | `PortalFrontEnd/src/pages/Marketing/**`; `.agents/AGENTS.md` frontend stack; a11y attributes across `PortalFrontEnd/src/pages/Sales/**` |
| Error monitoring (Sentry) | `Website_Portal/Website_Portal/settings.py` (`SENTRY_DSN` + `sentry_sdk.init`); `PortalFrontEnd/src/main.jsx` |
| Support / privacy contact addresses | `Website_Portal/communications/sender_id_service.py` (`support@genesisengine.org`); `docs/legal/GENESIS_OS_PRIVACY_POLICY.md` (`privacy@genesisengine.org`) |
| Provisioning is idempotent tenant creation | `.agents/AGENTS.md` — `GenesisSeedingService.provision_new_tenant()` |
| Excel template imports for enrolment and grades | `docs/subscription/subscription_details.json` — `enrollment_excel`, `grade_entry_excel` |

**Claims deliberately NOT made, and why:**

- **No usage volumes** (receipts processed, report cards generated) — contradicted by the roadmap's own
  "0 paying schools, GH₵0 revenue" and flagged as an advertising-standards exposure in
  `docs/competitive/yourschoolaid-analysis.md` §4.1.
- **No payroll capability** — `HasPayrollPermission` is a dead check returning `True` for any authenticated
  user (`docs/competitive/yourschoolaid-analysis.md` §4.2), and landing-page copy lists payroll as
  "coming soon".
- **No parent portal** — the `PARENT` role exists, but `Dashboard.jsx` routes parents to the student
  dashboard; there is no parent portal UI or routes (`docs/competitive/yourschoolaid-analysis.md` §3).
- **No timetable conflict detection** — `Timetable` has a duplicate `clean()` so the check is dead code
  (`.agents/AGENTS.md` "Known Bugs" #1).
- **No uptime percentage and no formal SLA** — no such figure exists anywhere in the repo, so none is
  promised.
- **No blanket "everything is encrypted" claim** — `docs/backup_strategy.md` §2 states the nightly off-site
  dump is encrypted, but `docs/legal/PRE_LAUNCH_LEGAL_CONTRACTUAL_AUDIT.md` §J20 still lists
  "Are backups encrypted and who manages them?" as unresolved. Confirm before asserting anything broader.
- **No claim of user/customer counts** — there are none.








