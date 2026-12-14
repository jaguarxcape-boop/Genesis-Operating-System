import uuid
from django.db import migrations
from django.utils.text import slugify
from django.utils import timezone


def seed_blog_content(apps, schema_editor):
    BlogCategory = apps.get_model('blog', 'BlogCategory')
    BlogTag = apps.get_model('blog', 'BlogTag')
    BlogPost = apps.get_model('blog', 'BlogPost')

    nacca_cat, _ = BlogCategory.objects.get_or_create(
        name='NaCCA Curriculum',
        slug='nacca-curriculum',
        defaults={'description': 'Articles about the Ghana NaCCA curriculum.'},
    )
    lesson_cat, _ = BlogCategory.objects.get_or_create(
        name='Lesson Planning',
        slug='lesson-planning',
        defaults={'description': 'Guides for writing effective lesson plans.'},
    )
    ai_cat, _ = BlogCategory.objects.get_or_create(
        name='AI & Teaching',
        slug='ai-teaching',
        defaults={'description': 'How AI supports Ghanaian teachers.'},
    )

    tags = {}
    for tag_name in ['NaCCA', 'Basic 5', 'JHS', 'Lesson Planning', 'AI', 'Ghana Education', 'Curriculum', 'Teaching Tips', 'Science']:
        tag, _ = BlogTag.objects.get_or_create(name=tag_name, slug=slugify(tag_name))
        tags[tag_name] = tag

    now = timezone.now()

    posts = [
        {
            'title': 'Understanding the NaCCA Curriculum: A Complete Guide for Ghanaian Basic School Teachers',
            'slug': 'understanding-nacca-curriculum',
            'excerpt': 'Everything Ghanaian teachers need to know about the NaCCA curriculum.',
            'content': '# Understanding the NaCCA Curriculum\n\nThe Ghana National Council for Curriculum and Assessment (NaCCA) curriculum is the national standards-based curriculum for basic schools in Ghana.\n\n## What Is NaCCA?\n\nNaCCA develops curriculum and assessment standards for pre-tertiary schools in Ghana. The standards-based curriculum focuses on standards-based learning, core competencies, differentiated learning, and assessment for learning.\n\n## How GenesisOs AI Coach Helps\n\nGenesisOs AI Coach maps every plan to specific NaCCA indicators and suggests teaching activities aligned with exemplars.\n\n[Try GenesisOs AI Coach](https://learn.genesisengine.org/).',
            'featured_image': 'https://genesisengine.org/og-image.png',
            'category': nacca_cat,
            'tags': ['NaCCA', 'Ghana Education', 'Curriculum'],
            'seo_title': 'Understanding the NaCCA Curriculum: Guide for Ghanaian Teachers',
            'seo_description': 'Complete guide to the NaCCA curriculum for Ghanaian basic school teachers.',
            'seo_keywords': 'NaCCA curriculum, Ghana education, basic school curriculum, Ghanaian teachers',
            'reading_time': 8,
        },
        {
            'title': 'How to Write NaCCA-Aligned Lesson Plans in 5 Steps',
            'slug': 'nacca-aligned-lesson-plans',
            'excerpt': 'Step-by-step guide to writing NaCCA-aligned lesson plans.',
            'content': '# How to Write NaCCA-Aligned Lesson Plans\n\n1. Identify the indicator\n2. Define learning objectives\n3. Plan teaching activities\n4. Prepare resources\n5. Plan assessment\n\n[Create a lesson plan](https://learn.genesisengine.org/create).',
            'featured_image': 'https://genesisengine.org/og-image.png',
            'category': lesson_cat,
            'tags': ['Lesson Planning', 'NaCCA', 'Teaching Tips'],
            'seo_title': 'How to Write NaCCA-Aligned Lesson Plans in 5 Steps',
            'seo_description': 'Step-by-step guide to writing NaCCA-aligned lesson plans for Ghanaian teachers.',
            'seo_keywords': 'NaCCA lesson plans, lesson planning Ghana, NaCCA aligned',
            'reading_time': 6,
        },
        {
            'title': 'NaCCA Basic 5 Science Indicators: Complete Breakdown for Teachers',
            'slug': 'nacca-basic-5-science-indicators',
            'excerpt': 'Breakdown of all NaCCA Basic 5 Science indicators by strand.',
            'content': '# NaCCA Basic 5 Science Indicators\n\n## Strand: Diversity of Matter (B5.1)\n\n### B5.1.1.1.1 — Classify materials as living and non-living things\n\nTeaching tip: Use a nature walk around the school.\n\n## Strand: Systems (B5.2)\n\n### B5.2.1.1.1 — Describe the human digestive system\n\nTeaching tip: Use a diagram of the digestive system.\n\n[Generate a plan](https://learn.genesisengine.org/create?type=lesson_plan).',
            'featured_image': 'https://genesisengine.org/og-image.png',
            'category': nacca_cat,
            'tags': ['Basic 5', 'NaCCA', 'Science', 'Curriculum'],
            'seo_title': 'NaCCA Basic 5 Science Indicators — Complete Breakdown',
            'seo_description': 'Breakdown of NaCCA Basic 5 Science indicators with teaching tips.',
            'seo_keywords': 'NaCCA Basic 5 Science, Ghana science curriculum, Basic 5 indicators',
            'reading_time': 10,
        },
        {
            'title': 'Using AI to Generate NaCCA-Compliant Teaching Materials',
            'slug': 'ai-nacca-teaching-materials',
            'excerpt': 'How Ghanaian teachers can use AI to create NaCCA-compliant materials.',
            'content': '# Using AI for NaCCA-Compliant Materials\n\nNaCCA-compliant AI should reference specific indicators, use Ghanaian context, build core competencies, and include exemplars.\n\n[Visit GenesisOs AI Coach](https://learn.genesisengine.org/).',
            'featured_image': 'https://genesisengine.org/og-image.png',
            'category': ai_cat,
            'tags': ['AI', 'NaCCA', 'Teaching Tips', 'Ghana Education'],
            'seo_title': 'Using AI to Generate NaCCA-Compliant Teaching Materials',
            'seo_description': 'How Ghanaian teachers can use AI to create NaCCA-compliant lesson plans and assessments.',
            'seo_keywords': 'AI teaching Ghana, NaCCA compliant materials, AI lesson plans Ghana',
            'reading_time': 7,
        },
        {
            'title': 'NaCCA vs Old Curriculum: What Changed for JHS Teachers',
            'slug': 'nacca-vs-old-curriculum-jhs',
            'excerpt': 'Comparison of NaCCA vs old curriculum for JHS teachers.',
            'content': '# NaCCA vs Old Curriculum\n\n## Old Curriculum\nTopics, objectives, content-heavy, exam-driven, teacher-centered.\n\n## NaCCA Curriculum\nStrands, indicators, competency-based, continuous assessment, learner-centered.\n\n[Start planning](https://learn.genesisengine.org/create).',
            'featured_image': 'https://genesisengine.org/og-image.png',
            'category': nacca_cat,
            'tags': ['JHS', 'NaCCA', 'Curriculum', 'Ghana Education'],
            'seo_title': 'NaCCA vs Old Curriculum: What Changed for JHS Teachers',
            'seo_description': 'Comparison of NaCCA standards-based curriculum vs old objective-based curriculum for Ghanaian JHS teachers.',
            'seo_keywords': 'NaCCA vs old curriculum, JHS curriculum Ghana, NaCCA JHS',
            'reading_time': 8,
        },
    ]

    for post_data in posts:
        post_tags = post_data.pop('tags')
        category = post_data.pop('category')
        post_data['category'] = category
        post_data['status'] = 'published'
        post_data['is_published'] = True
        post_data['published_at'] = now

        post, created = BlogPost.objects.get_or_create(
            slug=post_data['slug'],
            defaults=post_data,
        )
        if created:
            for tag_name in post_tags:
                post.tags.add(tags[tag_name])


def unseed_blog_content(apps, schema_editor):
    BlogPost = apps.get_model('blog', 'BlogPost')
    BlogCategory = apps.get_model('blog', 'BlogCategory')
    BlogTag = apps.get_model('blog', 'BlogTag')

    slugs = [
        'understanding-nacca-curriculum',
        'nacca-aligned-lesson-plans',
        'nacca-basic-5-science-indicators',
        'ai-nacca-teaching-materials',
        'nacca-vs-old-curriculum-jhs',
    ]
    BlogPost.objects.filter(slug__in=slugs).delete()

    BlogCategory.objects.filter(
        slug__in=['nacca-curriculum', 'lesson-planning', 'ai-teaching']
    ).delete()
    BlogTag.objects.filter(
        slug__in=[
            'nacca', 'basic-5', 'jhs', 'lesson-planning', 'ai',
            'ghana-education', 'curriculum', 'teaching-tips',
        ]
    ).delete()


class Migration(migrations.Migration):

    dependencies = [
        ('blog', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(seed_blog_content, unseed_blog_content),
    ]