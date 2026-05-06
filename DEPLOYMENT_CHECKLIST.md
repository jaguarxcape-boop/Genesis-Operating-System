# Render Deployment Checklist - May 6, 2026

## Code Changes ✓ (All Applied)

- [x] Fixed Database URI scheme in `Website_Portal/settings.py`
  - Added automatic `https://` → `libsql://` conversion
  - Lines 168-173
  
- [x] Updated `render.yaml` with correct configuration
  - Changed buildCommand to: `bash ./build.sh`
  - Added TURSO_CONNECTION_URL and TURSO_AUTH_TOKEN
  - Removed PostgreSQL/Redis database references
  
- [x] Created `Procfile` as backup configuration
  - Backup build/run commands for Render
  
- [x] Created comprehensive deployment guide
  - `RENDER_FIX_SUMMARY.md` with full troubleshooting

## Render Dashboard Configuration ⏳ (You Need To Do This)

### Quick Setup (Recommended)

**Choose ONE option:**

#### Option A: Recreate from render.yaml (Easiest)
1. Delete existing `genesis-os-engine` service
2. In Render: Create → Web Service → Public Git Repository
3. Select your repo and connect with `render.yaml`
4. Deploy

#### Option B: Update Existing Service (5 minutes)
1. Go to Services → genesis-os-engine → Settings
2. **Build & Deploy** tab:
   - Build Command: `bash ./build.sh`
   - Save
3. **Environment** tab:
   - Update TURSO_CONNECTION_URL: `libsql://...` (NOT `https://...`)
   - Add TURSO_AUTH_TOKEN: (from .env.prod)
   - Add DJANGO_ENV: `production`
   - Add DJANGO_DEBUG: `False`
   - Remove old DATABASE_URL if it exists
   - Save
4. Go to Deploys → Deploy latest commit

### Environment Variables to Set

```
TURSO_CONNECTION_URL=libsql://multitenantschooldatabase-jaguarxcape-boop.aws-eu-west-1.turso.io
TURSO_AUTH_TOKEN=eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9...
DJANGO_ENV=production
DJANGO_DEBUG=False
DJANGO_ALLOWED_HOSTS=genesis-os-engine.onrender.com,www.genesis-os-engine.onrender.com,.onrender.com
```

## After Deployment

### Verify Build Logs
Check Services → genesis-os-engine → Logs for:
- ✓ `Building Frontend...` 
- ✓ `npm install && npm run build` succeeds
- ✓ `Installing Backend Dependencies...`
- ✓ `Collecting Static Files...`
- ✓ `Running Migrations...`
- ✓ `Build Complete!`
- ✓ Gunicorn starts successfully

### Test Application
- [ ] Visit https://genesis-os-engine.onrender.com/
- [ ] Homepage loads (React frontend renders)
- [ ] No error messages in browser console
- [ ] No error messages in Render logs

## If Something Fails

### Error: "TemplateDoesNotExist: index.html"
- Ensure Build Command is: `bash ./build.sh`
- Check build logs for `npm run build` output
- Trigger "Clear cache & deploy" in Render

### Error: "unsupported uri scheme: https"
- Verify TURSO_CONNECTION_URL starts with `libsql://` NOT `https://`
- Verify TURSO_AUTH_TOKEN is set and not empty
- Redeploy to apply environment changes

### Error: Build fails with "npm not found"
- Render's Python runtime includes Node.js, should work
- Try recreating service from render.yaml

## Files Modified

| File | What Changed | Status |
|------|--------------|--------|
| Website_Portal/settings.py | URL normalization code | ✓ Done |
| Website_Portal/.env.prod | Added libsql comment | ✓ Done |
| render.yaml | Updated config | ✓ Done |
| Procfile | Created backup config | ✓ Done |
| build.sh | No changes needed | ✓ Verified |

## Timeline

- **Code changes**: ✓ Applied
- **Render config update**: ⏳ Your turn (5-10 min)
- **First deploy**: ⏳ Your turn
- **Verification**: ⏳ Your turn

---

**Questions?** See [RENDER_FIX_SUMMARY.md](RENDER_FIX_SUMMARY.md) for detailed troubleshooting.
