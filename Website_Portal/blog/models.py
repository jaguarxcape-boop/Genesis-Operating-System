import uuid
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.urls import reverse
from django.utils.text import slugify
from django.utils import timezone


class BlogCategory(models.Model):
    """Categories for organizing blog posts (e.g., NaCCA Curriculum, Teaching Tips)."""

    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=100, unique=True, blank=True)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Blog Category'
        verbose_name_plural = 'Blog Categories'
        ordering = ['name']

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name

    def get_absolute_url(self):
        return reverse('blog:category_detail', kwargs={'slug': self.slug})


class BlogTag(models.Model):
    """Tags for cross-referencing blog posts (e.g., #NaCCA, #Basic5, #LessonPlanning)."""

    name = models.CharField(max_length=50, unique=True)
    slug = models.SlugField(max_length=50, unique=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Blog Tag'
        verbose_name_plural = 'Blog Tags'
        ordering = ['name']

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


RESERVED_POST_SLUGS = {'category', 'preview'}


class BlogPostQuerySet(models.QuerySet):
    def published(self):
        return self.filter(
            status=BlogPost.STATUS_PUBLISHED,
            is_published=True,
            published_at__lte=timezone.now(),
        )


class BlogPost(models.Model):
    """
    SEO-optimized blog post model for the GenesisOs AI Coach blog.
    Educates readers on the NaCCA curriculum and related teaching topics.
    """

    STATUS_DRAFT = 'draft'
    STATUS_PUBLISHED = 'published'
    STATUS_CHOICES = [
        (STATUS_DRAFT, 'Draft'),
        (STATUS_PUBLISHED, 'Published'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=200, unique=True, blank=True)
    excerpt = models.TextField(max_length=300, blank=True,
                               help_text='Short summary for search results and social sharing.')
    content = models.TextField(
        help_text='Full article body. Supports paragraphs, headings, and lists.'
    )
    cover_image = models.ImageField(
        upload_to='blog/covers/',
        blank=True,
        null=True,
        help_text='Uploaded cover image (Cloudinary in production). Takes precedence over Featured Image URL.',
    )
    featured_image = models.URLField(blank=True,
                                     help_text='Open Graph / Twitter card image URL.')
    category = models.ForeignKey(
        BlogCategory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='posts',
    )
    tags = models.ManyToManyField(BlogTag, blank=True, related_name='posts')
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='blog_posts',
    )
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default=STATUS_DRAFT)
    is_published = models.BooleanField(default=False)
    published_at = models.DateTimeField(null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    # SEO fields
    seo_title = models.CharField(max_length=200, blank=True,
                                 help_text='Overrides the HTML <title> for SEO.')
    seo_description = models.CharField(max_length=320, blank=True,
                                       help_text='Overrides the meta description for SEO.')
    seo_keywords = models.CharField(max_length=300, blank=True,
                                    help_text='Comma-separated keywords.')
    canonical_url = models.URLField(blank=True,
                                    help_text='Canonical URL if this post is syndicated elsewhere.')
    reading_time = models.PositiveIntegerField(
        null=True,
        blank=True,
        default=None,
        help_text='Estimated reading time in minutes (leave blank to auto-calculate from word count).',
    )

    class Meta:
        verbose_name = 'Blog Post'
        verbose_name_plural = 'Blog Posts'
        ordering = ['-published_at', '-created_at']
        indexes = [
            models.Index(fields=['status', 'is_published', '-published_at']),
            models.Index(fields=['slug']),
        ]

    objects = BlogPostQuerySet.as_manager()

    def clean(self):
        super().clean()
        if self.slug in RESERVED_POST_SLUGS:
            raise ValidationError({'slug': 'This slug is reserved.'})

    def _generate_unique_slug(self):
        base = slugify(self.title)[:190] or 'post'
        if base in RESERVED_POST_SLUGS:
            base = f'{base}-post'
        slug, n = base, 2
        while BlogPost.objects.filter(slug=slug).exclude(pk=self.pk).exists():
            slug = f'{base}-{n}'
            n += 1
        return slug

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = self._generate_unique_slug()
        # Single source of truth: keep legacy is_published synchronized with status.
        self.is_published = self.status == self.STATUS_PUBLISHED
        if self.status == self.STATUS_PUBLISHED and not self.published_at:
            self.published_at = timezone.now()
        if not self.reading_time and self.content:
            from .markdown_renderer import estimate_reading_time
            self.reading_time = estimate_reading_time(self.content)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.title

    def get_absolute_url(self):
        return reverse('blog:post_detail', kwargs={'slug': self.slug})

    @property
    def meta_title(self):
        return self.seo_title or self.title

    @property
    def meta_description(self):
        if self.seo_description:
            return self.seo_description
        if self.excerpt:
            return self.excerpt
        from .markdown_renderer import strip_markdown_plain
        return strip_markdown_plain(self.content)[:160]

    @property
    def resolved_featured_image(self):
        if self.cover_image:
            try:
                return self.cover_image.url
            except ValueError:
                pass
        return self.featured_image or ''

    @property
    def publish_state(self):
        if self.status != self.STATUS_PUBLISHED:
            return 'Draft'
        if self.published_at and self.published_at > timezone.now():
            return 'Scheduled'
        return 'Published'

    @property
    def is_live(self):
        return (
            self.status == self.STATUS_PUBLISHED
            and self.is_published
            and (self.published_at is None or self.published_at <= timezone.now())
        )
