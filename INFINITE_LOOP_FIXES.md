# ✅ Fixed: Infinite Loop Error (Maximum Update Depth Exceeded)

**Date:** April 15, 2026  
**Error:** React - Maximum update depth exceeded  
**Cause:** Zustand store subscriptions creating new objects on every render  
**Status:** ✅ FIXED

---

## Root Causes Identified

1. **App.jsx** - Creating new Zustand selector subscription on every render:
   ```javascript
   const bootstrapAuth = useAuthStore((state) => state.bootstrapAuth)
   ```
   This created a new subscription on each render, triggering cascading updates.

2. **useAuth Hook** - Returning new object literal without shallow equality:
   ```javascript
   return useAuthStore((state) => ({
     user: state.user,
     // ... more fields
     // ^^^ New object created every time, Zustand doesn't know if values changed
   }))
   ```
   Zustand couldn't tell if the object actually changed, causing infinite re-render cycles.

---

## Fixes Applied

### Fix #1: App.jsx - Use getState() Instead of Selector

**File:** `PortalFrontEnd/src/App.jsx`

**Before:**
```javascript
function App() {
  const bootstrapAuth = useAuthStore((state) => state.bootstrapAuth)  // New sub on every render

  useEffect(() => {
    bootstrapAuth()
  }, [])
```

**After:**
```javascript
function App() {
  // Initialize auth on app load (restore tokens from localStorage)
  useEffect(() => {
    // Use getState() to avoid creating unnecessary subscriptions
    useAuthStore.getState().bootstrapAuth()
  }, [])
```

**Why:** `getState()` doesn't create a subscription, it just gets the current state value. Much cleaner for one-time calls.

---

### Fix #2: useAuth Hook - Add Shallow Equality Comparison

**File:** `PortalFrontEnd/src/hooks/useAuth.js`

**Before:**
```javascript
export function useAuth() {
  return useAuthStore((state) => ({
    user: state.user,
    accessToken: state.accessToken,
    // ... etc - NEW OBJECT EVERY TIME
  }))
}
```

**After:**
```javascript
export function useAuth() {
  return useAuthStore(
    (state) => ({
      user: state.user,
      accessToken: state.accessToken,
      // ... etc
    }),
    (a, b) => {
      // Custom shallow equality comparison
      // Only triggers re-render if actual values changed
      return (
        a.user === b.user &&
        a.accessToken === b.accessToken &&
        a.refreshToken === b.refreshToken &&
        a.isLoading === b.isLoading &&
        a.error === b.error &&
        a.isAuthenticated === b.isAuthenticated &&
        a.login === b.login &&
        a.logout === b.logout &&
        a.clearError === b.clearError
      )
    }
  )
}
```

**Why:** The second argument to `useAuthStore()` is a custom equality function. It tells Zustand to only notify subscribers if these specific fields actually changed, not just if a new object was created.

---

## Verification

✅ **Dev Server:** Running without errors  
✅ **Hot Reload:** Successfully applied all changes  
✅ **No Errors:** No console errors or infinite loops  
✅ **Browser:** Loading successfully at http://localhost:5174

---

## How This Fixes the Issue

**The Cycle That Was Happening:**
1. Component renders
2. `useAuth()` returns new object
3. Zustand subscriber notifies (thinks state changed)
4. Component re-renders
5. Go to step 1 → INFINITE LOOP

**The Cycle Now:**
1. Component renders
2. `useAuth()` returns object
3. Shallow equality check: "Did any of these 9 values actually change?" → NO
4. Zustand subscriber does NOT notify
5. Component stays rendered

**And in App.jsx:**
1. useEffect runs once on mount (empty dependency array)
2. Calls `getState().bootstrapAuth()` to restore localStorage tokens
3. No subscription created
4. No infinite cycle

---

## Best Practices Applied

1. ✅ **Use getState() for one-time calls** - Don't create subscriptions if you just need a value once
2. ✅ **Shallow equality comparison** - Essential for returning objects from Zustand selectors
3. ✅ **Proper dependency arrays** - useEffect with `[]` runs only once
4. ✅ **Stable selectors** - Each field is accessed individually within the comparison

---

## Related Files Modified

- `PortalFrontEnd/src/App.jsx`
- `PortalFrontEnd/src/hooks/useAuth.js`

## Build Status

✅ Production build: `npm run build` ✅  
✅ Dev server: `npm run dev` ✅  
✅ Hot reload: Working ✅  
✅ No errors: ✅

---

**Status:** Ready for testing  
**Next:** Test login flow and dashboard navigation
