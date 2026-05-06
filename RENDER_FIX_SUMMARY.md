# Render Deployment - Complete Fix Guide (May 6, 2026)

This guide covers two critical deployment issues encountered on Render and their complete solutions.

## Issues Encountered

1. **ValueError: unsupported uri scheme: https** - Database connection failed
2. **TemplateDoesNotExist: index.html** - Frontend not built

---

## Issue #1: Database URI Scheme Error ✓

### The Error
```
ValueError: unsupported uri scheme: https
```

### Root Cause
The `TURSO_CONNECTION_URL` was incorrectly set to `https://...` instead of `libsql://...`
- libsql client only accepts `libsql://` or `libsql+wss://` schemes
- The `https://` scheme was being rejected by the URI parser

### Solution Applied

**File:** `Website_Portal/Website_Portal/settings.py` (lines 168-173)

Added defensive URL scheme normalization:
```python
# Normalize Turso URL: convert https:// to libsql:// if needed
if TURSO_CONNECTION_URL:
    if TURSO_CONNECTION_URL.startswith("https://"):
        TURSO_CONNECTION_URL = TURSO_CONNECTION_URL.replace("https://", "libsql://", 1)
    elif TURSO_CONNECTION_URL.startswith("http://"):
        TURSO_CONNECTION_URL = TURSO_CONNECTION_URL.replace("http://", "libsql://", 1)
```

**File:** `Website_Portal/.env.prod` (line 21)

Added documentation:
```
# IMPORTANT: Must use libsql:// scheme, NOT https://
```

### Required Render Action
Update the environment variable in Render Dashboard:
1. **Go to:** Services → genesis-os-engine → Environment
2. **Update:** TURSO_CONNECTION_URL
   - FROM: `https://multitenantschooldatabase-jaguarxcape-boop.aws-eu-west-1.turso.io`
   - TO: `libsql://multitenantschooldatabase-jaguarxcape-boop.aws-eu-west-1.turso.io`

---

## Issue #2: Frontend Template Not Found ✓

### The Error
```
TemplateDoesNotExist: index.html
```

### Root Cause
The custom `render.yaml` wasn't being used by Render's build system:
- Render defaulted to `pip install -r requirements.txt` only
- The frontend (npm build) never executed
- `PortalFrontEnd/dist/index.html` didn't exist on the server
- Django tried to render the missing template

### Solution Applied

**File:** `render.yaml` (Updated)

Updated with correct configuration:
```yaml
buildCommand: bash ./build.sh  # Explicitly build frontend + backend
startCommand: cd Website_Portal && python manage.py migrate && gunicorn Website_Portal.wsgi:application
envVars:
  # Turso Database
  - key: TURSO_CONNECTION_URL
    value: libsql://multitenantschooldatabase-jaguarxcape-boop.aws-eu-west-1.turso.io
  - key: TURSO_AUTH_TOKEN
    value: <your_token>
  # Removed old PostgreSQL references
  # Removed Redis service references
```

**File:** `Procfile` (Created)

Added Procfile as backup configuration:
```
release: bash ./build.sh
web: cd Website_Portal && gunicorn Website_Portal.wsgi:application
```

**File:** `build.sh` (Already Correct)

The build script already handles everything needed:
1. Builds React frontend (`npm install && npm run build`)
2. Installs Python dependencies (`pip install -r requirements.txt`)
3. Collects static files including React dist
4. Runs database migrations

### Required Render Actions

**Choose ONE of these options:**

#### Option A: Recreate Service from render.yaml (Recommended)
1. Delete the current `genesis-os-engine` service from Render dashboard
2. In Render Dashboard: Create → Web Service → Public Git Repository
3. Select your GitHub repository
4. Choose "Connect with render.yaml" (or point to the yaml file)
5. Deploy

#### Option B: Update Existing Service Manually
1. Go to: Services → genesis-os-engine → Settings
2. Update Build & Deploy:
   - Build Command: `bash ./build.sh`
   - Runtime: Python 3.12
3. Go to Environment and update:
   ```
   TURSO_CONNECTION_URL=libsql://multitenantschooldatabase-jaguarxcape-boop.aws-eu-west-1.turso.io
   TURSO_AUTH_TOKEN=<token from .env.prod>
   DJANGO_ENV=production
   DJANGO_DEBUG=False
   DJANGO_ALLOWED_HOSTS=genesis-os-engine.onrender.com,www.genesis-os-engine.onrender.com,.onrender.com
   ```
4. Remove any old PostgreSQL/Redis references
5. Save and redeploy

---

## Deployment Verification Checklist

After deployment, monitor the build logs for these steps:

- ✓ **Build Phase:**
  - `Building Frontend...` - npm install and npm run build execute
  - `Installing Backend Dependencies...` - pip install completes
  - `Collecting Static Files...` - PortalFrontEnd/dist included in staticfiles
  - `Running Migrations...` - Database tables created
  - `Build Complete!`

- ✓ **Runtime Phase:**
  - Application starts successfully
  - `genesis-os-engine.onrender.com` loads without errors
  - Homepage renders correctly (React frontend loads)

- ✓ **No Errors:**
  - No "ValueError: unsupported uri scheme" messages
  - No "TemplateDoesNotExist" errors
  - Database queries work properly
  - Check logs at: Services → genesis-os-engine → Logs

---

## Files Modified

| File | Change | Purpose |
|------|--------|---------|
| `render.yaml` | Complete update | Corrected build command and Turso config |
| `Procfile` | Created | Backup build/run configuration |
| `Website_Portal/settings.py` | Lines 168-173 added | URL scheme normalization |
| `Website_Portal/.env.prod` | Line 21 updated | Documentation comment |
| `build.sh` | No changes | Already correct |

---

## Environment Variables Reference

### Required for Production
```
DJANGO_ENV=production
DJANGO_DEBUG=False
DJANGO_SECRET_KEY=<generated by Render>
DJANGO_ALLOWED_HOSTS=genesis-os-engine.onrender.com,www.genesis-os-engine.onrender.com,.onrender.com
```

### Database (Turso)
```
TURSO_CONNECTION_URL=libsql://multitenantschooldatabase-jaguarxcape-boop.aws-eu-west-1.turso.io
TURSO_AUTH_TOKEN=<your_token>
```

### External Services (Optional)
```
CLOUDINARY_CLOUD_NAME=dkmx6obzo
CLOUDINARY_API_KEY=654867791413156
CLOUDINARY_API_SECRET=<secret>
PAYSTACK_PUBLIC_KEY=<key>
PAYSTACK_SECRET_KEY=<key>
BREVO_API_KEY=<key>
```

---

## Local Testing

To verify the fixes work locally:

```bash
# Set environment variables
export TURSO_CONNECTION_URL="libsql://multitenantschooldatabase-jaguarxcape-boop.aws-eu-west-1.turso.io"
export TURSO_AUTH_TOKEN="<token>"
export DJANGO_ENV="development"

# Run development server
cd Website_Portal
python manage.py runserver

# Visit http://localhost:8000
```

---

## Technical Details

### Build Process Flow
1. Render detects code push or manual deploy
2. Executes `bash ./build.sh`:
   - Builds React (creates dist/ folder)
   - Installs Python dependencies
   - Runs collectstatic (copies React dist to staticfiles/)
   - Runs migrations (creates database)
3. Starts gunicorn with Django app
4. Django serves static files + React frontend

### URL Routing
- All requests to `/` and undefined routes match Django's catch-all regex
- Django renders `index.html` template from `PortalFrontEnd/dist/`
- React takes over client-side routing
- API requests (`/api/*`) are handled by Django REST Framework

---

## Troubleshooting

### Still Getting "TemplateDoesNotExist"
- Check build logs to ensure `npm run build` executed successfully
- Verify `bash ./build.sh` is set as Build Command
- Ensure STATIC_ROOT and template dirs point to correct paths
- Manually trigger redeploy in Render dashboard

### Still Getting "unsupported uri scheme" Error
- Verify TURSO_CONNECTION_URL starts with `libsql://` (not `https://`)
- Check TURSO_AUTH_TOKEN is set and valid
- Verify environment variables are saved in Render dashboard
- Redeploy to apply environment variable changes

### Frontend Not Updating
- Node.js build may be cached; trigger "Clear cache & deploy"
- Delete node_modules locally and rebuild: `cd PortalFrontEnd && npm install && npm run build`
- Check that dist/ folder has correct files

---

## Next Steps

1. ✓ Code changes applied to your repository
2. ⏳ Update Render Dashboard configuration (choose Option A or B above)
3. ⏳ Trigger deployment (git push or manual redeploy)
4. ⏳ Monitor build logs for successful completion
5. ✓ Verify application works at https://genesis-os-engine.onrender.com/

