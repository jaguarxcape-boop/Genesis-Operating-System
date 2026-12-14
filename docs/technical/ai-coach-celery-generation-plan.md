# AI Coach Celery Question Generation Plan

**Status:** Proposed; not approved for implementation  
**Prepared:** 2026-12-02  
**Scope:** Asynchronous generation and progressive delivery for the public AI Coach question generator

This document records the proposed implementation plan only. No Celery integration, queue, API, database, frontend, or deployment changes are included.

## 1. Goal and expected outcome

Move long AI question-generation work out of Django web requests and deliver validated questions to the learner as chunks become available. A background queue should protect web capacity and allow work to continue if the browser navigates away or temporarily disconnects.

Celery does not by itself make a provider call faster or guarantee a lower total generation time. Chunking can add prompt and request overhead. The intended improvements are:

- Return promptly from the web request instead of occupying a Gunicorn thread for the full generation.
- Show the first validated questions before the whole batch is complete.
- Persist progress and completed chunks so the job can recover from worker or browser interruptions.
- Bound retries, provider usage, and generation cost.

## 2. Current implementation and constraints

- [`views.py`](../../Website_Portal/ai_coach_questions/views.py) validates a public request, reserves the current system quota, calls the AI provider synchronously, validates/formats the result, and updates the generation record.
- [`models.py`](../../Website_Portal/ai_coach_questions/models.py) defines `PublicQuestionGeneration`. It records metrics and status but explicitly does not store generated question text.
- [`tasks.py`](../../Website_Portal/ai_coach_questions/tasks.py) is a placeholder documenting that Celery was removed.
- [`PublicQuestionGenerator.jsx`](../../PortalFrontEnd/src/pages/Learn/PublicQuestionGenerator.jsx) currently awaits one response containing the full batch, then saves it to browser IndexedDB.
- [`ai_service.py`](../../Website_Portal/portal/services/ai_service.py) owns provider calls. The subjective generation path requests up to 40,000 output tokens for a batch; its `budget_seconds` argument should not be treated as a strict end-to-end deadline.
- The backend requirements do not include Celery. Redis Python packages are present, but [`settings.py`](../../Website_Portal/Website_Portal/settings.py) uses database-backed caching; this does not establish that a Redis broker is provisioned.
- There are two process definitions to reconcile before deployment: the [root Procfile](../../Procfile) starts Gunicorn with one worker, two threads, and a 180-second timeout; [`Website_Portal/Procfile`](../../Website_Portal/Procfile) specifies a different web command.
- The default development database can be SQLite. Production worker and web processes must share the same durable database; queue reliability and concurrent updates should be verified against the production database engine.

## 3. Recommended architecture

1. The browser submits the existing generation inputs.
2. Django validates inputs and rate limits, reserves quota once, creates a generation job and dispatch/outbox record, and returns `202 Accepted` with a job ID and access credential.
3. A Celery worker consumes the question-generation queue and runs a reusable generation service. Large written-response requests are generated sequentially in chunks of 10 questions.
4. Each chunk is validated and persisted before it is reported as available.
5. The browser polls for job state and new chunks, appends them to the UI, and saves each chunk idempotently to IndexedDB.
6. The job ends as succeeded, partial, failed, or cancelled. Valid completed chunks remain usable if a later chunk fails.

The database is the source of truth for job state and user-visible results. Do not rely on the Celery result backend as the only record of progress or output.

## 4. Implementation phases

### Phase 0 — Confirm deployment and product limits

Before changing code:

- Identify which Procfile or platform-specific process definition is actually used in production.
- Confirm the managed Redis provider, TLS/network requirements, connection limits, and cost.
- Confirm the production database is shared by the web and worker processes.
- Agree on maximum job duration, active jobs per visitor, maximum queue wait, and retention for temporary question payloads.
- Start conservatively: chunk subjective batches larger than 10 into 10-question chunks; keep smaller subjective requests as one chunk. Keep multiple-choice requests synchronous only if timing data supports it; otherwise make them one-chunk jobs in the same async flow.
- Start with one dedicated worker at concurrency 1. Increase concurrency after observing provider rate limits, queue wait, and cost.

### Phase 1 — Celery and queue operations

- Add and pin Celery in backend dependencies.
- Configure Celery through environment settings, including a `CELERY_BROKER_URL`; use a provisioned Redis broker with secure transport where supported.
- Add a dedicated `question_generation` queue and worker process. Keep it separate from Gunicorn and unrelated background workloads.
- Use JSON serialization, bounded soft and hard task time limits, and explicit retry policy.
- Consider late acknowledgements and worker-loss redelivery only with idempotent task logic. Provider calls can be billed even if a worker fails before saving its response.
- Avoid making the Celery result backend authoritative; store application state in the database.
- Provide broker/worker health checks and an operational way to inspect queue depth and failed jobs.

### Phase 2 — Durable job and chunk records

Extend `PublicQuestionGeneration` with the fields needed for queued work: queued/started/completed timestamps, progress counts, current status, and a stable idempotency key. Add statuses for running, partial, and cancelled; decide whether the existing `pending` state will represent queued work or whether a separate queued state is needed.

Add a chunk model with:

- Unique `(generation, chunk_number)` identity.
- Requested count, status, attempt count, and timestamps.
- Validated question JSON, provider/model metadata, duration, and sanitized error details.
- Usage/token data where the provider exposes it.

Store a normalized snapshot of the request inputs needed to resume work, not the original HTTP request or raw provider response. The current model does not store question text, so this is a deliberate temporary-persistence change. Recommended starting retention: delete question payloads after 24 hours while retaining approved aggregate metrics. Make the retention policy configurable and implement a cleanup command or scheduled task.

Use an idempotency key to prevent browser/network retries from creating duplicate paid jobs. Create the job and an outbox/dispatch record atomically. Dispatch after commit and provide a recovery process for undispatched outbox records so a web-process failure cannot leave a job stuck forever.

### Phase 3 — Extract shared generation service and implement orchestration

Refactor the AI generation, validation, indicator mapping, and result formatting out of the large view into a service callable by both the existing synchronous path and Celery. Do not have a Celery task invoke a Django view.

For large subjective jobs:

- Process chunks sequentially so each prompt can receive stems from previously accepted chunks.
- Validate each chunk before persisting it as complete or exposing it to the browser.
- Detect repeated stems within the current job. Retry duplicate repair at most once; after that, retain valid questions and report a partial result rather than hiding or discarding them.
- Maintain stable numbering, requested/generated/delivered counts, indicator coverage, warnings, and marking/layout validation across chunk boundaries.
- Persist enough state to resume from the first incomplete chunk after worker redelivery.

Preserve the current per-generation usage ceiling. The current subjective token formula is for one provider call; it must be changed to allocate an aggregate output-token budget across chunks. In particular, do not apply the current minimum allowance independently to each chunk, since that could multiply the maximum spend. Retry and repair calls must also consume the same bounded job budget.

Keep system-quota reservation at the generation level, not per chunk or per retry. Release a reservation only when the job never reached a provider call; do not automatically refund provider work that may already have incurred cost.

### Phase 4 — Async API and progressive frontend

Add or evolve endpoints along these lines:

- `POST /public/generate/`: validate, reserve quota, create/dispatch job, return `202` with job ID, status, requested count, and access credential.
- `GET /public/generations/{id}/`: return status, progress, and chunks after an optional cursor.
- Optional `POST /public/generations/{id}/cancel/`: stop before the next provider call, preserve completed chunks, and mark the job cancelled or partial.

Protect anonymous job reads with an unguessable job-access token; a sequential database ID or visitor UUID alone is not authorization. For authenticated users, also enforce ownership. Use HTTPS and avoid logging access credentials.

Start with polling rather than SSE/WebSockets. Poll at a modest interval with backoff, stop on terminal status, and support resuming after navigation or refresh. Update the generation dialog to show truthful counts such as “20 of 40 ready”; do not show a fabricated time estimate or percentage.

Save each received chunk to IndexedDB using its stable chunk identity so polling or reconnects do not duplicate questions. A browser save failure should be surfaced and retriable without asking the worker to regenerate already completed chunks.

Deploy status/results support before switching the frontend. Use a feature flag or controlled rollout. Do not silently fall back to long synchronous generation when the broker is unavailable; return a clear service error and keep quota behavior explicit.

### Phase 5 — Tests and failure handling

Extend [`tests.py`](../../Website_Portal/ai_coach_questions/tests.py) to cover:

- Invalid requests do not enqueue work.
- Enqueueing returns promptly and creates one job.
- Duplicate task delivery does not duplicate saved chunks or quota reservation.
- A provider failure after one successful chunk returns usable partial results.
- Retries are bounded and apply only to transient errors.
- Invalid/duplicate output is handled according to the repair limit.
- Cross-visitor access to job results is rejected.
- Cursor polling returns only newly available chunks.
- Repeated frontend saves do not duplicate IndexedDB questions.
- Expired payloads and stale jobs are cleaned up.

Use fake provider calls for normal automated tests. Eager-mode Celery tests are useful for service behavior, but run an integration test against a real broker and shared database before production rollout.

### Phase 6 — Rollout and measurement

Enable the async flow first for large subjective requests. Monitor queue depth, oldest queued job, queue wait, time to first chunk, total duration, provider errors, retries, partial completion, token usage, and estimated cost. Existing generation duration telemetry can provide a baseline; add chunk-level and queue-wait measurements.

Roll out in stages, verify support and cost, then expand. Keep the synchronous path available behind an explicit rollback switch during migration, but do not use it as an automatic broker-failure fallback.

## 5. Acceptance criteria

- The submit endpoint returns a job response promptly and does not wait for provider generation.
- The first validated chunk is visible and locally saved before the full batch finishes.
- A 40-question written-response job can resume after worker redelivery without duplicating persisted chunks.
- A failure after successful chunks is clearly reported and leaves those questions usable.
- Duplicate checks and retries are bounded, and aggregate token/cost limits do not increase accidentally.
- Anonymous and authenticated result access is properly scoped.
- Queue outages, stale jobs, and provider failures are visible in logs/monitoring and to the user.
- Production-like tests verify broker, worker, database, and deployment process configuration.

## 6. Key trade-offs and known limitations

- Chunking is intended to improve time-to-first-results and web-worker availability, not to promise lower total latency.
- Repeating curriculum context and earlier stems increases input tokens; more calls and repairs can increase cost.
- Exactly-once provider execution cannot be guaranteed across a worker crash after a provider response but before persistence. Idempotent database writes prevent duplicate saved chunks, while provider-side spend may still occur; bounded retries and clear attempt tracking are required.
- Temporary server persistence improves recovery but changes the current “no question text in the generation record” model. Retention and access controls must be agreed before implementation.
- Celery and Redis add deployment and operational responsibility. The worker should be independently scalable and observable rather than hidden inside the web process.
