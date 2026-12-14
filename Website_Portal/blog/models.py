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


RESERVED_POST_SLUGS = {'category'}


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
    reading_time = models.PositiveIntegerField(default=5, blank=True,
                                               help_text='Estimated reading time in minutes (auto-calculated if blank).')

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
        if self.status == self.STATUS_PUBLISHED and self.is_published and not self.published_at:
            self.published_at = timezone.now()
        if (not self.reading_time or self.reading_time == 0) and self.content:
            word_count = len(self.content.split())
            self.reading_time = max(1, round(word_count / 200))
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
        return self.seo_description or self.excerpt or self.content[:160]

    @property
    def is_live(self):
        return self.status == self.STATUS_PUBLISHED and self.is_published
