# Fix: "Cannot read properties of undefined (reading 'map')" — GatewayConfiguration crash

## Root Cause
DRF global pagination (`PageNumberPagination`, `PAGE_SIZE: 50`) means list endpoints return `{ count, next, previous, results }`. The API client (`client.js`) returns the raw JSON body. Components calling `res.data` get `undefined` → crash on `.map()`.

## Steps
- [x] 1. Read all relevant files (GatewayConfiguration.jsx, client.js, gateway_views.py, gateway_models.py, urls.py, settings.py, sibling Payments pages)
- [x] 2. Fix `GatewayConfiguration.jsx` — normalize paginated response + defensive fallback
- [x] 3. Fix `OnlineTransactions.jsx` — `res.data` → `res.results || []`
- [x] 4. Fix `SettlementReports.jsx` — `res.data` → `res.results || []`
- [x] 5. Fix `WebhookLogs.jsx` — `res.data` → `res.results || []`
- [x] 6. Verify no other `res.data` list-usage remains in Payments folder

