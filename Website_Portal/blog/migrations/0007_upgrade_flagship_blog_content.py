from django.db import migrations


def upgrade_flagship_content(apps, schema_editor):
    from blog.content_library import sync_flagship_posts

    BlogPost = apps.get_model('blog', 'BlogPost')
    BlogCategory = apps.get_model('blog', 'BlogCategory')
    BlogTag = apps.get_model('blog', 'BlogTag')
    sync_flagship_posts(BlogPost, BlogCategory, BlogTag)


class Migration(migrations.Migration):

    dependencies = [
        ('blog', '0006_alter_blogpost_reading_time'),
    ]

    operations = [
        migrations.RunPython(upgrade_flagship_content, migrations.RunPython.noop),
    ]
