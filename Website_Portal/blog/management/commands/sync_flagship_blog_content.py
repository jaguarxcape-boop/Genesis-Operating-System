from django.core.management.base import BaseCommand

from blog.content_library import sync_flagship_posts
from blog.models import BlogCategory, BlogPost, BlogTag


class Command(BaseCommand):
    help = 'Idempotently create or upgrade the 5 flagship NaCCA blog articles.'

    def handle(self, *args, **options):
        results = sync_flagship_posts(BlogPost, BlogCategory, BlogTag)
        for slug, reading_time, created in results:
            action = 'Created' if created else 'Updated'
            self.stdout.write(
                self.style.SUCCESS(f'{action}: {slug} ({reading_time} min read)')
            )
