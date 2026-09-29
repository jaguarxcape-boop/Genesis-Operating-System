"""
Seeds a (level, subject) curriculum set: NaCCA taxonomy plus learner content.

GenesisOS covers Kindergarten to JHS across every subject. Two ingestion paths:

* ``index.json`` (default): each entry names one level, one subject and the two
  files that describe it. Used by the canonical sets (e.g. Basic 5 Science).
* ``--auto`` drop-in folder (``lessons/data/curriculum/auto/``): every
  ``*.curriculum.json`` found there becomes one set, with the same-basename
  ``*.content.json`` as its optional learner-content partner. Level/subject come
  from the taxonomy file itself. Adding a subject or level is therefore a data
  change, never a code change, and needs no manifest edit.

Taxonomy files are a faithful NaCCA extract and are never hand-edited. Content
files hold the learner notes keyed by indicator code, and are the only place
notes come from - see ``lessons/curriculum.py`` for the contract, the validation
rules and the review rules (an edit to reviewed content sends it back to draft).
"""

import json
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
    CurriculumStrand,
    CurriculumSubject,
    CurriculumSubStrand,
)

DEFAULT_INDEX = (
    Path(__file__).resolve().parent.parent.parent / 'data' / 'curriculum' / 'index.json'
)

# Drop-in folder for new curriculum sets. A developer adds
# ``<name>.curriculum.json`` (plus the optional ``<name>.content.json`` with the
# same basename) here and the ``--auto`` mode picks it up with no manifest edit.
# Taxonomy files stay self-describing: each one declares "subject" + "level".
DEFAULT_AUTO_DIR = (
    Path(__file__).resolve().parent.parent.parent / 'data' / 'curriculum' / 'auto'
)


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
        parser.add_argument('--subject', type=str, help='Only seed the set for this subject name.')
        parser.add_argument('--file', type=str, help='Seed a single taxonomy file, bypassing the index.')
        parser.add_argument('--content-file', type=str, help='Content file to pair with --file.')
        parser.add_argument(
            '--auto',
            action='store_true',
            help=(
                'Discover *.curriculum.json files under lessons/data/curriculum/auto/ '
                'instead of reading index.json. The optional learner-content partner '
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
            '--dry-run',
            action='store_true',
            help='Validate and report without writing anything to the database.',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        sets = self._resolve_sets(options)

        for set_spec in sets:
            self.stdout.write(self.style.NOTICE(
                f"\n=== {set_spec.get('level') or '?'} / {set_spec.get('subject') or '?'} ==="
            ))

            taxonomy_path = self._resolve_path(set_spec.get('taxonomy'), set_spec.get('_base'))
            taxonomy_data = self._load_json(taxonomy_path)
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

    def _resolve_auto_sets(self, options):
        """Build set specs by scanning the drop-in folder for taxonomy files.

        Each ``*.curriculum.json`` becomes one set; its learner-content partner is
        the same basename with a ``.content.json`` extension when present. Level
        and subject come from the taxonomy file itself (``seed_curriculum --file``
        already treats them as the source of truth), so ``--level``/``--subject``
        act as optional filters here rather than required input. Empty folder is
        a clean no-op so every deploy can run ``--auto`` unconditionally.
        """
        auto_dir = Path(options.get('auto_dir') or DEFAULT_AUTO_DIR)
        if not auto_dir.is_dir():
            self.stdout.write(self.style.WARNING(
                f'  auto-dir {auto_dir} not found; nothing to seed.'
            ))
            return []

        level_filter = str(options.get('level') or '').strip().lower()
        subject_filter = str(options.get('subject') or '').strip().lower()

        sets = []
        for taxonomy_path in sorted(auto_dir.glob('*.curriculum.json')):
            try:
                data = self._load_json(taxonomy_path)
            except CommandError as exc:
                self.stdout.write(self.style.WARNING(f'  skipping {taxonomy_path.name}: {exc}'))
                continue
            level = str(data.get('level') or '').strip()
            subject = str(data.get('subject') or '').strip()
            if level_filter and level.lower() != level_filter:
                continue
            if subject_filter and subject.lower() != subject_filter:
                continue
            content_path = taxonomy_path.with_name(
                taxonomy_path.name[: -len('.curriculum.json')] + '.content.json'
            ) if taxonomy_path.name.endswith('.curriculum.json') else taxonomy_path.with_suffix('.content.json')
            sets.append({
                'level': level,
                'subject': subject,
                'notes_mode': data.get('notes_mode'),
                'period_minutes': data.get('period_minutes'),
                'taxonomy': str(taxonomy_path),
                'content': str(content_path) if content_path.is_file() else None,
                '_base': None,
            })

        if not sets:
            self.stdout.write(self.style.WARNING(
                '  auto-dir holds no matching *.curriculum.json files; nothing to seed.'
            ))
        return sets

    def _resolve_sets(self, options):
        """
        Returns the (level, subject) sets to seed: an explicit taxonomy file, the
        ``--auto`` drop-in folder, or the manifest filtered by --level/--subject.
        """
        if options.get('file'):
            data = self._load_json(Path(options['file']))
            return [{
                'level': data.get('level', ''),
                'subject': data.get('subject', ''),
                'taxonomy': options['file'],
                'content': options.get('content_file'),
                '_base': None,
            }]

        if options.get('auto'):
            return self._resolve_auto_sets(options)

        index_path = Path(options['index'])
        index_data = self._load_json(index_path)
        sets = []
        for set_spec in index_data.get('sets', []):
            if options.get('level') and set_spec.get('level') != options['level']:
                continue
            if options.get('subject') and set_spec.get('subject') != options['subject']:
                continue
            entry = dict(set_spec)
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
        if not candidate.exists():
            raise CommandError(f'Curriculum file not found: {candidate}')
        return candidate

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
            'country': data.get('country', 'Ghana'),
            'framework': data.get('curriculum_framework', 'NaCCA 2019'),
        }
        if str(data.get('subject_code') or '').strip():
            subject_defaults['code'] = str(data['subject_code']).strip()
        subject, _ = CurriculumSubject.objects.update_or_create(
            name=subject_name, defaults=subject_defaults
        )

        level_defaults = {}
        if str(data.get('level_code') or '').strip():
            level_defaults['code'] = str(data['level_code']).strip()
        level, _ = CurriculumLevel.objects.update_or_create(
            name=level_name, defaults=level_defaults
        )

        for strand_dict in data.get('strands', []):
            strand_code = str(strand_dict.get('code') or '').strip()
            strand_name = str(strand_dict.get('name') or '').strip()
            if not strand_code:
                raise CommandError(f'A strand in {subject_name}/{level_name} has no code.')

            strand, _ = CurriculumStrand.objects.update_or_create(
                subject=subject, level=level, code=strand_code,
                defaults={'name': strand_name},
            )
            counts['strands'] += 1

            for sub_strand_dict in strand_dict.get('sub_strands', []):
                sub_strand_code = str(sub_strand_dict.get('code') or '').strip()
                sub_strand_name = str(sub_strand_dict.get('name') or '').strip()
                if not sub_strand_code:
                    raise CommandError(f'Sub-strand {strand_code} has no code.')

                sub_strand, _ = CurriculumSubStrand.objects.update_or_create(
                    strand=strand, code=sub_strand_code,
                    defaults={'name': sub_strand_name},
                )
                counts['sub_strands'] += 1

                for cs_dict in sub_strand_dict.get('content_standards', []):
                    cs_code = str(cs_dict.get('code') or '').strip()
                    if not cs_code:
                        raise CommandError(f'Content standard in {sub_strand_code} has no code.')

                    content_standard, _ = CurriculumContentStandard.objects.update_or_create(
                        sub_strand=sub_strand, code=cs_code,
                        defaults={'description': str(cs_dict.get('description') or '').strip()},
                    )
                    counts['content_standards'] += 1

                    for ind_dict in cs_dict.get('indicators', []):
                        ind_code = str(ind_dict.get('code') or '').strip()
                        if not ind_code:
                            raise CommandError(f'An indicator in {cs_code} has no code.')

                        CurriculumIndicator.objects.update_or_create(
                            content_standard=content_standard,
                            code=ind_code,
                            defaults={
                                'description': str(ind_dict.get('description') or '').strip(),
                                'core_competencies': self._clean_strings(ind_dict.get('core_competencies')),
                                'subject_specific_practices': self._clean_strings(
                                    ind_dict.get('subject_specific_practices')
                                ),
                                'exemplars': self._clean_strings(ind_dict.get('exemplars')),
                            },
                        )
                        counts['indicators'] += 1

        return counts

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
