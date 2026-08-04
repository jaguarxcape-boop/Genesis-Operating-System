"""
Genesis OS — Finance Platform
==============================
Phase 0: Finance Foundation

This package is the root of the Genesis OS Finance Platform.
It is intentionally kept minimal at this stage — it registers the Django app
and serves as the namespace anchor for all future finance bounded contexts.

Future sub-packages that will live here:
  finance/                      ← This package (app registration, shared infra)
  finance/billing/              ← Phase 2: Billing Engine
  finance/payments/             ← Phase 3: Payment Engine
  finance/reporting/            ← Phase 10: Reporting Engine
  finance/approvals/            ← Phase 7: Approval & Workflow Engine
  finance/audit/                ← Phase 8: Audit Engine
"""
