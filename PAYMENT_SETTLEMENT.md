# Payment Settlement

## Current implementation

Paystack is initialized with the global environment keys:

- `PAYSTACK_SECRET_KEY`
- `PAYSTACK_PUBLIC_KEY`

With this configuration, Paystack settlement goes to the Paystack account that owns those global keys. The code does not currently configure per-school Paystack subaccounts.

## Required business decision

A human business owner or architect must confirm the intended settlement model before live collections continue:

1. Platform settlement: the platform receives funds and disburses to schools. This requires an internal platform float and school settlement ledger.
2. Per-school settlement: each school receives funds directly through its own Paystack account or subaccount. This requires per-school Paystack configuration.

Until this decision is approved, the current implementation must be treated as platform-key settlement only, with no assumption that funds settle directly to individual schools.

## Reference integrity

Payment references are generated as:

`PAY-{school_id}-{student_profile_id}-{nonce}`

Verification rejects references that do not match the authenticated student's school and student profile. The reference is also backed by Paystack metadata containing the school, student profile, user, and ledger IDs.
