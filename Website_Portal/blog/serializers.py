from rest_framework import serializers
from .models import BlogPost, BlogCategory, BlogTag


class BlogTagSerializer(serializers.ModelSerializer):
    class Meta:
        model = BlogTag
        fields = ('id', 'name', 'slug')


class BlogCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = BlogCategory
        fields = ('id', 'name', 'slug', 'description')


class BlogCategoryWithCountSerializer(BlogCategorySerializer):
    post_count = serializers.IntegerField(read_only=True)

    class Meta(BlogCategorySerializer.Meta):
        fields = ('id', 'name', 'slug', 'description', 'post_count')


class BlogPostSerializer(serializers.ModelSerializer):
    category = BlogCategorySerializer(read_only=True)
    tags = BlogTagSerializer(many=True, read_only=True)
    author_name = serializers.SerializerMethodField()
    featured_image = serializers.SerializerMethodField()
    url = serializers.SerializerMethodField()

    class Meta:
        model = BlogPost
        fields = (
            'id', 'title', 'slug', 'excerpt', 'content', 'featured_image',
            'category', 'tags', 'author_name', 'status', 'is_published',
            'published_at', 'created_at', 'updated_at', 'seo_title',
            'seo_description', 'seo_keywords', 'canonical_url', 'reading_time',
            'url',
        )

    def get_featured_image(self, obj):
        return obj.resolved_featured_image

    def get_author_name(self, obj):
        if obj.author:
            return obj.author.get_full_name() or obj.author.username
        return None

    def get_url(self, obj):
        request = self.context.get('request')
        if request:
            return request.build_absolute_uri(obj.get_absolute_url())
        return obj.get_absolute_url()


class BlogPostSummarySerializer(BlogPostSerializer):
    class Meta(BlogPostSerializer.Meta):
        fields = (
            'id', 'title', 'slug', 'excerpt', 'featured_image',
            'category', 'tags', 'author_name', 'published_at',
            'reading_time', 'url',
        )
