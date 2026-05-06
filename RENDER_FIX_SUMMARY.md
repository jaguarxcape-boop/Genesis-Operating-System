# Render Deployment Fix - Turso Database Connection Error

## Problem
The Django application on Render was failing with:
```
ValueError: unsupported uri scheme: https
```

This error occurred because the `TURSO_CONNECTION_URL` environment variable was set to use `https://` scheme instead of the required `libsql://` scheme.

**Error Details:**
- The libsql client (used by django-libsql) only supports `libsql://` and `libsql+wss://` URI schemes
- When an `https://` URL was passed, the library couldn't recognize the scheme
- This happened during database connection initialization in the middleware

## Root Cause
The environment variable in Render was incorrectly set to:
```
https://multitenantschooldatabase-jaguarxcape-boop.aws-eu-west-1.turso.io
```

Instead of the correct format:
```
libsql://multitenantschooldatabase-jaguarxcape-boop.aws-eu-west-1.turso.io
```

## Solution Implemented

### 1. Code Fix (Defensive Programming)
**File:** `Website_Portal/Website_Portal/settings.py` (lines 168-173)

Added automatic URL scheme normalization to handle both old and new format URLs:
```python
# Normalize Turso URL: convert https:// to libsql:// if needed
if TURSO_CONNECTION_URL:
    if TURSO_CONNECTION_URL.startswith("https://"):
        TURSO_CONNECTION_URL = TURSO_CONNECTION_URL.replace("https://", "libsql://", 1)
    elif TURSO_CONNECTION_URL.startswith("http://"):
        TURSO_CONNECTION_URL = TURSO_CONNECTION_URL.replace("http://", "libsql://", 1)
```

This ensures:
- Existing `https://` URLs are automatically corrected
- New deployments with correct `libsql://` URLs work immediately
- The code is resilient to environment variable format mistakes

### 2. Documentation Update
**File:** `Website_Portal/.env.prod` (line 21)

Added clear documentation comment:
```
# IMPORTANT: Must use libsql:// scheme, NOT https://
```

## Action Required on Render Dashboard

⚠️ **CRITICAL:** You must update the environment variable in Render:

1. Navigate to your Render Dashboard
2. Go to: **Services** → **genesis-os-engine** → **Environment**
3. Find the `TURSO_CONNECTION_URL` variable
4. Change the value from:
   ```
   https://multitenantschooldatabase-jaguarxcape-boop.aws-eu-west-1.turso.io
   ```
   To:
   ```
   libsql://multitenantschooldatabase-jaguarxcape-boop.aws-eu-west-1.turso.io
   ```
5. Click **Save**
6. Go to **Deploys** and click **Deploy latest commit** to restart with the corrected environment variable

## Verification

After deployment, you should see:
- The application loads successfully at `https://genesis-os-engine.onrender.com/`
- No "ValueError: unsupported uri scheme" errors in logs
- Database queries execute normally
- The TenantMiddleware successfully queries the School model

## Technical Background

**libsql** is the TypeScript/JavaScript SQLite client library, and **django-libsql** is the Django backend driver for Turso's managed SQLite database. It requires:
- Connection URLs to start with `libsql://` for standard connections
- Connection URLs to start with `libsql+wss://` for WebSocket connections over SSL
- Authentication tokens to be passed either in the URL or in options

The `https://` scheme is incorrect for libsql and causes the URI parser to reject the connection.

## Files Modified
- `Website_Portal/Website_Portal/settings.py` - Added URL scheme normalization (lines 168-173)
- `Website_Portal/.env.prod` - Added documentation comment

## Testing Locally
If you want to verify the fix works locally before deploying:
```bash
cd Website_Portal
# Set the environment variable (if not in .env)
export TURSO_CONNECTION_URL="libsql://multitenantschooldatabase-jaguarxcape-boop.aws-eu-west-1.turso.io"
export TURSO_AUTH_TOKEN="your_token_here"

# Run the development server
python manage.py runserver
```

The fix has been applied to the codebase and is ready for Render deployment once you update the environment variable.
