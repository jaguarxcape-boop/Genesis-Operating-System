# Turso Database Migration Guide - Genesis OS

## Overview

GenesisOS is migrating from SQLite (local) → Turso (distributed production) while maintaining a single-database multi-tenant architecture.

**Architecture Decision**: One database shared across all schools (row-level isolation via `school_id` FK + `TenantAwareManager`)
d
---

## Phase 1: Local Development (SQLite - Current State)

✅ **Status**: Working
- Local development uses `db.sqlite3`
- All Django ORM features work as-is
- No code changes required
- Perfect for testing multi-tenant logic locally

**To continue using local SQLite**:
```bash
python manage.py migrate
python manage.py runserver
```

---

## Phase 2: Production with Turso (HTTP API Approach)

Since Turso's Python SDK isn't available on PyPI, we'll use a **hybrid approach**:

### Option A: Use Turso CLI + Local Proxy (Recommended for now)

**Installation**:
1. Download Turso CLI: https://github.com/tursodatabase/turso-cli/releases
2. Create Turso account: https://turso.tech
3. Create database:
   ```bash
   turso db create st-francis-portal
   ```
4. Get connection token:
   ```bash
   turso db tokens create st-francis-portal
   ```

**Configure Django**:
In `.env`:
```
TURSO_CONNECTION_URL=libsql://st-francis-portal-yourusername.turso.io
TURSO_AUTH_TOKEN=your_token_here
```

**Run local proxy** (in separate terminal):
```bash
turso connect st-francis-portal --browser=false
```
This creates a local SQLite proxy on `127.0.0.1:8765`

**Update Django settings** (already done):
```python
TURSO_CONNECTION_URL = os.environ.get('TURSO_CONNECTION_URL')
TURSO_AUTH_TOKEN = os.environ.get('TURSO_AUTH_TOKEN')
```

---

### Option B: Direct HTTP API Integration (Advanced)

Create custom database backend at `Website_Portal/turso_backend.py`:

```python
import requests
from django.db.backends.sqlite3.base import DatabaseWrapper as SQLite3Wrapper

class TursoHTTPWrapper(SQLite3Wrapper):
    """
    Custom wrapper that routes SQL queries to Turso via HTTP API.
    Falls back to local SQLite for development.
    """
    
    def get_connection(self):
        # If Turso is configured, use HTTP API
        if hasattr(self.settings_dict, '_turso_config'):
            return TursoConnection(self.settings_dict._turso_config)
        # Otherwise use standard SQLite
        return super().get_connection()

class TursoConnection:
    """HTTP connection wrapper for Turso API."""
    
    def __init__(self, config):
        self.url = config['url']
        self.auth_token = config['auth_token']
        self.headers = {
            'Authorization': f'Bearer {self.auth_token}',
            'Content-Type': 'application/json',
        }
    
    def execute(self, sql, params=None):
        """Send SQL query to Turso HTTP API."""
        response = requests.post(
            f"{self.url}/v2/query",
            json={'sql': sql, 'args': params or []},
            headers=self.headers,
            timeout=20,
        )
        response.raise_for_status()
        return response.json()
    
    def close(self):
        pass
    
    def commit(self):
        pass
```

Then in `settings.py`:
```python
if TURSO_CONNECTION_URL:
    DATABASES = {
        'default': {
            'ENGINE': 'Website_Portal.turso_backend.TursoHTTPWrapper',
            'NAME': ':memory:',
            '_turso_config': {
                'url': TURSO_CONNECTION_URL,
                'auth_token': TURSO_AUTH_TOKEN,
            }
        }
    }
```

---

## Migration Steps

### Step 1: Export Local Database Schema
```bash
python manage.py dumpdata > schema_dump.json
python manage.py dumpdata > data_dump.json
```

### Step 2: Create Turso Database
```bash
turso db create genesis-os
turso db tokens create genesis-os
```

### Step 3: Run Migrations on Turso
```bash
# Via proxy:
python manage.py migrate

# Via HTTP API (if custom backend ready):
export TURSO_CONNECTION_URL=libsql://...
export TURSO_AUTH_TOKEN=...
python manage.py migrate
```

### Step 4: Import Data
```bash
python manage.py loaddata data_dump.json
```

### Step 5: Verify Data Integrity
```bash
# Check record counts
python manage.py shell
>>> from accounts.models import School
>>> School.objects.count()
>>> from students.models import StudentProfile
>>> StudentProfile.objects.count()
>>> from finance.models import Transaction
>>> Transaction.objects.count()
```

---

## Environment Variables

**Local Development** (`.env`):
```
DJANGO_ENV=development
DJANGO_DEBUG=True
SQLITE_NAME=db.sqlite3
# No Turso variables needed
```

**Production** (Render / Docker):
```
DJANGO_ENV=production
DJANGO_DEBUG=False
TURSO_CONNECTION_URL=libsql://genesis-os-yourusername.turso.io
TURSO_AUTH_TOKEN=your_super_secret_token
# OR use DATABASE_URL=postgresql://... for traditional PostgreSQL
```

---

## Finance Module Considerations

### Transaction Safety
- ✅ **Single DB**: All transactions (Invoice → Payment → Ledger updates) stay consistent
- ✅ **Turso**: Supports ACID compliance (SQLite-based)
- ✅ **No code changes needed**: Your `Transaction` model and `StudentLedgerAccount` work as-is

### Concurrent Payments
**Scenario**: Multiple students paying simultaneously
```
Local SQLite: Sequential processing (WAL mode handles this)
Turso:        HTTP API batches requests efficiently
```

**Risk mitigation** (if needed):
1. Use database transactions explicitly:
   ```python
   from django.db import transaction
   
   @transaction.atomic
   def process_payment(student_id, amount):
       ledger = StudentLedgerAccount.objects.select_for_update().get(...)
       transaction.objects.create(...)
   ```

2. Turso handles row-level locking automatically

---

## Performance Optimization

### Caching Strategy (Unchanged)
```python
# Already configured in settings.py
CACHES = {
    'default': {
        'BACKEND': 'django_redis.cache.RedisCache',
        'LOCATION': 'redis://127.0.0.1:6379/1',
    }
}
```

### Connection Pooling
**SQLite**: Managed automatically
**Turso HTTP API**: Each request is stateless (no pooling needed)

### Query Optimization
No changes to existing queries - Turso is SQLite-compatible:
```python
# All of these work unchanged:
StudentProfile.objects.select_related('school', 'user').filter(...)
Transaction.objects.filter(school=school).values('term').annotate(...)
GradeResult.objects.select_for_update().filter(...)
```

---

## Rollback Plan

If you need to rollback from Turso to PostgreSQL:

1. **Backup Turso data**:
   ```bash
   turso db shell st-francis-portal < backup.sql
   ```

2. **Import to PostgreSQL**:
   ```bash
   psql -U user -d db < backup.sql
   ```

3. **Update `.env`**:
   ```
   DATABASE_URL=postgresql://user:pass@host:5432/db
   # Remove TURSO_* variables
   ```

4. **Django detects PostgreSQL automatically** (via `dj-database-url`)

---

## Recommended Timeline

| Phase | Timeline | Action |
|-------|----------|--------|
| 1 | Now | Keep local SQLite (no changes) |
| 2 | Week 1 | Set up Turso CLI + create DB |
| 3 | Week 1-2 | Test with local proxy |
| 4 | Week 2-3 | Deploy to production with Turso |
| 5 | Week 3+ | Monitor performance, optimize as needed |

---

## Troubleshooting

### "401 Unauthorized" Errors
- ✅ Check `TURSO_AUTH_TOKEN` in `.env`
- ✅ Verify token is valid: `turso db tokens list`
- ✅ Create new token if expired

### "Connection refused" (Local Proxy)
- ✅ Ensure `turso connect` is running in background
- ✅ Check port: Should be `127.0.0.1:8765` by default

### "Foreign key constraint failed"
- ✅ Ensure all migrations ran in correct order
- ✅ Check `migrations/` folder for pending migrations
- ✅ Run: `python manage.py showmigrations --plan`

### Slow Queries
- ✅ Enable Django query logging:
  ```python
  LOGGING = {
      'handlers': {
          'console': {'class': 'logging.StreamHandler'},
      },
      'loggers': {
          'django.db.backends': {
              'handlers': ['console'],
              'level': 'DEBUG',
          },
      },
  }
  ```
- ✅ Look for `N+1` query patterns
- ✅ Add `.select_related()` / `.prefetch_related()`

---

## Costs

**Turso Pricing** (as of 2026):
- Free Tier: 9GB storage, unlimited reads/writes
- Paid: $0.25/GB storage, $0.25/million reads

**St. Francis Portal Estimate**:
- ~50 MB schema (students, grades, finance data)
- ~2 GB in Year 1 (transaction history + media thumbnails)
- **Estimated cost**: $0-10/month (free tier likely sufficient)

---

## Next Steps

1. ✅ Update `settings.py` (DONE)
2. ⏳ Create Turso account & database
3. ⏳ Generate auth token
4. ⏳ Test with local proxy
5. ⏳ Run migrations on Turso
6. ⏳ Deploy to production

Ready to proceed? Let me know which option you prefer (A: Proxy, B: HTTP API, or C: Continue with PostgreSQL).
