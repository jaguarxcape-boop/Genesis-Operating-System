# Genesis OS Subprocessors and Third-Party Services

Pre-lawyer review draft based on current founder instructions. This schedule should be reviewed and kept current before it is shared with schools as a final customer-facing document.

Genesis OS is operated by Blue Orbit Solutions Limited. Genesis OS uses third-party services to host, store, email, monitor, and support the platform. These providers may process personal data only as needed to provide their services to Genesis OS.

## Launch Subprocessors

| Provider | Service role | Likely data categories | Notes to confirm before signature |
|---|---|---|---|
| Render | Application hosting and runtime infrastructure | Application traffic, account data processed by the app, logs, technical metadata | Confirm production region, backup/log retention, and contract terms. |
| Neon | Cloud PostgreSQL database | School records, account data, student records, staff records, finance records, audit records, application data | Confirm production region, backup retention, encryption configuration, and contract terms. |
| Cloudinary | Media and file storage | Uploaded images, documents, profile photos, student/staff media, metadata | Confirm cloud name/account region, upload access controls, retention/deletion behavior, and contract terms. |
| Brevo | Transactional email | Names, email addresses, account notices, password-reset emails, payment receipts, notification metadata | Confirm sender domains, processing region, retention, and contract terms. |
| Paystack | Payment links, payment processing workflow, payment verification | Payment references, payer identifiers, transaction statuses, fee/invoice references, receipt data | Genesis OS says it does not hold, pool, control, or settle school fee funds unless separately agreed. Confirm exact payment flow. |
| Sentry | Error monitoring and diagnostics | Error events, device/browser data, technical logs, user/account identifiers where configured | Confirm production PII settings, replay settings, sampling, retention, and data scrubbing configuration. |

## Change Notice

Genesis OS should provide reasonable notice before adding or replacing a material subprocessor where the change is likely to materially affect School Data. The final customer-signing version should specify the notice period, objection process, and where notices will be published.

## Processing Locations

Processing locations depend on the configured regions and service terms of the providers above. Before signature, Genesis OS should confirm production regions for Render, Neon, Cloudinary, Brevo, Paystack, and Sentry and update this schedule.

## Payment Provider Clarification

Genesis OS may support school fee payment links or payment integrations through Paystack. Unless expressly agreed otherwise, Genesis OS does not hold, pool, control, or settle school fee funds on behalf of the School. Payment processing is handled by Paystack and/or the relevant payment method provider.

## Operational Review Items

Before first customer signature, confirm and document:

- production hosting region
- production database region
- Cloudinary storage configuration
- Brevo sender account and retention settings
- Paystack merchant/payment flow
- Sentry PII, replay, retention, and sampling settings
- whether any SMS, analytics, support-chat, or file-scanning providers are also used
