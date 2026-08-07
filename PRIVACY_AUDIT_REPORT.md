# Privacy Audit Report

## Executive Summary

The existing privacy policy was broadly aligned with the product’s intent, but it was not fully grounded in the current implementation. The codebase shows that Genesis OS processes a wide range of student, parent, staff, academic, finance, and security data through a multi-tenant school-management platform.

The updated policy now reflects the actual implementation more closely by:

- clarifying the role of the school as the primary controller for school data and Genesis OS as the service provider/processor
- covering student, guardian, staff, academic, finance, health/safety, file-upload, and security-log data
- describing the real browser storage and authentication mechanisms used by the app
- reflecting the actual third-party integrations used in the codebase
- avoiding unsupported claims about deletion automation and retention where the implementation is not fully explicit

## Verified Data Practices

### Identity and access data
Evidence in [Website_Portal/accounts/models.py](Website_Portal/accounts/models.py) shows that the system stores user account fields, role assignments, approval status, and related tenant-scoped user records.

### Student and guardian data
Evidence in [Website_Portal/students/models.py](Website_Portal/students/models.py) shows that the system stores student admission information, dates of birth, guardian contact information, addresses, documents, photos, medical-related fields, and enrollment history.

### Staff and employment data
Evidence in [Website_Portal/staff/models.py](Website_Portal/staff/models.py) shows that the system stores staff employment data, qualifications, contact details, emergency contacts, and bank/payment-channel information.

### Academic, attendance, and conduct data
Evidence in [Website_Portal/academics/models.py](Website_Portal/academics/models.py) shows that the system stores grades, remarks, attendance-related audit data, archives, and other academic records.

### Finance and payment data
Evidence in [Website_Portal/finance/gateway_views.py](Website_Portal/finance/gateway_views.py) and [Website_Portal/finance/gateway_models.py](Website_Portal/finance/gateway_models.py) shows that payment references, transaction status, settlement data, and ledger-related information are processed and stored.

### Security and monitoring data
Evidence in [Website_Portal/Website_Portal/settings.py](Website_Portal/Website_Portal/settings.py) confirms Sentry monitoring and related telemetry. Evidence in [PortalFrontEnd/src/store/authStore.js](PortalFrontEnd/src/store/authStore.js) and [PortalFrontEnd/src/api/auth/client.js](PortalFrontEnd/src/api/auth/client.js) shows session-based auth state and token handling in the browser.

### Communication and email data
Evidence in [Website_Portal/portal/services/messaging.py](Website_Portal/portal/services/messaging.py) shows that transactional emails are sent to users and guardians through an external messaging provider.

## Major Gaps in the Prior Policy

The earlier policy was directionally correct, but several points were too broad, too definitive, or not fully supported by the codebase:

- It overstated the clarity of deletion and retention automation without direct implementation evidence.
- It described browser storage in a way that did not precisely match the app’s current session-storage pattern.
- It did not clearly distinguish between school-controlled data processing and Genesis OS service-provider processing.
- It could be more explicit about the fact that health/safety data is a restricted category handled in limited circumstances.
- It should be explicit that the app uses a tenant-based system with school-level data isolation.

## Third-Party and Processor Considerations

The implementation evidence points to integrations for:

- payment processing
- transactional email delivery
- error monitoring
- cloud media storage
- hosting and database services

The updated policy reflects these as service providers and processors without over-committing to a fixed provider list in every deployment.

## Recommended Product and Governance Follow-Ups

1. Ensure the public privacy notice and the school-specific onboarding materials are aligned.
2. Confirm whether the school or Genesis OS should be listed as the named contact point for data subject requests.
3. Add a documented data retention schedule and deletion workflow for each major data category.
4. Review whether any special-category data should be collected only with clearly documented school-level approval and consent processes.
5. Keep the privacy policy updated whenever new integrations, data categories, or storage mechanisms are introduced.

## Deliverables

- Updated privacy policy: [PRIVACY_POLICY.md](PRIVACY_POLICY.md)
- Audit notes: [PRIVACY_AUDIT_REPORT.md](PRIVACY_AUDIT_REPORT.md)
