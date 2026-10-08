# Legacy Curriculum Inbox (`auto/`)

This directory is the legacy flat drop-in folder for curriculum files.

## Modern Layout
Curriculum files are now organized by department and subject under:
```text
lessons/data/curriculum/<department>/<subject>/<level>.curriculum.json
```

For example:
- `upper-primary/english-language/basic-5.curriculum.json`
- `upper-primary/science/basic-5.curriculum.json`
- `jhs/english-language/basic-7.curriculum.json`

## Auto-Discovery Command
Files placed either in the canonical hierarchy or in this folder can still be scanned and seeded automatically using:

```bash
python manage.py seed_curriculum --auto
```

For full details on catalog definitions, `index.json` registration, and available seeding options, see the main documentation in `lessons/data/curriculum/README.md`.
