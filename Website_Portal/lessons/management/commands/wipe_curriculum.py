"""Safely remove the curriculum tree before reseeding it."""

from collections import defaultdict

from django.core.cache import cache
from django.core.management.base import BaseCommand, CommandError
from django.db import router, transaction
from django.db.models.deletion import Collector

from lessons.models import (
    CurriculumContentStandard,
    CurriculumIndicator,
    CurriculumLevel,
    CurriculumStrand,
    CurriculumSubject,
    CurriculumSubStrand,
)
from lessons.curriculum_cache import bump_curriculum_version


CURRICULUM_MODELS = {
    CurriculumSubject,
    CurriculumLevel,
    CurriculumStrand,
    CurriculumSubStrand,
    CurriculumContentStandard,
    CurriculumIndicator,
}


def collect_curriculum_deletions(using):
    """Collect curriculum roots and every row Django would cascade-delete."""
    collector = Collector(using=using)
    for model in (CurriculumSubject, CurriculumLevel):
        queryset = model._base_manager.using(using).all()
        if queryset.exists():
            collector.collect(queryset)
    return collector


def deletion_counts(collector):
    counts = defaultdict(int)
    for model, objects in collector.data.items():
        counts[model] += len(objects)
    for queryset in collector.fast_deletes:
        counts[queryset.model] += queryset.count()
    return counts


class Command(BaseCommand):
    help = (
        'Delete all curriculum subjects, levels, and their taxonomy. '
        'Dry-run by default; linked generated content requires explicit approval.'
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--database',
            default=router.db_for_write(CurriculumSubject),
            help='Database alias to wipe (defaults to the curriculum write database).',
        )
        parser.add_argument(
            '--execute',
            action='store_true',
            help='Perform the deletion. Without this flag, only show the deletion plan.',
        )
        parser.add_argument(
            '--delete-linked-records',
            action='store_true',
            help=(
                'Allow Django to cascade-delete records linked to indicators, such as '
                'generated lesson plans and assessment questions.'
            ),
        )
        parser.add_argument(
            '--noinput',
            '--no-input',
            action='store_true',
            dest='noinput',
            help=(
                'Skip the interactive confirmation for a noninteractive staging job. '
                'Use only together with --execute.'
            ),
        )

    def handle(self, *args, **options):
        using = options['database']
        collector = collect_curriculum_deletions(using)
        counts = deletion_counts(collector)

        if not counts:
            self.stdout.write(self.style.SUCCESS('No curriculum records found; nothing to wipe.'))
            return

        self.stdout.write(f'Database alias: {using}')
        self.stdout.write('Rows Django would delete:')
        for model, count in sorted(counts.items(), key=lambda item: item[0]._meta.label_lower):
            label = model._meta.label
            if model not in CURRICULUM_MODELS:
                label += ' (linked data)'
            self.stdout.write(f'  {label}: {count}')

        linked_counts = {
            model: count
            for model, count in counts.items()
            if model not in CURRICULUM_MODELS and count
        }

        if not options['execute']:
            self.stdout.write(self.style.WARNING(
                'Dry run only. Nothing was deleted. Add --execute to continue.'
            ))
            return

        if linked_counts and not options['delete_linked_records']:
            linked_labels = ', '.join(
                f'{model._meta.label} ({count})'
                for model, count in sorted(linked_counts.items(), key=lambda item: item[0]._meta.label_lower)
            )
            raise CommandError(
                'Wiping curriculum would also delete linked records: '
                f'{linked_labels}. Review the dry-run output, then pass '
                '--delete-linked-records to explicitly allow those cascades.'
            )

        if options['noinput']:
            self.stdout.write(self.style.WARNING(
                'Interactive confirmation skipped by --noinput.'
            ))
        else:
            try:
                confirmation = input(
                    'This permanently deletes curriculum rows. '
                    'Type WIPE CURRICULUM to confirm: '
                )
            except EOFError as exc:
                raise CommandError(
                    'No interactive input is available. Re-run with --noinput '
                    'from a trusted staging job after reviewing the dry-run output.'
                ) from exc
            if confirmation.strip() != 'WIPE CURRICULUM':
                raise CommandError('Confirmation did not match; no records were deleted.')

        with transaction.atomic(using=using):
            # Recollect inside the transaction so the deletion plan reflects the
            # database state at the moment the wipe starts.
            current_collector = collect_curriculum_deletions(using)
            current_counts = deletion_counts(current_collector)
            current_linked = {
                model: count
                for model, count in current_counts.items()
                if model not in CURRICULUM_MODELS and count
            }
            if current_linked and not options['delete_linked_records']:
                raise CommandError(
                    'Linked records appeared after the dry run. Re-run the command '
                    'and review its updated deletion plan.'
                )
            current_collector.delete()
            cache.delete('curriculum_search_index_v1')
            bump_curriculum_version()

        total = sum(current_counts.values())
        self.stdout.write(self.style.SUCCESS(
            f'Curriculum wipe complete. Django deleted {total} rows across '
            f'{len(current_counts)} model tables. The server search-index cache was cleared. '
            'Run your existing curriculum seeder next.'
        ))
        self.stdout.write(self.style.WARNING(
            'After reseeding, close old Learn tabs before checking the assessment search; '
            'a browser tab may still hold its sessionStorage search index.'
        ))
