from django.contrib import admin
from django.contrib.admin.sites import AlreadyRegistered
from .models import BlogCategory, BlogTag, BlogPost


class StaffBlogAdminMixin:
    """Allows platform superusers and institutional staff (e.g. school admins) to manage blog content."""
    save_on_top = True

    def has_module_permission(self, request):
        return bool(request.user and request.user.is_authenticated and (request.user.is_staff or request.user.is_superuser))

    def has_view_permission(self, request, obj=None):
        return bool(request.user and request.user.is_authenticated and (request.user.is_staff or request.user.is_superuser))

    def has_add_permission(self, request):
        return bool(request.user and request.user.is_authenticated and (request.user.is_staff or request.user.is_superuser))

    def has_change_permission(self, request, obj=None):
        return bool(request.user and request.user.is_authenticated and (request.user.is_staff or request.user.is_superuser))

    def has_delete_permission(self, request, obj=None):
        return bool(request.user and request.user.is_authenticated and (request.user.is_superuser or (request.user.is_staff and getattr(request.user, 'role', '') == 'ADMIN')))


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
    list_display = ('title', 'category', 'status', 'is_published', 'published_at', 'reading_time')
    list_filter = ('status', 'is_published', 'category', 'tags', 'published_at')
    search_fields = ('title', 'excerpt', 'content', 'seo_title', 'seo_description')
    prepopulated_fields = {'slug': ('title',)}
    date_hierarchy = 'published_at'
    raw_id_fields = ('author',)
    filter_horizontal = ('tags',)
    fieldsets = (
        (None, {
            'fields': ('title', 'slug', 'excerpt', 'content', 'featured_image', 'author'),
        }),
        ('Classification', {
            'fields': ('category', 'tags'),
        }),
        ('Publishing', {
            'fields': ('status', 'is_published', 'published_at'),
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
