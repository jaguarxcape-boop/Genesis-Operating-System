# TODO: Django-style `next` Redirect Authentication Flow

## Objective
Whenever an unauthenticated user attempts to access any protected page, remember the page they requested (`/login?next=<encoded>`), and restore it after successful login. Fall back to the existing dashboard/workspace resolver when no `next` exists.

## Steps
- [x] Create `PortalFrontEnd/src/utils/authRedirect.js` (sanitize/build/current-path helpers)
- [x] Edit `PortalFrontEnd/src/components/Layout/ProtectedRoute.jsx` (capture pathname + search + hash, redirect with `next` + router state)
- [x] Edit `PortalFrontEnd/src/pages/Auth/Login.jsx` (restore `next` / router-state after login; preserve `next` on subdomain mismatch)
- [x] Edit `PortalFrontEnd/src/store/authStore.js` (preserve requested page on session expiry via `?expired=true&next=...`)
- [ ] Verify build/lint in `PortalFrontEnd/`

## Acceptance Criteria
- [ ] Visiting any protected URL while unauthenticated redirects to `/login?next=<requested_url>`
- [ ] After successful login, the user returns to the originally requested page
- [ ] Query parameters are preserved
- [ ] Deep links are preserved
- [ ] Invalid or external `next` values are rejected
- [ ] When no `next` exists, existing dashboard/workspace routing is used
- [ ] Login page removed from browser history after authentication (`replace: true`)
- [ ] Existing RBAC / permission / workspace resolver logic unchanged

