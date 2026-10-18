# Grouped curriculum corpus: department / subject / level.

Layout: `<department>/<subject>/<level>.curriculum.json` with the optional
`<level>.content.json` (learner notes keyed by indicator code) beside it.

```text
curriculum/
  catalog.json                 # departments, levels, subjects, level_aliases
  index.json                   # every released set (department + file paths)
  upper-primary/
    creative-arts/basic-4.curriculum.json, basic-5.*, basic-6.*
    english-language/basic-5.curriculum.json
    mathematics/basic-4.curriculum.json, basic-5.curriculum.json
    science/basic-5.curriculum.json + basic-5.content.json
  jhs/
    english-language/basic-7|8|9.curriculum.json
    integrated-science/basic-seven|eight|nine.curriculum.json
    career-technology/basic-7|8|9 + jhs-1|2|3
    religious-and-moral-education/jhs-1|2|3
    social-studies/jhs-1, jhs-3
  auto/
    README.md + reference PDFs only (legacy flat inbox, now empty of JSON)
```

- `catalog.json` maps folder slugs to department codes, the levels each
  department owns, canonical subject names/codes/aliases, and `level_aliases`
  that collapse file spellings onto the platform class name
  (`Basic 7`, `JHS1 (B7)`, `BASIC YEAR 9` → `JHS 1` … `JHS 3`).
- `index.json` lists every released set with its department; both file paths
  are relative to this folder and `level` is always canonical.
- `auto/` is the legacy flat inbox; it still seeds, but new sets go in folders.
- `seed_curriculum --auto [--department X] [--subject Y] [--level Z]`
  discovers, validates placement (a JHS 1 file under `upper-primary/` is
  refused), then seeds idempotently; `--dry-run` validates and reports only.

Known data gaps: `jhs/social-studies` has no JHS 2 taxonomy, and
`jhs/career-technology` carries two overlapping files per JHS level
(`basic-7` and `jhs-1`), which seed into the same subject+level.
