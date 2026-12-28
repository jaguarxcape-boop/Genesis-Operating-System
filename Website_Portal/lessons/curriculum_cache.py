import uuid

from django.core.cache import caches
from django.db import OperationalError, ProgrammingError


CURRICULUM_VERSION_CACHE_KEY = 'curriculum_dataset_version'


def bump_curriculum_version():
    """Create or replace the global curriculum dataset version."""
    from .models import CurriculumDatasetVersion

    version = uuid.uuid4()
    try:
        row, _ = CurriculumDatasetVersion.objects.update_or_create(
            singleton_key=1,
            defaults={'version': version},
        )
    except (OperationalError, ProgrammingError):
        return version
    try:
        cache = caches['curriculum']
        cache.clear()
    except KeyError:
        pass
    try:
        cache.delete('curriculum_search_index_v4')
        cache.delete('curriculum_search_index_v1')
    except Exception:
        pass
    return row.version


def get_curriculum_version():
    """Return the explicit database-backed curriculum version."""
    from .models import CurriculumDatasetVersion

    try:
        row = CurriculumDatasetVersion.objects.filter(singleton_key=1).first()
    except (OperationalError, ProgrammingError):
        return str(uuid.uuid4())
    if row:
        return str(row.version)
    row = CurriculumDatasetVersion.objects.create(singleton_key=1)
    return str(row.version)
