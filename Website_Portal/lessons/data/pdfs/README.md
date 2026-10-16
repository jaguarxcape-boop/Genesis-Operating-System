# Legacy flat inbox (kept for backward compatibility).

New curriculum sets go in the grouped corpus, not here:

```text
lessons/data/curriculum/<department>/<subject>/<level>.curriculum.json
```

e.g. `upper-primary/science/basic-5.curriculum.json` with
`upper-primary/science/basic-5.content.json` beside it. After the migration this
folder holds only reference material (`*.pdf`); any `*.curriculum.json` still
dropped here is discovered and seeded as before, with a warning-free legacy
fallback.

Each taxonomy file MUST declare "subject" + "level" at the top, e.g.
{"subject": "Mathematics", "level": "Basic 5", ...}. Folder placement is
validated and the level is canonicalized through `catalog.json`
(`JHS1 (B7)` → `JHS 1`, `Basic 7` → `JHS 1`), so a JHS class never lands under
`upper-primary/`.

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
..\env\Scripts\python.exe manage.py seed_curriculum --auto --department UPPER_PRIMARY
..\env\Scripts\python.exe manage.py seed_curriculum --auto --department jhs --subject science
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
The canonical sets live grouped (`upper-primary/science/basic-5.*`) and the
index carries the department per set; `catalog.json` maps folder slugs to
department codes, levels, and subject aliases.
