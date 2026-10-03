"""
Backwards-compatible alias for ``seed_curriculum``.
The Basic 5 Science pipeline predates the generic corpus, but older tooling and
the regression tests still call this command by name. It now seeds the canonical
Basic 5 Science set from ``lessons/data/curriculum/upper-primary/science/`` -
grouped by department and subject - so there is exactly one ingestion path to
maintain - adding another subject or level never touches code.
"""

from pathlib import Path



from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError

CORPUS_DIR = Path(__file__).resolve().parent.parent.parent / 'data' / 'curriculum'


class Command(BaseCommand):
    help = 'Seeds the Basic 5 Science curriculum set (alias for seed_curriculum).'

    def add_arguments(self, parser):
        parser.add_argument('--file', type=str, help='Override the taxonomy file path.')
        parser.add_argument('--content-file', type=str, help='Override the learner content file path.')
        parser.add_argument('--dry-run', action='store_true', help='Validate and report only.')

    def handle(self, *args, **options):
        taxonomy = (
            Path(options['file']) if options.get('file')
            else CORPUS_DIR / 'upper-primary' / 'science' / 'basic-5.curriculum.json'
        )
        content = (
            Path(options['content_file']) if options.get('content_file')
            else CORPUS_DIR / 'upper-primary' / 'science' / 'basic-5.content.json'
        )

        if not taxonomy.exists():
            raise CommandError(
                f'Basic 5 Science taxonomy not found at {taxonomy}. '
                'Expected it under lessons/data/curriculum/upper-primary/science/ (see index.json).'
            )

        call_command(
            'seed_curriculum',
            file=str(taxonomy),
            content_file=str(content) if content.exists() else None,
            dry_run=options['dry_run'],
            stdout=self.stdout,
            stderr=self.stderr,
        )
