from django.contrib import admin
from django.contrib.admin.sites import AlreadyRegistered
from django.db.models import F
from django.db.models.functions import Coalesce
from django.urls import reverse
from django.utils import timezone
from django.utils.html import format_html

from .models import BlogCategory, BlogPost, BlogTag


BLOG_EDITORS_GROUP = 'Blog Editors'


def is_platform_blog_editor(user):
    """
    Allow platform superusers or platform-level staff (school_id is None) who
    either belong to the 'Blog Editors' group or hold blog model permissions.
    Tenant school admins/staff (school_id set) are explicitly denied.
    """
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True
    if not user.is_staff or getattr(user, 'school_id', None) is not None:
        return False
    if user.groups.filter(name=BLOG_EDITORS_GROUP).exists():
        return True
    return user.has_module_perms('blog')


class StaffBlogAdminMixin:
    """Restricts platform blog administration to superusers and platform blog editors."""

    save_on_top = True

    def _has_platform_access(self, request):
        return is_platform_blog_editor(request.user)

    def _has_model_perm(self, request, action):
        user = request.user
        if not self._has_platform_access(request):
            return False
        if user.is_superuser:
            return True
        if user.groups.filter(name=BLOG_EDITORS_GROUP).exists():
            return action != 'delete' or user.has_perm(
                f'{self.opts.app_label}.delete_{self.opts.model_name}'
            )
        return user.has_perm(f'{self.opts.app_label}.{action}_{self.opts.model_name}')

    def has_module_permission(self, request):
        return self._has_platform_access(request)

    def has_view_permission(self, request, obj=None):
        return self._has_model_perm(request, 'view') or self._has_model_perm(request, 'change')

    def has_add_permission(self, request):
        return self._has_model_perm(request, 'add')

    def has_change_permission(self, request, obj=None):
        return self._has_model_perm(request, 'change')

    def has_delete_permission(self, request, obj=None):
        return self._has_model_perm(request, 'delete')


class BlogCategoryAdmin(StaffBlogAdminMixin, admin.ModelAdmin):
    list_display = ('name', 'slug', 'created_at')
    list_filter = ('created_at',)
    search_fields = ('name', 'description')
    prepopulated_fields = {'slug': ('name',)}


class BlogTagAdmin(StaffBlogAdminMixin, admin.ModelAdmin):
    list_display = ('name', 'slug', 'created_at')
    search_fields = ('name',)
    prepopulated_fields = {'slug': ('name',)}


class BlogPostAdmin(StaffBlogAdminMixin, admin.ModelAdmin):
    list_display = ('title', 'category', 'publish_state_badge', 'published_at', 'reading_time', 'preview_link')
    list_filter = ('status', 'category', 'tags', 'published_at')
    search_fields = ('title', 'excerpt', 'content', 'seo_title', 'seo_description')
    prepopulated_fields = {'slug': ('title',)}
    date_hierarchy = 'published_at'
    raw_id_fields = ('author',)
    filter_horizontal = ('tags',)
    readonly_fields = ('cover_image_preview', 'preview_link')
    actions = ('publish_selected', 'unpublish_selected')
    fieldsets = (
        (None, {
            'fields': ('title', 'slug', 'excerpt', 'content', 'cover_image', 'cover_image_preview', 'featured_image', 'author'),
        }),
        ('Classification', {
            'fields': ('category', 'tags'),
        }),
        ('Publishing', {
            'fields': ('status', 'published_at', 'preview_link'),
        }),
        ('SEO', {
            'fields': ('seo_title', 'seo_description', 'seo_keywords', 'canonical_url', 'reading_time'),
            'classes': ('collapse',),
        }),
    )

    class Media:
        css = {
            'all': ('blog/css/admin_blog_editor.css',)
        }
        js = (
            'blog/js/admin_blog_editor.js',
        )

    @admin.display(description='State', ordering='status')
    def publish_state_badge(self, obj):
        state = obj.publish_state
        palette = {
            'Published': ('#dcfce7', '#166534'),
            'Scheduled': ('#fef3c7', '#92400e'),
            'Draft': ('#f1f5f9', '#475569'),
        }
        bg, fg = palette.get(state, ('#f1f5f9', '#475569'))
        return format_html(
            '<span style="display:inline-block;padding:2px 8px;border-radius:9999px;'
            'font-size:11px;font-weight:700;background:{};color:{};">{}</span>',
            bg, fg, state,
        )

    @admin.display(description='Cover preview')
    def cover_image_preview(self, obj):
        url = obj.resolved_featured_image if obj else ''
        if not url:
            return 'No cover image set.'
        return format_html(
            '<img src="{}" alt="" style="max-height:140px;max-width:260px;'
            'border-radius:8px;border:1px solid #cbd5e1;object-fit:cover;" />',
            url,
        )

    @admin.display(description='Preview')
    def preview_link(self, obj):
        if not obj or not obj.pk:
            return 'Save draft first to preview.'
        url = reverse('blog:post_preview', kwargs={'pk': obj.pk})
        return format_html(
            '<a href="{}" target="_blank" rel="noopener noreferrer" '
            'style="font-weight:600;">Open preview ↗</a>',
            url,
        )

    @admin.action(description='Publish selected blog posts')
    def publish_selected(self, request, queryset):
        now = timezone.now()
        updated = queryset.update(
            status=BlogPost.STATUS_PUBLISHED,
            is_published=True,
            published_at=Coalesce(F('published_at'), now),
        )
        self.message_user(request, f'{updated} post(s) published.')

    @admin.action(description='Move selected blog posts to Draft')
    def unpublish_selected(self, request, queryset):
        updated = queryset.update(
            status=BlogPost.STATUS_DRAFT,
            is_published=False,
        )
        self.message_user(request, f'{updated} post(s) moved to Draft.')

    def save_model(self, request, obj, form, change):
        if not obj.author_id:
            obj.author = request.user
        super().save_model(request, obj, form, change)


# Register models idempotently to avoid AlreadyRegistered errors
# when admin.py is imported more than once during Django startup.
for _model, _admin_class in (
    (BlogCategory, BlogCategoryAdmin),
    (BlogTag, BlogTagAdmin),
    (BlogPost, BlogPostAdmin),
):
    try:
        admin.site.register(_model, _admin_class)
    except AlreadyRegistered:
        admin.site.unregister(_model)
        admin.site.register(_model, _admin_class)
