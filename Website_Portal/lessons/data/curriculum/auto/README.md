# Drop-in folder for curriculum sets (auto-seeded, no manifest edit needed).

How to add Basic 5 Maths (or any new level/subject):

1. Drop `<name>.curriculum.json` here — it MUST declare "subject" + "level"
   at the top, e.g. {"subject": "Mathematics", "level": "Basic 5", ...}.
2. Optionally drop the same-basename `<name>.content.json` with learner notes
   keyed by indicator code. Missing = taxonomy-only seed (notes show as
   "missing" until added; the engine refuses to fake them).

## Local development (no build.sh — run the command directly)

`build.sh` is Render-only. Locally your DB is SQLite
(`Website_Portal/db.sqlite3`) and you just call the seeder yourself:

```powershell
cd Website_Portal
# Check first — validates and reports, writes nothing:
..\env\Scripts\python.exe manage.py seed_curriculum --auto --dry-run
# Then write:
..\env\Scripts\python.exe manage.py seed_curriculum --auto
```

While iterating on one file, filter so you don't re-seed everything:

```powershell
..\env\Scripts\python.exe manage.py seed_curriculum --auto --level "Basic 5" --subject Mathematics
..\env\Scripts\python.exe manage.py seed_curriculum --auto --level "Basic 5" --subject Mathematics --skip-content
```

No `.env` flag needed locally, no commenting/uncommenting — you run it only
when you have a new/changed file. (If you DO run `build.sh` locally for some
reason, `export SEED_CURRICULUM=true` first or the block skips.)

## Staging / prod (Render build.sh)

`build.sh` seeds when `SEED_CURRICULUM=true` — set `"true"` on the staging
Render service, `"false"` on prod (flip prod to `"true"` for the single
deploy that releases a new subject/level, then flip back).

Seeding is idempotent (update_or_create, never deletes). Empty folder = no-op.
The canonical Science set lives in this same folder (`auto/`, which is the
single home for every taxonomy file) and is index-driven; this folder is for
new drops going forward.
