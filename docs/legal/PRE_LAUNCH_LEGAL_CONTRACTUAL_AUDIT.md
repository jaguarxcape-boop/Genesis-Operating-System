# Genesis OS Pre-Launch Legal and Contractual Audit

**Audit date:** August 7, 2026
**Disclaimer:** Legal-risk and drafting-quality audit only; not legal advice or legal certification.


## 1. Executive Summary

Genesis OS should not sign its first school customer using the four documents exactly as written. The documents are directionally appropriate, but still skeletal for a school SaaS platform processing student, parent, staff, academic, finance, authentication, uploaded-file, technical, and payment-reference data.

The Privacy Policy is the strongest document because it describes many actual data practices. The DPA is directionally correct but incomplete for controller/processor allocation, subprocessors, breach handling, transfer mechanics, audit assistance, retention, and deletion. The School Service Agreement is too thin to serve as the primary commercial contract. The Terms of Service are closer to a short website terms page than a SaaS end-user/customer terms instrument.

Primary pre-launch risks are unclear legal entity identity, missing order form hierarchy, incomplete commercial payment terms, insufficient DPA schedule, unnamed subprocessors, vague deletion/retention, weak children's data treatment, and inconsistent liability allocation.

## 2. Overall Risk Rating

**Overall risk rating: HIGH.**

| Area | Rating | Reason |
|---|---:|---|
| Contracting party identity | CRITICAL | Genesis OS legal entity, address, registration and contracting capacity are not identified. |
| Commercial terms | HIGH | Pricing, taxes, refunds, renewals, failed payments, cancellation and suspension cure periods are absent. |
| DPA completeness | HIGH | No full processing schedule, subprocessor approval model, international transfer mechanics, audit rights, or detailed deletion/backup terms. |
| Children's/student data | HIGH | Documents mention minors, but do not fully allocate school vs Genesis OS responsibilities. |
| Liability | HIGH | Service Agreement and Terms do not align; carve-outs and indemnities are missing. |
| Privacy accuracy | MEDIUM-HIGH | Mostly plausible, but provider names, regions, retention periods and deletion workflows remain unconfirmed. |
| Frontend legal publication | MEDIUM | Public legal pages/downloads are useful, but public standard docs must not replace signed school-specific contract terms. |

## 3. Legal Relationship Map

```text
Genesis OS
  |
  +-- School / subscribing institution
  |     +-- Students
  |     +-- Parents / guardians / sponsors
  |     +-- Teachers
  |     +-- Staff / administrators / finance users
  |
  +-- Third-party service providers
        +-- hosting/database/cache
        +-- payment providers
        +-- email/notification providers
        +-- media/file storage
        +-- monitoring/error reporting
```

| Question | Current answer | Audit view |
|---|---|---|
| Who contracts? | Genesis OS and School; users accept Terms. | Incomplete because Genesis OS legal entity and document hierarchy are unclear. |
| Who is customer? | School. | Mostly clear. Terms should say parents/students/staff access through School, not as independent customers unless separately agreed. |
| Who owns data? | School owns school records; Genesis OS owns platform. | Good baseline, but needs limited licence to process/display/host data. |
| Who determines purposes? | School generally controller; Genesis OS processor. | Directionally correct, but DPA hedges too much and should identify Genesis OS independent-controller activities. |
| Who manages users? | School manages accounts/roles/credentials. | Good baseline, but needs staff departure, misuse, emergency access and admin-control detail. |
| Who gets authority for children's data? | School. | Correct direction, too thin for launch. |
| Who handles rights requests? | School; Genesis OS assists. | Correct structure, but no workflow, timing, verification or escalation. |
| Who pays? | School. | Commercial terms are missing. |

Key ambiguity: Terms, Service Agreement, DPA and Privacy Policy all apply in overlapping ways, but no order-of-precedence clause tells a school which document wins if provisions conflict.

## 4. Jurisdiction/Regulatory Assessment

Verified sources consulted:

- Ghana Data Protection Commission, For Organisations: https://dataprotection.org.gh/for-organisations/
- Ghana Data Protection Commission FAQs: https://dataprotection.org.gh/help-faqs/
- Data Protection Act, 2012 (Act 843) text via GhaLII: https://ghalii.org/akn/gh/act/2012/843/eng@2012-05-18
- Ghana Cyber Security Authority resources page listing Act 843, Cybersecurity Act 2020, Electronic Transactions Act 2008 and other laws: https://www.csa.gov.gh/resources.php
- Ghana Cyber Security Authority licensing/accreditation page: https://www.csa.gov.gh/licensing_and_accreditation
- Office of the Registrar of Companies legislation page: https://orc.gov.gh/legislations/

DPC guidance indicates organisations processing personal data should register, renew registration every two years, appoint/train a data protection supervisor, publish an organisational privacy policy, inform data subjects of key processing details, and comply with data protection principles. The Privacy Policy supports openness but the documents do not confirm DPC registration, data protection supervisor, registered entity, address, or complaint route.

Cybersecurity Act licensing appears focused on providers of cybersecurity services for reward. **UNVERIFIED LEGAL PROPOSITION:** Genesis OS likely does not need CSA cybersecurity-service licensing merely because it secures its own SaaS platform, unless it offers cybersecurity services separately. Ghanaian lawyer confirmation is recommended.

Electronic contracting matters because Genesis OS relies on order forms, onboarding records and online terms. **UNVERIFIED LEGAL PROPOSITION:** Ghana electronic transaction/e-signature requirements should be checked for clickwrap/order-form acceptance logs.

Payments matter because implementation references Paystack and provider choices including Hubtel. If Genesis OS only integrates payment providers and never holds funds, risk is lower. If Genesis OS receives, pools, controls or settles school funds, payment regulatory advice should be obtained.

## 5. School Service Agreement Audit

### SSA-1: Legal entity missing

- **Risk:** CRITICAL
- **Affected clause:** section 1
- **Why it matters:** The school cannot identify the contracting party for enforcement, notices, tax, DPC registration, invoices or liability.
- **Recommended solution:** Insert full legal name, registration number, registered office, tax/VAT status if applicable, and contact address.
- **Drafting approach:** "[Legal Entity Name], a company incorporated in Ghana with registration number [x], trading as Genesis OS..."
- **Lawyer review:** Strongly recommended.

### SSA-2: Order form and document hierarchy missing

- **Risk:** HIGH
- **Affected clauses:** sections 1, 3, 7, 8, 14
- **Why it matters:** The Agreement refers to order forms, onboarding forms, subscription records, invoices and commercial arrangements without defining or ranking them.
- **Recommended solution:** Create a standard order form and add order of precedence.
- **Drafting approach:** Order Form > DPA > School Service Agreement > Terms > Privacy Policy/documentation.
- **Lawyer review:** Strongly recommended.

### SSA-3: Payment terms not launch-ready

- **Risk:** HIGH
- **Affected clause:** section 7
- **Why it matters:** Pricing, billing cadence, taxes, late fees, failed payments, refunds, renewal, cancellation, price changes and payment disputes are absent.
- **Recommended solution:** Founder must decide the commercial policy, then draft it expressly.
- **Lawyer review:** Strongly recommended.

### SSA-4: Suspension and termination are too vague

- **Risk:** HIGH
- **Affected clauses:** sections 8-9
- **Why it matters:** "Unacceptable risk" and "no longer commercially or technically feasible" are broad. There is no cure period, notice mechanic, termination for convenience, or emergency suspension framework.
- **Recommended solution:** Use a tiered model: immediate suspension for security/illegal use; cure period for non-payment/material breach; defined termination rights.
- **Lawyer review:** Strongly recommended.

### SSA-5: Data export/deletion is under-specified

- **Risk:** HIGH
- **Affected clause:** section 9
- **Related clauses:** DPA section 10; Privacy Policy section 15
- **Why it matters:** No format, timing, fee, backup retention, audit-log retention, legal hold, or deletion certification language.
- **Recommended solution:** Add exit schedule covering export window, supported formats, backups, legal retention and audit/security logs.
- **Lawyer review:** Strongly recommended.

### SSA-6: Liability clause incomplete and inconsistent

- **Risk:** HIGH
- **Affected clause:** section 12
- **Related clauses:** Terms section 9; DPA silent
- **Why it matters:** The Service Agreement has a Genesis OS cap; the Terms only excludes indirect damages. No indemnities or carve-outs for IP, confidentiality, data protection, payment obligations, fraud/wilful misconduct beyond the current carve-out.
- **Recommended solution:** Harmonise liability across documents and decide higher/uncapped carve-outs.
- **Lawyer review:** Strongly recommended.

### SSA-7: Confidentiality is too short

- **Risk:** MEDIUM
- **Affected clause:** section 10
- **Why it matters:** No definition, exclusions, compelled-disclosure process, survival, return/destruction, or personnel/subcontractor application.
- **Recommended solution:** Add standard mutual confidentiality clause.

### SSA-8: Missing operational/commercial boilerplate

- **Risk:** MEDIUM
- **Affected document:** missing provisions
- **Why it matters:** No support schedule, maintenance windows, third-party dependency terms, force majeure, assignment, notices, waiver, amendments, survival, e-signature, publicity/use of school name, or relationship-of-parties language.
- **Recommended solution:** Add concise SaaS contract mechanics.

## 6. DPA Audit

### DPA-1: Controller/processor roles too hedged

- **Risk:** HIGH
- **Affected clause:** section 1
- **Why it matters:** The DPA says roles may vary. That is true but not enough. Schools need a default allocation.
- **Recommended solution:** State that for school records, School is controller and Genesis OS is processor. Separately identify Genesis OS independent-controller activities, if any: account administration, support records, billing, legal compliance, security logs, business contacts.
- **Lawyer review:** Strongly recommended.

### DPA-2: Processing schedule missing

- **Risk:** HIGH
- **Affected clauses:** sections 2-3
- **Why it matters:** Categories of data are listed, but subject matter, duration, nature, purposes, data subjects, special/sensitive categories and processing operations are not scheduled.
- **Recommended solution:** Add Schedule A: subject matter, duration, operations, purposes, data subjects, data categories, retention/export/deletion.
- **Lawyer review:** Strongly recommended.

### DPA-3: Subprocessor clause inadequate

- **Risk:** HIGH
- **Affected clause:** section 5
- **Implementation evidence:** Code/settings reference Sentry, Cloudinary, Brevo, Paystack, DATABASE_URL/cloud database, Redis and Cloudinary storage. Subprocessor document lists categories only.
- **Why it matters:** Schools need named providers, service roles, data categories, locations, written flow-down obligations, notice and objection process.
- **Recommended solution:** Publish/attach named subprocessor schedule.
- **Lawyer review:** Strongly recommended.

### DPA-4: Breach notification is too vague

- **Risk:** HIGH
- **Affected clause:** section 9
- **Why it matters:** "As soon as reasonably practicable" lacks content requirements, investigation/cooperation, updates, regulator/data-subject allocation, and recordkeeping.
- **Recommended solution:** Notify without undue delay after confirmed or reasonably suspected incident affecting School Data, with known facts, affected data, mitigation, contact point and updates.
- **Lawyer review:** Strongly recommended.

### DPA-5: International transfer mechanics missing

- **Risk:** HIGH
- **Affected document:** missing provision
- **Related clause:** Privacy Policy section 13
- **Why it matters:** Privacy Policy says data may be processed outside the school country, but DPA does not address transfer locations or safeguards.
- **Recommended solution:** Add transfer clause based on actual provider regions and Ghana-law safeguards.
- **Lawyer review:** Strongly recommended.

### DPA-6: Retention/deletion/backups not operationalised

- **Risk:** HIGH
- **Affected clause:** section 10
- **Why it matters:** No timing, format, backup deletion, audit-log retention, finance-record retention, legal hold or certification language.
- **Recommended solution:** Founder must decide retention schedule, then put it in DPA and Service Agreement.

### DPA-7: Audit/compliance assistance absent

- **Risk:** MEDIUM
- **Affected document:** missing provision
- **Why it matters:** Schools may need assurance. Broad audit rights would be burdensome; no audit rights may be commercially unacceptable.
- **Recommended solution:** Provide proportionate audit assistance: written security questionnaire, summaries, reasonable documentation, confidentiality, no intrusive testing without approval.

## 7. Privacy Policy Audit

### PP-1: Strong but deployment-dependent

- **Risk:** MEDIUM-HIGH
- **Affected document:** entire policy
- **Why it matters:** It broadly matches implementation, but exact providers, locations, retention periods, deletion workflows and security controls are not fully confirmed.
- **Recommended solution:** Add provider list link, retention schedule and legal entity details.

### PP-2: Legal identity/contact incomplete

- **Risk:** HIGH
- **Affected clauses:** sections 2, 18
- **Why it matters:** DPC guidance expects transparency about who collects/processes data and relevant contact details. The policy lacks full legal entity, address and data protection supervisor/contact.
- **Recommended solution:** Add entity name, address, DPC/data protection contact and complaint route.
- **Lawyer review:** Strongly recommended.

### PP-3: Consent/lawful basis wording needs refinement

- **Risk:** MEDIUM
- **Affected clause:** section 8
- **Why it matters:** School operations involving minors may not always rely on consent. Overstating consent can create operational problems.
- **Recommended solution:** Clarify that School determines lawful basis for school-controlled records; Genesis OS processes under contract/instructions; consent only where actually obtained and applicable.

### PP-4: Children's data section too short

- **Risk:** HIGH
- **Affected clause:** section 9
- **Why it matters:** Basic-school platform processes minors' academic, attendance, conduct, finance, guardian and possibly health/safety information.
- **Recommended solution:** Expand with school authority, guardian requests through school, Genesis OS assistance, access controls, limited use and sensitive-data caution.
- **Lawyer review:** Strongly recommended.

### PP-5: Retention too indefinite

- **Risk:** HIGH
- **Affected clause:** section 15
- **Why it matters:** DPC FAQ says data should not be kept longer than necessary. Current text is flexible but lacks operational periods.
- **Recommended solution:** Add retention schedule for active data, terminated school data, backups, audit/security logs, finance/payment references and support records.

### PP-6: Third-party and transfer disclosures need provider specificity

- **Risk:** HIGH
- **Affected clauses:** sections 11-13
- **Why it matters:** Code indicates Paystack, Cloudinary, Brevo, Sentry and cloud database/cache providers may be relevant. Categories alone are not enough for school trust and transfer analysis.
- **Recommended solution:** Link to named provider/subprocessor schedule.

### PP-7: Security promises should remain measured

- **Risk:** MEDIUM
- **Affected clause:** section 14
- **Why it matters:** TLS, RBAC, tenant isolation, session controls and audit trails are plausible. Encryption at rest, secure deletion and backup controls depend on provider/configuration.
- **Recommended solution:** Do not promise certifications, total security, automatic deletion or complete encryption unless verified.

## 8. Terms of Service Audit

### TOS-1: Terms are too skeletal

- **Risk:** HIGH
- **Affected document:** entire Terms
- **Why it matters:** Missing eligibility, role-specific access, user content licence, expanded acceptable use, third-party services, payments, changes, notices, disclaimer, indemnity, assignment, survival, force majeure and dispute venue.
- **Recommended solution:** Expand into real platform terms or limit it to end-user acceptable-use terms subordinate to the School Agreement.
- **Lawyer review:** Strongly recommended.

### TOS-2: No hierarchy with School Service Agreement

- **Risk:** HIGH
- **Affected clauses:** sections 1, 7-9
- **Why it matters:** Schools can be bound by both, but there is no conflict rule.
- **Recommended solution:** Signed School Service Agreement/order form controls for customer matters; Terms govern end-user access unless superseded.

### TOS-3: Minor/student users not handled

- **Risk:** HIGH
- **Affected clauses:** sections 1, 3
- **Why it matters:** Students may be minors; access likely depends on school/guardian arrangements.
- **Recommended solution:** State users access only if authorised by School; minors access under school/guardian arrangements; administrators manage access.

### TOS-4: No content/data licence

- **Risk:** MEDIUM-HIGH
- **Affected clause:** section 5
- **Why it matters:** Genesis OS needs a limited licence to host, process, display, transmit, back up and support user/school content.
- **Recommended solution:** Add limited service-operation licence without ownership transfer.

### TOS-5: Liability and indemnity missing/inconsistent

- **Risk:** HIGH
- **Affected clause:** section 9; missing indemnity
- **Why it matters:** No cap in Terms, no indemnity for unlawful uploads/instructions/misuse, and no alignment with Service Agreement.
- **Recommended solution:** Harmonise liability and add reasonable indemnities.

## 9. Cross-Document Consistency Matrix

| Issue | Service Agreement | DPA | Privacy Policy | Terms | Consistent? |
|---|---|---|---|---|---|
| Legal entity | Generic Genesis OS | Generic | Generic plus email/site | Generic | No: legal identity missing everywhere. |
| Customer | School | School | School usually controller | User or organisation | Partly: Terms need hierarchy. |
| Data ownership | School owns records | Not explicit | School controls records | School retains rights | Mostly, but DPA should repeat. |
| Controller/processor | Points to DPA | School generally controller, Genesis processor | Same | Refers to privacy/DPA | Partly: DPA is too hedged. |
| Processing purposes | Provide service | Provide/maintain/secure/support/improve | Provide/security/finance/support | Necessary school purpose | Mostly, but "improve" should be bounded. |
| Retention | Deletion procedures | Deletion procedures | Broad retention categories | Silent | No: timing absent. |
| Export/deletion | Reasonable export | Reasonable export | rights/deletion caveats | Silent | No: no timing, backups, audit logs. |
| Security | Reasonable safeguards | Appropriate measures/examples | Specific controls | Credentials only | Partly consistent. |
| Third parties | Subprocessors where necessary | Categories | Categories and transfers | Silent | No: named providers absent. |
| Payments | Fees by order/invoice | Finance data only | Payment references/PSP | non-payment suspension | Incomplete. |
| Termination | Vague rights | export/deletion on end | N/A | vague suspension | Incomplete/inconsistent. |
| Liability | cap + indirect exclusion | Silent | N/A | indirect exclusion only | No. |
| IP | Genesis platform / School data | Silent | N/A | same high-level | Partly; licence missing. |
| Governing law | Ghana | Ghana | no governing law | Ghana | Mostly. |
| Changes | service updates only | Silent | policy updates | service changes only | No amendment mechanics. |
| Children's data | school authority generally | section 8 | section 9 | silent | No. |

## 10. Children's Data Assessment

**Legal requirement:** Verified Ghana sources establish general data-protection duties of openness, lawfulness, purpose limitation, security safeguards, retention not longer than necessary, data-subject participation, privacy-policy publication and DPC registration. I did not verify a Ghana-specific children's online privacy law equivalent to COPPA, and I do not assume GDPR or foreign laws apply.

**Contractual requirement:** Because Genesis OS targets basic schools, contracts should expressly allocate responsibility for student/minor data, parent/guardian notices, authority to provide records, guardian access/correction/deletion requests, student portal access, staff access, sensitive health/safety information, disclosures, retention and breach escalation.

**Good practice:** Add a Student and Guardian Data annex. State that Genesis OS will not sell, broker or use student data for advertising. The Privacy Policy already says no advertising/data brokering; retain that commitment.

**Current implementation:** Available docs/code show student profiles, guardian data, academic records, attendance, conduct/discipline, finance, uploaded files/photos/documents, account/session data and audit/security logs. Tenant isolation, role-based controls and sessionStorage/JWT are implemented.

**Recommended improvement:** Expand DPA section 8 and Privacy Policy section 9 into a more complete children's/student data framework.

## 11. Third-Party/Processor Assessment

| Provider/category | Evidence | Likely data | Current disclosure | Risk |
|---|---|---|---|---:|
| Paystack | Django settings and finance gateway code | payment references/statuses, payer identifiers | category only | HIGH |
| Hubtel | finance migrations/provider choices | payment data if enabled | not named | MEDIUM |
| Brevo/Sendinblue | settings and messaging services | email, names, notices, receipts | category only | HIGH |
| Cloudinary | installed apps/storage settings | uploaded media/files/photos/docs | category only | HIGH |
| Sentry | frontend/backend config | technical/error data; backend PII disabled | category only | MEDIUM-HIGH |
| Hosting/database | DATABASE_URL comments; db config | all platform data | category only | HIGH |
| Redis/cache/session | REDIS_URL/session cache settings | cache/session data | not named | MEDIUM |

Required fix: replace `GENESIS_OS_SUBPROCESSORS.md` category list with a real named provider table: provider, service, data categories, processing location, safeguards, contract status, launch status.

## 12. Privacy vs Actual Product Assessment

Implementation-level verification was possible from code/config/docs, not from live production infrastructure or provider contracts.

Supportable claims:

- Browser/session storage: `authStore.js` uses `sessionStorage` for tokens/user data.
- JWT/session controls: SimpleJWT configured with 60-minute access tokens and 7-day rotating refresh tokens.
- Tenant isolation: system index describes shared schema with tenant FK, tenant manager, middleware and fail-closed behavior.
- Monitoring: Sentry dependencies/config exist; backend has `send_default_pii=False`.
- Payments: Paystack settings and finance gateway code exist; raw card/mobile money credential disclaimer appears plausible if PSP handles those flows.
- Media storage: Cloudinary storage is configured when env vars are present.
- Email: Brevo API key setting and messaging services exist.

Claims needing caution:

- Encryption at rest is provider/configuration dependent.
- Secure deletion controls are not fully verified.
- Automatic retention periods are not verified.
- International transfer locations are not known.
- Sentry frontend replay/PII behavior should be confirmed before launch.

## 13. Red Flags

| Red flag | Risk | Comment |
|---|---:|---|
| Unclear legal entity | CRITICAL | Must be fixed before signing. |
| DPA has no full processing schedule | HIGH | Not adequate for school/minor data. |
| Subprocessors unnamed | HIGH | Providers and transfer locations need disclosure. |
| International transfers not operationalised | HIGH | Privacy says transfers may occur; DPA silent. |
| Children's data responsibilities thin | HIGH | Core risk for basic-school SaaS. |
| Commercial payment terms missing | HIGH | First customer cannot know billing/refund/cancellation rules. |
| Liability inconsistent | HIGH | Service Agreement and Terms do not align. |
| Deletion/export vague | HIGH | Likely future customer dispute. |
| Terms too skeletal | HIGH | Missing end-user and platform protections. |
| Source documents still say draft | MEDIUM | Remove from customer-executed/public final versions. |

## 14. Missing Provisions

**School Service Agreement:** legal entity, authorised signatory, order form, precedence, pricing/taxes/refunds/renewals/cancellation, support schedule, maintenance, third-party dependency terms, data migration/onboarding scope, confidentiality detail, school data licence, feedback licence, publicity, export/deletion schedule, indemnities, full liability architecture, notices, assignment, force majeure, waiver, amendments, survival, e-signature.

**DPA:** processing schedule, role schedule, independent-controller activities, named subprocessors, subprocessor notice/objection, flow-down obligations, international transfers, incident response, audit/cooperation, retention/deletion/backup timing, confidentiality/personnel obligations, return/deletion certification where feasible.

**Privacy Policy:** legal entity/address, DPC/data protection contact, DPC complaint route, named provider/subprocessor link, expanded children's data section, retention schedule, international transfer locations/safeguards, refined lawful-basis language.

**Terms of Service:** eligibility, school-authorised access, minor user terms, account hierarchy, user content licence, expanded acceptable use, third-party services, payment/subscription terms where applicable, changes/notices, disclaimers, warranties, liability cap alignment, indemnity, assignment, force majeure, severability, waiver, entire agreement, survival.

## 15. Unreasonable/One-Sided Provisions

The documents are not overly aggressive; incompleteness is the larger issue. Schools may reasonably object to:

1. Termination where service is "no longer commercially or technically feasible" without transition protections.
2. Suspension for non-payment without clear notice and cure periods.
3. Deletion according to unspecified procedures.
4. Broad subprocessor discretion without provider list.
5. Liability cap without coherent carve-outs or reciprocal structure.
6. Unilateral service modifications without defined core functionality/modules.

## 16. Drafting/Language Issues

- Customer-facing source docs still include draft-review language.
- Encoding artifacts appear in text, e.g. `schoolâ€™s`, `â€œLast Updatedâ€`.
- Definitions are missing or inconsistent: School, User, Platform, Services, School Data, Personal Data, Confidential Information, Controller, Processor.
- Capitalisation of defined terms is inconsistent.
- DPA should be restructured into main terms plus schedules.
- Terms of Service needs substantially more structure.
- Privacy Policy is clearer than the other documents but should be tied to confirmed deployment facts.

## 17. Questions Requiring Founder Confirmation

### A. Corporate/legal entity

1. What is the exact legal entity operating Genesis OS? Affects all documents.
2. Is it Ghana-incorporated, and what are registration number, address, TIN/VAT details? Affects contract, tax, DPC and notices.

### B. Business model

3. Is pricing free, paid subscription, per-student, per-school, or hybrid? Affects payment/renewal/refund clauses.
4. Will schools sign a written order form, click online terms, or both? Affects contract formation and precedence.

### C. School relationship

5. Who may sign for the school? Affects authority warranties.
6. Who configures parent/student/staff access? Affects account and data-rights clauses.

### D. Payments

7. Does Genesis OS ever receive, hold, pool, control or settle school fee funds? Affects payment regulatory/legal risk.
8. Which payment providers are live at launch: Paystack, Hubtel, both, neither? Affects Privacy/DPA/subprocessors.
9. What are refund/cancellation/failed payment policies? Affects Service Agreement and Terms.

### E. Data processing

10. Has Genesis OS registered with Ghana DPC or will it before launch? Affects Privacy/DPA.
11. Who is the data protection supervisor/contact? Affects Privacy Policy.

### F. Children's data

12. What notices/permissions do schools give parents/guardians? Affects DPA/Privacy/Service Agreement.
13. Will students have direct accounts at launch? Affects Terms and children's privacy.

### G. Third-party providers

14. Confirm all launch providers: hosting, database, media, email, SMS, monitoring, payments, analytics. Affects subprocessors and transfers.
15. Are Sentry replays enabled in production? Affects privacy and monitoring disclosures.

### H. Hosting/infrastructure

16. Where is production database hosted and in what region? Affects transfers.
17. Where are media uploads stored/accessed? Affects Cloudinary/storage disclosures.

### I. Data retention

18. What are retention periods for active schools, terminated schools, backups, audit logs, finance records and support logs? Affects all data documents.
19. Can Genesis OS technically delete tenant data while preserving required audit/payment records? Affects deletion promises.

### J. Security

20. Are backups encrypted and who manages them? Affects security schedule.
21. Is there an incident response owner/process? Affects DPA and Service Agreement.

### K. International users

22. Will Genesis OS serve schools outside Ghana? Affects foreign law analysis.

### L. Intellectual property

23. May Genesis OS use school names/logos in marketing? Affects publicity clause.
24. May Genesis OS use aggregated/anonymised usage data to improve product? Affects Privacy/DPA/Terms.

### M. Dispute resolution

25. Do founders prefer Ghana courts, mediation first, or arbitration? Affects Service Agreement and Terms.

## 18. Recommended Changes

Must draft or revise:

1. Full legal identity clause.
2. Order form template and precedence clause.
3. Payment, renewal, cancellation, refund, tax and suspension terms.
4. Processing schedule for DPA.
5. Named subprocessor schedule with provider roles/locations.
6. International transfer clause.
7. Breach/incident response clause.
8. Retention/export/deletion/backup schedule.
9. Expanded student/children's data section.
10. Harmonised liability and indemnity provisions.
11. School data limited service-operation licence.
12. Notices, assignment, force majeure, survival, amendments, dispute venue.
13. DPC registration/contact details if applicable.
14. Removal of customer-facing draft labels and encoding artifacts.

Suggested clause snippets:

**Order of precedence:** If there is any conflict, the following order applies unless expressly stated otherwise: signed Order Form, DPA, School Service Agreement, Terms of Service, Privacy Policy and documentation.

**School authority:** The School represents that it has the authority required under applicable law and school policies to provide School Data, including student, parent/guardian, staff, academic, attendance, conduct, finance and uploaded records, to Genesis OS for processing through the Services.

**Limited data licence:** The School grants Genesis OS a limited, non-exclusive licence to host, store, copy, transmit, display, process and otherwise use School Data solely as necessary to provide, secure, support and maintain the Services in accordance with the Agreement and DPA.

**Incident notice:** Genesis OS will notify the School without undue delay after becoming aware of a confirmed or reasonably suspected personal data incident affecting School Data, including known facts, affected data categories, likely consequences, mitigation steps and a contact point.

## 19. Final Risk Scorecard

Scores are analytical risk scores only, not legal certification.

| Document | Legal completeness | Internal consistency | Privacy/data protection | Commercial protection | Customer fairness | Clarity | Enforceability risk | Operational accuracy | Overall |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| School Service Agreement | 45 | 60 | 55 | 42 | 55 | 68 | 45 | 58 | 52 |
| DPA | 48 | 62 | 50 | 45 | 58 | 66 | 48 | 55 | 54 |
| Privacy Policy | 68 | 72 | 65 | 58 | 70 | 78 | 62 | 68 | 68 |
| Terms of Service | 30 | 50 | 35 | 30 | 48 | 64 | 35 | 50 | 43 |

**Overall pre-launch legal readiness score: 54/100.**

This is an analytical risk score, not a legal certification.

## 20. Pre-Launch Action Plan

### MUST FIX BEFORE FIRST CUSTOMER

1. Identify legal contracting entity.
2. Create order form and precedence clause.
3. Add complete payment/renewal/cancellation/refund/tax/suspension terms.
4. Add DPA processing schedule.
5. Add named subprocessor list with provider roles and locations.
6. Add retention/export/deletion/backup/audit-log schedule.
7. Expand student/children's data allocation.
8. Harmonise liability and decide indemnity/caps.
9. Remove draft labels and encoding artifacts from customer-facing copies.
10. Confirm DPC registration/data protection supervisor position.

### SHOULD FIX BEFORE LAUNCH

1. Add incident response language.
2. Add international transfer safeguards.
3. Add support/availability/maintenance schedule.
4. Expand Terms and acceptable use.
5. Add notices, assignment, force majeure, survival, amendment mechanics.
6. Add provider-specific disclosures for Paystack, Brevo, Cloudinary, Sentry, hosting/database/cache.
7. Confirm Sentry replay/PII settings.

### CAN FIX AFTER LAUNCH

1. Legal center version history.
2. Automated subprocessor-change notification process.
3. Optional SLA addendum for paid tiers.
4. School data governance guide.
5. Parent/guardian privacy notice template for schools.

### LAWYER SHOULD REVIEW

1. Controller/processor allocation under Ghana Act 843.
2. DPC registration/data protection supervisor requirements.
3. Children's/minors' data language.
4. International transfers.
5. Liability caps and data protection carve-outs.
6. Payment regulatory risk if Genesis OS touches funds.
7. Electronic contracting/order form acceptance under Ghana law.
8. Ghana dispute venue/courts/mediation/arbitration choice.

## 21. Final Launch Recommendation

**Classification: SIGNIFICANT ISSUES BEFORE LAUNCH.**

Do not use these documents as final customer-contracting documents yet. They are suitable as structured drafts for revision, but a real first school customer should receive a more complete contract package.

Recommended path: answer founder questions, revise internally, update subprocessors/retention/payment facts, clean customer-facing text, then send the revised package to a qualified Ghanaian lawyer. The Privacy Policy can remain publicly visible as transparency material, but the signed School Service Agreement and DPA should not be executed until the must-fix items are addressed.
