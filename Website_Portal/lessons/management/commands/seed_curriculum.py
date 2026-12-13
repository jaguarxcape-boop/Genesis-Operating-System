You are extracting a Ghana curriculum PDF that I am authorized to reproduce into my curriculum platform. Use only the PDF I provide. Return one valid JSON taxonomy for the subject and level I specify.

VERBATIM EXTRACTION
- Transcribe curriculum wording exactly as printed, including learning outcomes, instructional context, content-standard descriptions, indicators, exemplars, assessment guidance, competencies, alerts, projects, and resources.
- Preserve the original wording, spelling, capitalization, punctuation, and codes. Do not paraphrase, simplify, correct, complete, or add content.
- You may remove PDF line-wraps that split a sentence, but do not change the sentence itself.
- Omit page headers or footers only when clearly unrelated to the curriculum.
- If text or a code is unreadable, do not guess. Put null in that field and record its JSON path and PDF page in the audit’s review_items.
- Keep source-reported totals separate from your own counts. Record discrepancies; do not silently reconcile them.
- Associate resources or examples with a sub-strand or indicator only when the PDF makes that relationship clear.

SUBJECT AND LEVEL
- Set subject, level, codes, framework, and source details from the PDF.
- Use the exact platform level I request, such as SHS 1, SHS 2, or SHS 3. If the PDF covers several levels, return one JSON object per requested level.
- Set subject_type to core or elective only when supported by the source or my instructions.
- For a shared SHS core subject, use "programme": null.
- For an SHS elective, use the exact programme name I specify. If that is unclear, record it as a review item rather than assuming.

OUTPUT
Return JSON only: no Markdown fences, commentary, or trailing commas. Use this structure and field names:

{
  "subject": "",
  "subject_code": "",
  "level": "",
  "level_code": "",
  "country": "Ghana",
  "subject_type": "",
  "programme": null,
  "curriculum_framework": "",
  "source": {
    "title": "",
    "publisher": "",
    "year": null,
    "reference": ""
  },
  "curriculum_context": {
    "scope": "",
    "vision": "",
    "approach": [],
    "assessment": {
      "approach": "",
      "depth_of_knowledge": []
    },
    "source_extraction_audit": {
      "reported_totals": {},
      "extracted_totals": {},
      "discrepancies": [],
      "page_map": [],
      "review_items": []
    }
  },
  "strands": [
    {
      "code": "",
      "name": "",
      "sub_strands": [
        {
          "code": "",
          "name": "",
          "learning_outcomes": [
            {
              "code": "",
              "description": "",
              "context": "",
              "core_competencies": []
            }
          ],
          "instructional_context": {
            "approach": "",
            "core_competencies": [],
            "inclusion_and_wellbeing": ""
          },
          "teaching_resources": [],
          "content_standards": [
            {
              "code": "",
              "description": "",
              "indicators": [
                {
                  "code": "",
                  "description": "",
                  "core_competencies": [],
                  "subject_specific_practices": [],
                  "exemplars": [],
                  "nb_alerts": [],
                  "projects": [],
                  "assessment": {}
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}

QUALITY CHECK BEFORE RESPONDING
1. Follow the hierarchy and code-to-text relationships shown in the PDF; do not infer relationships from similar-looking codes.
2. Count the extracted strands, sub-strands, outcomes, standards, and indicators. Compare with any totals stated by the source and document differences in the audit.
3. Add page_map entries linking each JSON path or curriculum section to its PDF page(s).
4. Check for missing pages, duplicate rows, unreadable text, and possible OCR errors. Flag uncertainties instead of repairing them.
5. Confirm that the result parses as valid JSON and that arrays, objects, strings, numbers, and nulls use the correct JSON types.You are extracting a Ghana curriculum PDF that I am authorized to reproduce into my curriculum platform. Use only the PDF I provide. Return one valid JSON taxonomy for the subject and level I specify.

VERBATIM EXTRACTION
- Transcribe curriculum wording exactly as printed, including learning outcomes, instructional context, content-standard descriptions, indicators, exemplars, assessment guidance, competencies, alerts, projects, and resources.
- Preserve the original wording, spelling, capitalization, punctuation, and codes. Do not paraphrase, simplify, correct, complete, or add content.
- You may remove PDF line-wraps that split a sentence, but do not change the sentence itself.
- Omit page headers or footers only when clearly unrelated to the curriculum.
- If text or a code is unreadable, do not guess. Put null in that field and record its JSON path and PDF page in the audit’s review_items.
- Keep source-reported totals separate from your own counts. Record discrepancies; do not silently reconcile them.
- Associate resources or examples with a sub-strand or indicator only when the PDF makes that relationship clear.

SUBJECT AND LEVEL
- Set subject, level, codes, framework, and source details from the PDF.
- Use the exact platform level I request, such as SHS 1, SHS 2, or SHS 3. If the PDF covers several levels, return one JSON object per requested level.
- Set subject_type to core or elective only when supported by the source or my instructions.
- For a shared SHS core subject, use "programme": null.
- For an SHS elective, use the exact programme name I specify. If that is unclear, record it as a review item rather than assuming.

OUTPUT
Return JSON only: no Markdown fences, commentary, or trailing commas. Use this structure and field names:

{
  "subject": "",
  "subject_code": "",
  "level": "",
  "level_code": "",
  "country": "Ghana",
  "subject_type": "",
  "programme": null,
  "curriculum_framework": "",
  "source": {
    "title": "",
    "publisher": "",
    "year": null,
    "reference": ""
  },
  "curriculum_context": {
    "scope": "",
    "vision": "",
    "approach": [],
    "assessment": {
      "approach": "",
      "depth_of_knowledge": []
    },
    "source_extraction_audit": {
      "reported_totals": {},
      "extracted_totals": {},
      "discrepancies": [],
      "page_map": [],
      "review_items": []
    }
  },
  "strands": [
    {
      "code": "",
      "name": "",
      "sub_strands": [
        {
          "code": "",
          "name": "",
          "learning_outcomes": [
            {
              "code": "",
              "description": "",
              "context": "",
              "core_competencies": []
            }
          ],
          "instructional_context": {
            "approach": "",
            "core_competencies": [],
            "inclusion_and_wellbeing": ""
          },
          "teaching_resources": [],
          "content_standards": [
            {
              "code": "",
              "description": "",
              "indicators": [
                {
                  "code": "",
                  "description": "",
                  "core_competencies": [],
                  "subject_specific_practices": [],
                  "exemplars": [],
                  "nb_alerts": [],
                  "projects": [],
                  "assessment": {}
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}

QUALITY CHECK BEFORE RESPONDING
1. Follow the hierarchy and code-to-text relationships shown in the PDF; do not infer relationships from similar-looking codes.
2. Count the extracted strands, sub-strands, outcomes, standards, and indicators. Compare with any totals stated by the source and document differences in the audit.
3. Add page_map entries linking each JSON path or curriculum section to its PDF page(s).
4. Check for missing pages, duplicate rows, unreadable text, and possible OCR errors. Flag uncertainties instead of repairing them.
5. Confirm that the result parses as valid JSON and that arrays, objects, strings, numbers, and nulls use the correct JSON types.You are extracting a Ghana curriculum PDF that I am authorized to reproduce into my curriculum platform. Use only the PDF I provide. Return one valid JSON taxonomy for the subject and level I specify.

VERBATIM EXTRACTION
- Transcribe curriculum wording exactly as printed, including learning outcomes, instructional context, content-standard descriptions, indicators, exemplars, assessment guidance, competencies, alerts, projects, and resources.
- Preserve the original wording, spelling, capitalization, punctuation, and codes. Do not paraphrase, simplify, correct, complete, or add content.
- You may remove PDF line-wraps that split a sentence, but do not change the sentence itself.
- Omit page headers or footers only when clearly unrelated to the curriculum.
- If text or a code is unreadable, do not guess. Put null in that field and record its JSON path and PDF page in the audit’s review_items.
- Keep source-reported totals separate from your own counts. Record discrepancies; do not silently reconcile them.
- Associate resources or examples with a sub-strand or indicator only when the PDF makes that relationship clear.

SUBJECT AND LEVEL
- Set subject, level, codes, framework, and source details from the PDF.
- Use the exact platform level I request, such as SHS 1, SHS 2, or SHS 3. If the PDF covers several levels, return one JSON object per requested level.
- Set subject_type to core or elective only when supported by the source or my instructions.
- For a shared SHS core subject, use "programme": null.
- For an SHS elective, use the exact programme name I specify. If that is unclear, record it as a review item rather than assuming.

OUTPUT
Return JSON only: no Markdown fences, commentary, or trailing commas. Use this structure and field names:

{
  "subject": "",
  "subject_code": "",
  "level": "",
  "level_code": "",
  "country": "Ghana",
  "subject_type": "",
  "programme": null,
  "curriculum_framework": "",
  "source": {
    "title": "",
    "publisher": "",
    "year": null,
    "reference": ""
  },
  "curriculum_context": {
    "scope": "",
    "vision": "",
    "approach": [],
    "assessment": {
      "approach": "",
      "depth_of_knowledge": []
    },
    "source_extraction_audit": {
      "reported_totals": {},
      "extracted_totals": {},
      "discrepancies": [],
      "page_map": [],
      "review_items": []
    }
  },
  "strands": [
    {
      "code": "",
      "name": "",
      "sub_strands": [
        {
          "code": "",
          "name": "",
          "learning_outcomes": [
            {
              "code": "",
              "description": "",
              "context": "",
              "core_competencies": []
            }
          ],
          "instructional_context": {
            "approach": "",
            "core_competencies": [],
            "inclusion_and_wellbeing": ""
          },
          "teaching_resources": [],
          "content_standards": [
            {
              "code": "",
              "description": "",
              "indicators": [
                {
                  "code": "",
                  "description": "",
                  "core_competencies": [],
                  "subject_specific_practices": [],
                  "exemplars": [],
                  "nb_alerts": [],
                  "projects": [],
                  "assessment": {}
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}

QUALITY CHECK BEFORE RESPONDING
1. Follow the hierarchy and code-to-text relationships shown in the PDF; do not infer relationships from similar-looking codes.
2. Count the extracted strands, sub-strands, outcomes, standards, and indicators. Compare with any totals stated by the source and document differences in the audit.
3. Add page_map entries linking each JSON path or curriculum section to its PDF page(s).
4. Check for missing pages, duplicate rows, unreadable text, and possible OCR errors. Flag uncertainties instead of repairing them.
5. Confirm that the result parses as valid JSON and that arrays, objects, strings, numbers, and nulls use the correct JSON types."""
Seeds a (level, subject) curriculum set: NaCCA taxonomy plus learner content.

GenesisOS covers Kindergarten to JHS across every subject. Two ingestion paths:

* ``index.json`` (default): each entry names one level, one subject and the two
  files that describe it. Used by the canonical sets (e.g. Basic 5 Science).
* ``--auto`` grouped corpus (``lessons/data/curriculum/<department>/<subject>/``):
  every ``*.curriculum.json`` found there becomes one set, with the same-basename
  ``*.content.json`` as its optional learner-content partner. The flat ``auto/``
  inbox keeps seeding during the migration. Level/subject come from the taxonomy
  file itself, placement is validated against ``catalog.json``, and
  ``--department``/``--level``/``--subject`` act as optional filters. Adding a
  subject or level is therefore a data change, never a code change, and needs
  no manifest edit.

Taxonomy files are a faithful NaCCA extract and are never hand-edited. Content
files hold the learner notes keyed by indicator code, and are the only place
notes come from - see ``lessons/curriculum.py`` for the contract, the validation
rules and the review rules (an edit to reviewed content sends it back to draft).
"""

import json
import re
from datetime import datetime
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from lessons.curriculum import (
    CONTENT_STATUS_DRAFT,
    CONTENT_STATUS_MISSING,
    CONTENT_STATUS_REVIEWED,
    content_revision,
    get_profile,
    validate_content_block,
)
from lessons.models import (
    CurriculumContentStandard,
    CurriculumIndicator,
    CurriculumLevel,
    CurriculumProgramme,
    CurriculumStrand,
    CurriculumSubject,
    CurriculumSubjectOffering,
    CurriculumSubStrand,
)

DEFAULT_INDEX = (
    Path(__file__).resolve().parent.parent.parent / 'data' / 'curriculum' / 'index.json'
)

# Drop-in folder for new curriculum sets. Grouped layout first
# (``<department>/<subject>/<level>.curriculum.json``), legacy flat files in
# ``auto/`` still seed during the migration.
DEFAULT_AUTO_DIR = (
    Path(__file__).resolve().parent.parent.parent / 'data' / 'curriculum' / 'auto'
)

# Canonical grouped corpus root: ``<department>/<subject>/*.curriculum.json``.
DEFAULT_CORPUS_DIR = (
    Path(__file__).resolve().parent.parent.parent / 'data' / 'curriculum'
)

DEFAULT_CATALOG = DEFAULT_CORPUS_DIR / 'catalog.json'

# Stale flat basenames redirect to the grouped files after the folder move.
LEGACY_BASENAME_REDIRECTS = {
    'B5_science.curriculum.json': 'upper-primary/science/basic-5.curriculum.json',
    'B5_science.content.json': 'upper-primary/science/basic-5.content.json',
}


def _slug(text):
    """Filesystem slug: lowercase, hyphenated, no surrounding whitespace."""
    return re.sub(r'[^a-z0-9]+', '-', str(text or '').strip().lower()).strip('-')


def _normalize_name(text):
    return re.sub(r'\s+', ' ', str(text or '').strip()).lower()


def _load_catalog(path):
    """Loads catalog.json; returns {} when absent so legacy folders still seed."""
    try:
        with open(path, 'r', encoding='utf-8') as handle:
            data = json.load(handle)
    except FileNotFoundError:
        return {}
    except json.JSONDecodeError as exc:
        raise CommandError(f'Invalid JSON in {path}: {exc}')
    return data if isinstance(data, dict) else {}


def catalog_subject_lookup(catalog):
    """slug/alias/name/code -> canonical subject name."""
    lookup = {}
    for slug, entry in (catalog.get('subjects') or {}).items():
        if not isinstance(entry, dict):
            continue
        canonical = str(entry.get('name') or '').strip()
        if not canonical:
            continue
        keys = {slug, canonical, entry.get('code')}
        keys.update(entry.get('aliases') or [])
        for key in keys:
            normalized = _normalize_name(key).replace('-', ' ')
            if normalized:
                lookup[normalized] = canonical
            slug_key = _slug(key)
            if slug_key:
                lookup[slug_key] = canonical
    return lookup


def catalog_level_aliases(catalog):
    """level spelling -> canonical level name (e.g. 'JHS1 (B7)' -> 'JHS 1')."""
    aliases = {}
    for source, target in (catalog.get('level_aliases') or {}).items():
        canonical = str(target or '').strip()
        if canonical:
            aliases[_normalize_name(source)] = canonical
    return aliases


def canonical_level_name(level_name, catalog):
    """Normalizes a taxonomy file's level to the platform's class name."""
    raw = str(level_name or '').strip()
    return catalog_level_aliases(catalog).get(_normalize_name(raw), raw)


def catalog_level_departments(catalog):
    """level name (canonical or aliased) -> department code."""
    canonical_by_alias = catalog_level_aliases(catalog)
    mapping = {}
    for entry in (catalog.get('departments') or {}).values():
        if not isinstance(entry, dict):
            continue
        code = str(entry.get('code') or '').strip()
        if not code:
            continue
        for level in entry.get('levels') or []:
            normalized = _normalize_name(level)
            if normalized:
                mapping[normalized] = code
    # Aliases point at canonical names that may themselves be listed above.
    for alias, canonical in canonical_by_alias.items():
        code = mapping.get(_normalize_name(canonical))
        if code:
            mapping[alias] = code
    return mapping


def canonical_subject_name(subject_name, catalog):
    lookup = catalog_subject_lookup(catalog)
    if not lookup:
        return str(subject_name or '').strip()
    normalized = _normalize_name(subject_name).replace('-', ' ')
    return (
        lookup.get(normalized)
        or lookup.get(_slug(subject_name))
        or str(subject_name or '').strip()
    )


def canonical_programme(value, catalog):
    """Returns the catalogue slug and entry for a programme name/code/alias."""
    normalized = _normalize_name(value).replace('-', ' ').strip()
    slug = _slug(value)
    if not normalized and not slug:
        return None, None

    for programme_slug, entry in (catalog.get('programmes') or {}).items():
        if not isinstance(entry, dict):
            continue
        candidates = {
            _normalize_name(programme_slug).replace('-', ' '),
            _normalize_name(entry.get('name')).replace('-', ' '),
            _normalize_name(entry.get('code')).replace('_', ' '),
            _slug(programme_slug),
            _slug(entry.get('code')),
        }
        candidates.update(
            _normalize_name(alias).replace('-', ' ')
            for alias in (entry.get('aliases') or [])
        )
        candidates.update(_slug(alias) for alias in (entry.get('aliases') or []))
        if (normalized and normalized in candidates) or (slug and slug in candidates):
            return programme_slug, entry
    return None, None


def validate_set_placement(taxonomy_path, level, subject, corpus_root, catalog):
    """Cross-checks folder placement against file contents and the catalog."""
    warnings = []
    try:
        relative = taxonomy_path.relative_to(corpus_root)
    except ValueError:
        return None, warnings
    parts = list(relative.parts)
    if len(parts) < 3 or parts[0] == 'auto':
        return None, warnings
    department_slug, subject_slug = parts[0], parts[1]
    level_departments = catalog_level_departments(catalog)
    expected_department = level_departments.get(_normalize_name(level))
    department_slugs = {}
    for slug, entry in (catalog.get('departments') or {}).items():
        if not isinstance(entry, dict):
            continue
        code = str(entry.get('code') or '').strip()
        if code:
            department_slugs[slug] = code
    if expected_department:
        expected_slug = None
        for slug, code in department_slugs.items():
            if code.lower() == expected_department.lower():
                expected_slug = slug
                break
        if expected_slug and expected_slug != department_slug:
            raise CommandError(
                f'{taxonomy_path.name}: level {level!r} belongs to '
                f'{expected_department}, but the file lives under '
                f'{department_slug}/.'
            )
    else:
        warnings.append(
            f'{taxonomy_path.name}: level {level!r} is not in catalog.json; '
            'folder placement accepted on the file declaration.'
        )
    if _slug(subject) != subject_slug:
        warnings.append(
            f'{taxonomy_path.name}: subject folder {subject_slug!r} does not '
            f'match slug {_slug(subject)!r} from the file.'
        )
    return department_slug, warnings


def redirect_legacy_path(path, corpus_root):
    """Maps a stale flat basename to the grouped file when it has moved."""
    candidate = Path(path)
    redirected = LEGACY_BASENAME_REDIRECTS.get(candidate.name)
    if redirected and not candidate.exists():
        grouped = corpus_root / redirected
        if grouped.exists():
            return grouped
    return candidate


class Command(BaseCommand):
    help = 'Seeds curriculum taxonomy + learner content for one or more (level, subject) sets.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--index',
            type=str,
            default=str(DEFAULT_INDEX),
            help='Corpus manifest listing every (level, subject) set.',
        )
        parser.add_argument('--level', type=str, help='Only seed the set for this level name.')
        parser.add_argument('--subject', type=str, help='Only seed the set for this subject name (alias or slug accepted).')
        parser.add_argument('--department', type=str, help='Only seed this department (code, label or folder slug).')
        parser.add_argument('--file', type=str, help='Seed a single taxonomy file, bypassing the index.')
        parser.add_argument('--content-file', type=str, help='Content file to pair with --file.')
        parser.add_argument(
            '--auto',
            action='store_true',
            help=(
                'Discover *.curriculum.json files under the grouped corpus '
                '(<department>/<subject>/) plus the legacy auto/ inbox instead '
                'of reading index.json. The optional learner-content partner '
                'is the same basename with a .content.json extension.'
            ),
        )
        parser.add_argument(
            '--auto-dir',
            type=str,
            default=str(DEFAULT_AUTO_DIR),
            help='Drop-in folder scanned by --auto.',
        )
        parser.add_argument('--skip-content', action='store_true', help='Seed taxonomy only.')
        parser.add_argument(
            '--prune',
            action='store_true',
            help=(
                'After seeding a (subject, level), delete strands, sub-strands, '
                'content standards and indicators under it whose codes are no '
                'longer present in the corpus file. This clears the rows '
                'orphaned when a code is renamed. Only sets seeded in this run '
                'are touched. Combine with --dry-run to report only.'
            ),
        )
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Validate and report without writing anything to the database.',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        prune = options['prune']
        sets = self._resolve_sets(options)

        # (subject, level, offering) -> every code this run intends to keep.
        # Accumulated across files so variants never prune one another.
        expected_by_set = {}

        for set_spec in sets:
            self.stdout.write(self.style.NOTICE(
                f"\n=== {set_spec.get('department') or '?'} / {set_spec.get('subject') or '?'} / {set_spec.get('level') or '?'} ==="
            ))

            taxonomy_path = self._resolve_path(set_spec.get('taxonomy'), set_spec.get('_base'))
            taxonomy_data = self._load_json(taxonomy_path)

            if prune:
                catalog = _load_catalog(DEFAULT_CATALOG)
                programme_slug, _ = canonical_programme(
                    taxonomy_data.get('programme'), catalog,
                )
                key = (
                    str(taxonomy_data.get('subject') or '').strip(),
                    str(taxonomy_data.get('level') or '').strip(),
                    (str(taxonomy_data.get('subject_type') or '').strip().lower(), programme_slug),
                )
                bucket = expected_by_set.setdefault(key, self._empty_expected())
                for name, codes in self._expected_codes(taxonomy_data).items():
                    bucket[name] |= codes

            with transaction.atomic():
                counts = self._seed_taxonomy(taxonomy_data, dry_run=dry_run)
            self._report_taxonomy(taxonomy_path, counts, dry_run)

            content_file = set_spec.get('content')
            if content_file and not options['skip_content']:
                content_path = self._resolve_path(content_file, set_spec.get('_base'))
                content_data = self._load_json(content_path)
                with transaction.atomic():
                    tally = self._seed_content(content_data, set_spec, dry_run=dry_run)
                self._report_content(content_path, tally, dry_run)
            else:
                self.stdout.write('  content: skipped')

            self._report_coverage(set_spec)

        if prune:
            self._report_prune(expected_by_set, dry_run, options)

    def _report_prune(self, expected_by_set, dry_run, options):
        """Prunes seeded sets, then flags whole sets no corpus file covers."""
        filtered = any(options.get(name) for name in ('file', 'level', 'subject', 'department'))
        self.stdout.write(
            self.style.NOTICE(
                '\n=== prune stale codes ' + ('(dry-run)' if dry_run else '') + ' ==='
            )
        )
        if not expected_by_set:
            self.stdout.write(self.style.WARNING('  nothing was seeded, so nothing was pruned'))
            return

        removed = 0
        for (subject_name, level_name, offering_key), expected in expected_by_set.items():
            removed += self._prune_set(
                subject_name, level_name, expected, dry_run, offering_key,
            )
        if not removed:
            self.stdout.write('  no stale rows')

        # An entire file disappearing leaves rows no set in this run covers.
        # Warn rather than delete: deciding that belongs to the operator.
        if not filtered:
            seeded = {(subject, level) for subject, level, _ in expected_by_set}
            existing = set(
                CurriculumStrand.objects.values_list('subject__name', 'level__name').distinct()
            )
            orphans = sorted(existing - seeded)
            if orphans:
                self.stdout.write(self.style.WARNING(
                    '  seeded sets with no file in this corpus (not pruned): '
                    + ', '.join(f'{s}/{l}' for s, l in orphans)
                ))

    def _resolve_auto_sets(self, options):
        """Build set specs by scanning the grouped corpus plus the legacy inbox.

        Canonical layout is ``<department>/<subject>/<level>.curriculum.json``
        under the curriculum root; the flat ``auto/`` folder keeps seeding
        during the migration. Each ``*.curriculum.json`` becomes one set, with
        the same-basename ``*.content.json`` as its learner-content partner.
        """
        auto_dir = Path(options.get('auto_dir') or DEFAULT_AUTO_DIR)
        corpus_root = auto_dir.parent if auto_dir.name == 'auto' else DEFAULT_CORPUS_DIR
        catalog = _load_catalog(corpus_root / 'catalog.json')
        level_departments = catalog_level_departments(catalog)

        level_filter = str(options.get('level') or '').strip().lower()
        subject_filter = canonical_subject_name(options.get('subject'), catalog).lower()
        department_filter = self._normalize_department_filter(options.get('department'), catalog)

        taxonomy_paths = []
        if corpus_root.is_dir():
            # One recursive scan covers grouped folders AND the flat auto/ inbox.
            taxonomy_paths.extend(sorted(corpus_root.rglob('*.curriculum.json')))
        auto_resolved = auto_dir.resolve() if auto_dir.is_dir() else None

        def _auto_rank(path):
            if path.exists() and auto_resolved and auto_resolved in path.resolve().parents:
                return 1
            return 0

        # Grouped files win over the legacy flat inbox when both declare the
        # same (level, subject) set.
        ordered_all = sorted(taxonomy_paths, key=lambda p: (_auto_rank(p), str(p)))
        seen = set()
        ordered_paths = []
        for taxonomy_path in ordered_all:
            key = str(taxonomy_path.resolve()) if taxonomy_path.exists() else str(taxonomy_path)
            if key in seen:
                continue
            seen.add(key)
            ordered_paths.append(taxonomy_path)

        sets = []
        seen_taxonomies = set()
        for taxonomy_path in ordered_paths:
            try:
                data = self._load_json(taxonomy_path)
            except CommandError as exc:
                self.stdout.write(self.style.WARNING(f'  skipping {taxonomy_path.name}: {exc}'))
                continue
            level = canonical_level_name(data.get('level'), catalog)
            subject = canonical_subject_name(data.get('subject'), catalog)
            taxonomy_key = (level.lower(), subject.lower())
            if taxonomy_key in seen_taxonomies:
                # Grouped files sort first, so this is a moved legacy twin.
                continue
            if level_filter and level.lower() != level_filter:
                continue
            if subject_filter and subject.lower() != subject_filter:
                continue
            file_department = level_departments.get(_normalize_name(level))
            try:
                folder_department, warnings = validate_set_placement(
                    taxonomy_path, level, subject, corpus_root, catalog,
                )
            except CommandError as exc:
                self.stdout.write(self.style.ERROR(f'  misplaced {taxonomy_path.name}: {exc}'))
                continue
            for warning in warnings:
                self.stdout.write(self.style.WARNING(f'  {warning}'))
            department = file_department or folder_department or 'unknown'
            if department != 'unknown':
                # Folder slugs (upper-primary, jhs) normalize to codes
                # (UPPER_PRIMARY, JHS) so --department matches either form.
                for folder_slug, entry in (catalog.get('departments') or {}).items():
                    if isinstance(entry, dict) and folder_slug == department:
                        department = str(entry.get('code') or department)
                        break
            if department_filter and department.lower() != department_filter:
                continue
            content_path = taxonomy_path.with_name(
                taxonomy_path.name[: -len('.curriculum.json')] + '.content.json'
            ) if taxonomy_path.name.endswith('.curriculum.json') else taxonomy_path.with_suffix('.content.json')
            sets.append({
                'level': level,
                'subject': subject,
                'department': department,
                'notes_mode': data.get('notes_mode'),
                'period_minutes': data.get('period_minutes'),
                'taxonomy': str(taxonomy_path),
                'content': str(content_path) if content_path.is_file() else None,
                '_base': None,
            })
            # A moved legacy twin must not reseed the same (level, subject).
            seen_taxonomies.add((level.lower(), subject.lower()))

        if not sets:
            self.stdout.write(self.style.WARNING(
                '  corpus holds no matching *.curriculum.json files; nothing to seed.'
            ))
        return sets

    def _resolve_sets(self, options):
        """
        Returns the (department, subject, level) sets to seed: an explicit
        taxonomy file, the ``--auto`` grouped corpus, or the manifest filtered
        by --department/--level/--subject.
        """
        if options.get('file'):
            data = self._load_json(Path(options['file']))
            catalog = _load_catalog(DEFAULT_CORPUS_DIR / 'catalog.json')
            return [{
                'level': canonical_level_name(data.get('level'), catalog),
                'subject': canonical_subject_name(data.get('subject'), catalog),
                'department': data.get('department', ''),
                'taxonomy': options['file'],
                'content': options.get('content_file'),
                '_base': None,
            }]

        if options.get('auto'):
            return self._resolve_auto_sets(options)

        index_path = Path(options['index'])
        index_data = self._load_json(index_path)
        catalog = _load_catalog(index_path.parent / 'catalog.json')
        sets = []
        for set_spec in index_data.get('sets', []):
            entry = dict(set_spec)
            entry['level'] = canonical_level_name(entry.get('level'), catalog)
            entry['subject'] = canonical_subject_name(entry.get('subject'), catalog)
            if options.get('level'):
                wanted_level = canonical_level_name(options['level'], catalog)
                if entry['level'] != wanted_level:
                    continue
            if options.get('subject'):
                wanted = canonical_subject_name(options['subject'], catalog)
                if entry['subject'].lower() != wanted.lower():
                    continue
            if options.get('department'):
                wanted_dept = self._normalize_department_filter(options['department'], catalog)
                if (entry.get('department') or '').strip().lower() != wanted_dept:
                    continue
            entry['_base'] = index_path.parent
            if options.get('content_file'):
                entry['content'] = options['content_file']
            sets.append(entry)

        if not sets:
            raise CommandError(
                f"No curriculum sets matched in {index_path}. "
                "Check --level/--subject, or pass --file for a one-off taxonomy file."
            )
        return sets

    def _resolve_path(self, relative, base):
        """Resolves a corpus file path, treating entries as relative to the manifest."""
        if not relative:
            raise CommandError('A curriculum set is missing its file name.')
        candidate = Path(relative)
        if not candidate.is_absolute() and base:
            candidate = Path(base) / candidate
        if not candidate.exists() and base:
            candidate = redirect_legacy_path(candidate, Path(base))
        if not candidate.exists():
            raise CommandError(f'Curriculum file not found: {candidate}')
        return candidate

    @staticmethod
    def _normalize_department_filter(value, catalog):
        """Accepts a department code, label, folder slug or level name."""
        raw = str(value or '').strip()
        if not raw:
            return ''
        normalized = _normalize_name(raw).replace('-', ' ')
        slug = _slug(raw)
        for folder_slug, entry in (catalog.get('departments') or {}).items():
            if not isinstance(entry, dict):
                continue
            code = str(entry.get('code') or '').strip()
            label = str(entry.get('label') or '').strip()
            candidates = {
                _normalize_name(code).replace('_', ' '),
                _normalize_name(label),
                _normalize_name(folder_slug).replace('-', ' '),
                _slug(code),
                _slug(label),
                _slug(folder_slug),
            }
            if normalized in candidates or slug in candidates:
                return code.lower()
        for code in catalog_level_departments(catalog).values():
            if normalized == _normalize_name(code).replace('_', ' ') or slug == _slug(code):
                return code.lower()
        return raw.lower()

    def _load_json(self, path):
        try:
            with open(path, 'r', encoding='utf-8') as handle:
                return json.load(handle)
        except FileNotFoundError:
            raise CommandError(f'File not found: {path}')
        except json.JSONDecodeError as exc:
            raise CommandError(f'Invalid JSON in {path}: {exc}')

    def _seed_taxonomy(self, data, dry_run=False):
        """
        Upserts the curriculum hierarchy for one (level, subject) set.

        Subject and level must be declared in the file. Defaulting them would
        seed a KG or JHS file as Basic 5 Science - the exact single-class
        assumption this pipeline exists to remove.

        The existing subject/level codes are left alone unless the file declares
        new ones, so re-seeding never rewrites platform data it does not own.
        """
        subject_name = str(data.get('subject') or '').strip()
        level_name = str(data.get('level') or '').strip()
        if not subject_name or not level_name:
            raise CommandError('A taxonomy file must declare both "subject" and "level".')

        counts = {'strands': 0, 'sub_strands': 0, 'content_standards': 0, 'indicators': 0}

        if dry_run:
            for strand_dict in data.get('strands', []):
                counts['strands'] += 1
                for sub_strand_dict in strand_dict.get('sub_strands', []):
                    counts['sub_strands'] += 1
                    for cs_dict in sub_strand_dict.get('content_standards', []):
                        counts['content_standards'] += 1
                        counts['indicators'] += len(cs_dict.get('indicators', []))
            return counts

        subject_defaults = {
            'country': str(data.get('country', 'Ghana') or 'Ghana').strip()[:100],
        }
        subject_type = str(data.get('subject_type') or '').strip().lower()
        if not subject_type:
            subject_defaults['framework'] = str(
                data.get('curriculum_framework', 'NaCCA 2019') or 'NaCCA 2019'
            ).strip()[:100]
        if str(data.get('subject_code') or '').strip():
            subject_defaults['code'] = str(data['subject_code']).strip()[:50]
        subject, _ = CurriculumSubject.objects.update_or_create(
            name=subject_name[:100], defaults=subject_defaults
        )

        level_defaults = {}
        if str(data.get('level_code') or '').strip():
            level_defaults['code'] = str(data['level_code']).strip()[:50]
        level, _ = CurriculumLevel.objects.update_or_create(
            name=level_name[:100], defaults=level_defaults
        )

        offering = None
        if subject_type:
            if subject_type not in {
                CurriculumSubjectOffering.CORE,
                CurriculumSubjectOffering.ELECTIVE,
            }:
                raise CommandError(
                    f'Unknown subject_type {subject_type!r}; expected "core" or "elective".'
                )
            programme_slug, programme_entry = canonical_programme(
                data.get('programme'), _load_catalog(DEFAULT_CATALOG),
            )
            if data.get('programme') and not programme_entry:
                raise CommandError(
                    f'Unknown programme {data.get("programme")!r}; add it to catalog.json first.'
                )
            if subject_type == CurriculumSubjectOffering.CORE and programme_slug:
                raise CommandError('A core subject offering must apply to all programmes.')
            if subject_type == CurriculumSubjectOffering.ELECTIVE and not programme_slug:
                raise CommandError('An elective subject offering must declare a programme.')

            catalog = _load_catalog(DEFAULT_CATALOG)
            for order, (slug, entry) in enumerate((catalog.get('programmes') or {}).items()):
                if not isinstance(entry, dict):
                    continue
                programme_name = str(entry.get('name') or '').strip()
                if programme_name:
                    CurriculumProgramme.objects.update_or_create(
                        code=slug,
                        defaults={
                            'name': programme_name[:120],
                            'display_order': int(entry.get('display_order', order)),
                        },
                    )

            programme = None
            if programme_slug and programme_entry:
                programme, _ = CurriculumProgramme.objects.update_or_create(
                    code=programme_slug,
                    defaults={
                        'name': str(programme_entry.get('name') or programme_slug)[:120],
                        'display_order': int(programme_entry.get('display_order', 0)),
                    },
                )

            source = data.get('source') if isinstance(data.get('source'), dict) else {}
            source_year = source.get('year')
            try:
                source_year = int(source_year) if source_year not in (None, '') else None
            except (TypeError, ValueError):
                raise CommandError('The source year must be a whole number.')

            offering, _ = CurriculumSubjectOffering.objects.update_or_create(
                subject=subject,
                level=level,
                programme=programme,
                defaults={
                    'subject_type': subject_type,
                    'framework': str(data.get('curriculum_framework') or '').strip()[:100],
                    'source_title': str(source.get('title') or '').strip()[:255],
                    'source_publisher': str(source.get('publisher') or '').strip()[:255],
                    'source_year': source_year,
                    'source_reference': str(source.get('reference') or '').strip()[:500],
                    'curriculum_context': (
                        data.get('curriculum_context')
                        if isinstance(data.get('curriculum_context'), dict) else {}
                    ),
                },
            )

        for strand_dict in data.get('strands', []):
            strand_code = str(strand_dict.get('code') or '').strip()[:50]
            strand_name = str(strand_dict.get('name') or '').strip()[:255]
            if not strand_code:
                raise CommandError(f'A strand in {subject_name}/{level_name} has no code.')

            strand, _ = CurriculumStrand.objects.update_or_create(
                subject=subject, level=level, offering=offering, code=strand_code,
                defaults={'name': strand_name},
            )
            counts['strands'] += 1

            for sub_strand_dict in strand_dict.get('sub_strands', []):
                sub_strand_code = str(sub_strand_dict.get('code') or '').strip()[:50]
                sub_strand_name = str(sub_strand_dict.get('name') or '').strip()[:255]
                if not sub_strand_code:
                    raise CommandError(f'Sub-strand {strand_code} has no code.')

                sub_strand_defaults = {'name': sub_strand_name}
                if 'learning_outcomes' in sub_strand_dict:
                    sub_strand_defaults['learning_outcomes'] = (
                        sub_strand_dict.get('learning_outcomes')
                        if isinstance(sub_strand_dict.get('learning_outcomes'), list) else []
                    )
                if 'instructional_context' in sub_strand_dict:
                    sub_strand_defaults['instructional_context'] = (
                        sub_strand_dict.get('instructional_context')
                        if isinstance(sub_strand_dict.get('instructional_context'), dict) else {}
                    )
                if 'teaching_resources' in sub_strand_dict:
                    sub_strand_defaults['teaching_resources'] = self._clean_strings(
                        sub_strand_dict.get('teaching_resources')
                    )
                sub_strand, _ = CurriculumSubStrand.objects.update_or_create(
                    strand=strand, code=sub_strand_code,
                    defaults=sub_strand_defaults,
                )
                counts['sub_strands'] += 1

                for cs_dict in sub_strand_dict.get('content_standards', []):
                    cs_code = str(cs_dict.get('code') or '').strip()[:50]
                    if not cs_code:
                        raise CommandError(f'Content standard in {sub_strand_code} has no code.')

                    content_standard, _ = CurriculumContentStandard.objects.update_or_create(
                        sub_strand=sub_strand, code=cs_code,
                        defaults={'description': str(cs_dict.get('description') or '').strip()},
                    )
                    counts['content_standards'] += 1

                    for ind_dict in cs_dict.get('indicators', []):
                        ind_code = str(ind_dict.get('code') or '').strip()[:50]
                        if not ind_code:
                            raise CommandError(f'An indicator in {cs_code} has no code.')

                        indicator_defaults = {
                            'description': str(ind_dict.get('description') or '').strip(),
                            'core_competencies': self._clean_strings(ind_dict.get('core_competencies')),
                            'subject_specific_practices': self._clean_strings(
                                ind_dict.get('subject_specific_practices')
                            ),
                            'exemplars': self._clean_strings(ind_dict.get('exemplars')),
                            'nb_alerts': self._clean_strings(ind_dict.get('nb_alerts')),
                            'projects': self._clean_strings(ind_dict.get('projects')),
                        }
                        if 'assessment' in ind_dict:
                            indicator_defaults['assessment'] = (
                                ind_dict.get('assessment')
                                if isinstance(ind_dict.get('assessment'), dict) else {}
                            )
                        CurriculumIndicator.objects.update_or_create(
                            content_standard=content_standard,
                            code=ind_code,
                            defaults=indicator_defaults,
                        )
                        counts['indicators'] += 1

        return counts

    @staticmethod
    def _expected_codes(data):
        """The codes one taxonomy file declares, keyed by their immediate parent.

        Mirror of what ``_seed_taxonomy`` upserts, so a code that has been
        renamed shows up here as "present" while its old row stays absent and
        becomes prunable.
        """
        expected = {
            'strands': set(),
            'sub_strands': set(),
            'content_standards': set(),
            'indicators': set(),
        }
        for strand in data.get('strands') or []:
            strand_code = str(strand.get('code') or '').strip()
            if not strand_code:
                continue
            expected['strands'].add(strand_code)
            for sub_strand in strand.get('sub_strands') or []:
                sub_strand_code = str(sub_strand.get('code') or '').strip()
                if not sub_strand_code:
                    continue
                expected['sub_strands'].add((strand_code, sub_strand_code))
                for cs in sub_strand.get('content_standards') or []:
                    cs_code = str(cs.get('code') or '').strip()
                    if not cs_code:
                        continue
                    expected['content_standards'].add((sub_strand_code, cs_code))
                    for indicator in cs.get('indicators') or []:
                        ind_code = str(indicator.get('code') or '').strip()
                        if ind_code:
                            expected['indicators'].add((cs_code, ind_code))
        return expected

    @classmethod
    def _empty_expected(cls):
        return {name: set() for name in cls._expected_codes({})}

    def _prune_set(self, subject_name, level_name, expected, dry_run, offering_key=None):
        """Removes rows under one (subject, level) that the file no longer has.

        Only ever runs against a set this invocation seeded, so pruning can
        never reach a subject/level the caller filtered out. Deletion is
        bottom-up and every level is collected before anything is removed, so a
        cascade can never delete a row that was still expected elsewhere.
        """
        subject = CurriculumSubject.objects.filter(name=subject_name).first()
        level = CurriculumLevel.objects.filter(name=level_name).first()
        if subject is None or level is None:
            return 0  # never seeded -> nothing to prune
        subject_type, programme_slug = offering_key or ('', None)
        if subject_type:
            offering_query = CurriculumSubjectOffering.objects.filter(
                subject=subject,
                level=level,
                subject_type=subject_type,
                programme__code=programme_slug,
            )
            if programme_slug is None:
                offering_query = CurriculumSubjectOffering.objects.filter(
                    subject=subject,
                    level=level,
                    subject_type=subject_type,
                    programme__isnull=True,
                )
            offering = offering_query.first()
            if offering is None:
                return 0
            strand_filter = {'offering': offering}
        else:
            strand_filter = {'offering__isnull': True}

        kill_indicators = [
            row.pk for row in CurriculumIndicator.objects.filter(
                content_standard__sub_strand__strand__in=CurriculumStrand.objects.filter(
                    subject=subject, level=level, **strand_filter,
                ),
            )
            if (row.content_standard.code, row.code) not in expected['indicators']
        ]
        kill_content_standards = [
            row.pk for row in CurriculumContentStandard.objects.filter(
                sub_strand__strand__in=CurriculumStrand.objects.filter(
                    subject=subject, level=level, **strand_filter,
                ),
            )
            if (row.sub_strand.code, row.code) not in expected['content_standards']
        ]
        kill_sub_strands = [
            row.pk for row in CurriculumSubStrand.objects.filter(
                strand__subject=subject, strand__level=level, **strand_filter,
            )
            if (row.strand.code, row.code) not in expected['sub_strands']
        ]
        kill_strands = [
            row.pk for row in CurriculumStrand.objects.filter(
                subject=subject, level=level, **strand_filter,
            )
            if row.code not in expected['strands']
        ]

        if not any((kill_strands, kill_sub_strands, kill_content_standards, kill_indicators)):
            return 0

        total = len(kill_strands) + len(kill_sub_strands) + len(kill_content_standards) + len(kill_indicators)
        prefix = '[dry-run] would prune ' if dry_run else 'pruned '
        self.stdout.write(
            f'  {prefix}{subject_name}/{level_name}: '
            f'{len(kill_strands)} strands, {len(kill_sub_strands)} sub-strands, '
            f'{len(kill_content_standards)} content standards, {len(kill_indicators)} indicators '
            f'({total} rows)'
        )
        if not dry_run:
            CurriculumIndicator.objects.filter(pk__in=kill_indicators).delete()
            CurriculumContentStandard.objects.filter(pk__in=kill_content_standards).delete()
            CurriculumSubStrand.objects.filter(pk__in=kill_sub_strands).delete()
            CurriculumStrand.objects.filter(pk__in=kill_strands).delete()
        return total

    @staticmethod
    def _clean_strings(values):
        return [str(value).strip() for value in (values or []) if str(value).strip()]

    def _report_taxonomy(self, path, counts, dry_run):
        prefix = '[dry-run] ' if dry_run else ''
        self.stdout.write(
            f"  {prefix}taxonomy {path.name}: "
            f"{counts['strands']} strands, {counts['sub_strands']} sub-strands, "
            f"{counts['content_standards']} content standards, {counts['indicators']} indicators"
        )

    def _seed_content(self, data, set_spec, dry_run=False):
        """
        Writes learner content onto the matching indicators.

        Two rules protect the corpus:

        * Invalid blocks are refused rather than stored, so a half-written note
          can never reach a printout.
        * A reviewed block whose content has changed returns to ``draft`` unless
          the file also carries a fresh review stamp. A review therefore cannot
          silently survive an edit, and an edit cannot masquerade as vetted.
        """
        level_name = str(data.get('level') or set_spec.get('level') or '').strip()
        subject_name = str(data.get('subject') or set_spec.get('subject') or '').strip()
        if not level_name or not subject_name:
            raise CommandError('A content file must declare both "level" and "subject".')

        profile = get_profile(level_name, {
            'notes_mode': data.get('notes_mode') or set_spec.get('notes_mode'),
            'period_minutes': set_spec.get('period_minutes'),
        })
        notes_mode = profile['notes_mode']

        tally = {'reviewed': 0, 'draft': 0, 'reset': 0, 'invalid': 0, 'unmatched': 0}

        for block in (data.get('indicators') or []):
            code = str(block.get('code') or '').strip()

            problems = validate_content_block(block)
            if problems:
                tally['invalid'] += 1
                for problem in problems:
                    self.stderr.write(self.style.ERROR(f'  refused: {problem}'))
                continue

            indicator = CurriculumIndicator.objects.filter(
                code=code,
                content_standard__sub_strand__strand__subject__name__iexact=subject_name,
                content_standard__sub_strand__strand__level__name__iexact=level_name,
            ).first()
            if indicator is None:
                tally['unmatched'] += 1
                self.stderr.write(self.style.WARNING(
                    f'  {code}: content supplied but no such indicator exists in this taxonomy'
                ))
                continue

            revision = content_revision(block)
            declared = str(block.get('status') or CONTENT_STATUS_DRAFT).strip().lower()
            if declared not in (CONTENT_STATUS_DRAFT, CONTENT_STATUS_REVIEWED):
                declared = CONTENT_STATUS_DRAFT

            status = declared
            stored_stamp = str((indicator.learner_content or {}).get('reviewed_at') or '')
            edited_after_review = (
                indicator.content_revision
                and indicator.content_revision != revision
                and str(block.get('reviewed_at') or '') == stored_stamp
            )
            if declared == CONTENT_STATUS_REVIEWED and edited_after_review:
                status = CONTENT_STATUS_DRAFT
                tally['reset'] += 1
                self.stderr.write(self.style.WARNING(
                    f'  {code}: content changed after review - reverted to draft for re-review'
                ))

            tally[status] += 1
            if dry_run:
                continue

            indicator.learner_content = block
            indicator.content_status = status
            indicator.notes_mode = notes_mode
            indicator.content_revision = revision
            if status == CONTENT_STATUS_REVIEWED:
                indicator.content_reviewed_by = self._match_reviewer(block.get('reviewed_by'))
                indicator.content_reviewed_at = self._parse_datetime(block.get('reviewed_at'))
            else:
                indicator.content_reviewed_by = None
                indicator.content_reviewed_at = None
            indicator.save(update_fields=[
                'learner_content', 'content_status', 'notes_mode', 'content_revision',
                'content_reviewed_by', 'content_reviewed_at', 'updated_at',
            ])

        return tally

    @staticmethod
    def _match_reviewer(name):
        """
        Best-effort link from the reviewer named in the file to a real account, so
        the database can answer "who reviewed this subject and level?". When no
        account matches, the name is still preserved inside the content block.
        """
        name = str(name or '').strip()
        if not name:
            return None
        from django.contrib.auth import get_user_model

        user_model = get_user_model()
        return (
            user_model.objects.filter(username__iexact=name).first()
            or user_model.objects.filter(email__iexact=name).first()
            or user_model.objects.filter(first_name__iexact=name).first()
        )

    @staticmethod
    def _parse_datetime(value):
        value = str(value or '').strip()
        if not value:
            return None
        try:
            parsed = datetime.fromisoformat(value)
        except ValueError:
            return None
        if timezone.is_naive(parsed):
            parsed = timezone.make_aware(parsed)
        return parsed

    def _report_content(self, path, tally, dry_run):
        prefix = '[dry-run] ' if dry_run else ''
        self.stdout.write(
            f"  {prefix}content {path.name}: "
            f"{tally['reviewed']} reviewed, {tally['draft']} draft, "
            f"{tally['reset']} reverted to draft after an edit, "
            f"{tally['invalid']} refused as invalid, {tally['unmatched']} unmatched"
        )

    def _report_coverage(self, set_spec):
        """
        Prints how much of this level+subject can print real notes yet - the
        number that matters when rolling a new subject or level out.
        """
        level_name = str(set_spec.get('level') or '').strip()
        subject_name = str(set_spec.get('subject') or '').strip()

        indicators = CurriculumIndicator.objects.filter(
            content_standard__sub_strand__strand__level__name=level_name,
            content_standard__sub_strand__strand__subject__name=subject_name,
        )
        total = indicators.count()
        if not total:
            self.stdout.write(self.style.WARNING('  coverage: no indicators found for this set'))
            return

        reviewed = indicators.filter(content_status=CONTENT_STATUS_REVIEWED).count()
        draft = indicators.filter(content_status=CONTENT_STATUS_DRAFT).count()
        missing = indicators.filter(content_status=CONTENT_STATUS_MISSING).count()
        note = '' if reviewed else '  (documents will state that notes are not available yet)'
        self.stdout.write(
            f"  coverage: {total} indicators - {reviewed} reviewed, "
            f"{draft} draft, {missing} missing{note}"
        )
