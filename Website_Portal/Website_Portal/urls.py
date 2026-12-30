"""
URL configuration for Website_Portal project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.0/topics/http/urls/
"""
import logging
import hashlib
import json
import re
from pathlib import Path

from django.urls import reverse
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import path, include, re_path
from django.views.generic import TemplateView
from django.http import FileResponse, Http404, HttpResponse, JsonResponse
from django.utils.html import escape as html_escape
from xml.sax.saxutils import escape as xml_escape

logger = logging.getLogger(__name__)


def _slug(value):
    return re.sub(r'^-|-$', '', re.sub(r'[^a-z0-9]+', '-', str(value or '').strip().lower()))


def _public_lesson_metadata(path):
    from lessons.models import CurriculumIndicator, CurriculumStrand

    path = str(path or '').rstrip('/')
    if path == '/lesson-plans':
        return {
            'title': 'Ghana NaCCA Lesson Plans for Basic Schools | Genesis OS',
            'description': 'Browse Ghana NaCCA lesson plans for Basic School and JHS classrooms, aligned with national curriculum indicators.',
        }
    if path == '/lesson-plans/editorial-policy':
        return {
            'title': 'Curriculum Review and Corrections Policy | Genesis OS',
            'description': 'Learn how Genesis OS organises Ghana curriculum data, treats AI-generated plans and handles corrections.',
        }
    if path == '/plan' or path == '/lesson-planner':
        return {
            'title': 'NaCCA Lesson Plan Generator for Ghanaian Teachers | Genesis OS',
            'description': 'Create Ghana NaCCA-aligned weekly lesson plans, learner notes and teaching documents with Genesis OS.',
        }

    parts = [part for part in path.split('/') if part]
    if len(parts) < 3 or parts[0] != 'lesson-plans':
        return None

    pair_matches = CurriculumStrand.objects.select_related('subject', 'level').filter(
        subject__country='Ghana'
    )
    pair = next((
        strand for strand in pair_matches
        if _slug(strand.level.name) == parts[1] and _slug(strand.subject.name) == parts[2]
    ), None)
    if not pair:
        return None

    subject = pair.subject.name
    level = pair.level.name
    if len(parts) == 3:
        indicator_count = CurriculumIndicator.objects.filter(
            content_standard__sub_strand__strand__subject=pair.subject,
            content_standard__sub_strand__strand__level=pair.level,
        ).count()
        return {
            'title': f'{level} {subject} Lesson Plans | Genesis OS',
            'description': f'Create Ghana NaCCA-aligned {subject} lesson plans for {level} using {indicator_count} curriculum learning indicators.',
        }

    indicator_code = parts[3].replace('_', '.')
    indicator = CurriculumIndicator.objects.select_related(
        'content_standard',
        'content_standard__sub_strand__strand__subject',
        'content_standard__sub_strand__strand__level',
    ).filter(
        code__iexact=indicator_code,
        content_standard__sub_strand__strand__subject=pair.subject,
        content_standard__sub_strand__strand__level=pair.level,
    ).first()
    if not indicator:
        return None

    description = re.sub(r'\s+', ' ', indicator.description or '').strip()
    return {
        'title': f'{indicator.code} {subject} Lesson Plan Indicator | Genesis OS',
        'description': f'{level} {subject} lesson plan for NaCCA indicator {indicator.code}: {description}',
    }


def _inject_public_lesson_metadata(content, request, metadata):
    canonical = html_escape('https://genesisengine.org{}'.format(request.path.rstrip('/') or '/'))
    title = html_escape(metadata['title'])
    description = html_escape(metadata['description'])
    body = html_escape(re.sub(r'\s+', ' ', metadata['description']).strip())

    content = re.sub(r'<title>.*?</title>', f'<title>{title}</title>', content, flags=re.DOTALL | re.IGNORECASE)
    content = re.sub(r'<meta\s+name="title"[^>]*>', f'<meta name="title" content="{title}" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+name="description"[^>]*>', f'<meta name="description" content="{description}" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<link\s+rel="canonical"[^>]*>', f'<link rel="canonical" href="{canonical}" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+property="og:url"[^>]*>', f'<meta property="og:url" content="{canonical}" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+property="og:title"[^>]*>', f'<meta property="og:title" content="{title}" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+property="og:description"[^>]*>', f'<meta property="og:description" content="{description}" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+property="twitter:title"[^>]*>', f'<meta property="twitter:title" content="{title}" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+property="twitter:description"[^>]*>', f'<meta property="twitter:description" content="{description}" />', content, flags=re.IGNORECASE)

    fallback = (
        '<noscript><main><h1>{title}</h1><p>{body}</p>'
        '<p>Use the Genesis OS lesson planner to generate a plan for the selected NaCCA curriculum.</p></main></noscript>'
    ).format(title=title, body=body)
    content = content.replace('<div id="root"></div>', fallback + '<div id="root"></div>', 1)
    return content


def _learn_page_metadata(path):
    normalized_path = str(path or '/').rstrip('/') or '/'
    pages = {
        '/homepage': {
            'title': 'AI Coach overview temporarily unavailable | GenesisOs',
            'description': 'The AI Coach overview is temporarily unavailable. Open the workspace to create lesson plans and learner notes.',
            'robots': 'noindex,nofollow',
            'canonical_path': '/',
            'fallback': 'The AI Coach overview is temporarily unavailable.',
            'fallback_links': [('/', 'Open the AI Coach workspace')],
        },
        '/': {
            'title': 'Ghana NaCCA Lesson Plans & Learner Notes | GenesisOs AI Coach',
            'description': 'Create Ghana NaCCA-aligned lesson plans and learner notes for Basic Schools. Choose a material, select your curriculum, then review and edit your draft.',
            'robots': 'index,follow,max-image-preview:large',
            'fallback': 'Create NaCCA-aligned lesson plans and learner notes for Ghanaian Basic Schools. Choose a starting point, then review and edit your draft before using it.',
            'fallback_links': [('/guide', 'How it works'), ('/team', 'Meet the team'), ('/blog/', 'Blog')],
        },
        '/team': {
            'title': 'Meet the Team | GenesisOs AI Coach',
            'description': 'Meet the people building GenesisOs AI Coach, a curriculum-grounded teaching and learning assistant for Ghanaian schools.',
            'robots': 'index,follow,max-image-preview:large',
            'fallback': 'People building thoughtful, curriculum-grounded support for Ghanaian teachers and learners.',
            'fallback_links': [('/', 'GenesisOs AI Coach home')],
        },
        '/guide': {
            'title': 'How It Works | GenesisOs AI Coach',
            'description': 'See how GenesisOs AI Coach helps Ghanaian teachers move from curriculum selection to classroom-ready learning materials.',
            'robots': 'index,follow,max-image-preview:large',
            'fallback': 'Choose a lesson plan or learner notes, select a Basic School grade and NaCCA curriculum indicator, then review and export your draft.',
            'fallback_links': [('/', 'GenesisOs AI Coach home')],
        },
        '/create': {
            'title': 'Create Learning Materials | GenesisOs AI Coach',
            'description': 'Prepare Ghana NaCCA-aligned lesson plans and learner notes with GenesisOs AI Coach.',
            'robots': 'noindex,follow',
            'fallback': 'Create a lesson plan or learner notes with GenesisOs AI Coach.',
        },
        '/materials': {
            'title': 'Saved Learning Materials | GenesisOs AI Coach',
            'description': 'Review and manage lesson plans and learner notes created with GenesisOs AI Coach.',
            'robots': 'noindex,follow',
            'fallback': 'Review and manage learning materials saved in this browser.',
        },
        '/privacy': {
            'title': 'Privacy Policy | GenesisOs',
            'description': 'Read the GenesisOs Privacy Policy. Learn how we collect, use, and protect data for Ghanaian educational institutions.',
            'robots': 'noindex,follow',
            'fallback': 'Read the privacy information for GenesisOs AI Coach.',
        },
        '/plan': {
            'title': 'Create Learning Materials | GenesisOs AI Coach',
            'description': 'Prepare Ghana NaCCA-aligned lesson plans and learner notes with GenesisOs AI Coach.',
            'robots': 'noindex,follow',
            'canonical_path': '/create',
            'fallback': 'Create a lesson plan or learner notes with GenesisOs AI Coach.',
        },
    }
    metadata = pages.get(normalized_path)
    if metadata:
        return metadata
    return {
        'title': 'GenesisOs AI Coach | Ghana NaCCA lesson plans and learner notes',
        'description': 'Create Ghana NaCCA curriculum-grounded lesson plans and learner notes with GenesisOs AI Coach.',
        'robots': 'noindex,follow',
        'canonical_path': '/',
        'fallback': 'Create Ghana NaCCA curriculum-grounded lesson plans and learner notes.',
    }


def _inject_learn_page_metadata(content, request, metadata):
    origin = _get_learn_site_origin(request)
    canonical_path = metadata.get('canonical_path', request.path.rstrip('/') or '/')
    canonical = html_escape('{}{}'.format(origin, canonical_path))
    robots = 'noindex,nofollow' if _is_staging_learn_host(request) else metadata['robots']
    title = html_escape(metadata['title'])
    description = html_escape(metadata['description'])
    fallback_body = html_escape(metadata['fallback'])
    fallback_links = ''.join(
        '<a href="{}">{}</a>'.format(html_escape(path), html_escape(label))
        for path, label in metadata.get('fallback_links', [])
    )
    fallback_navigation = '<p>{}</p>'.format(fallback_links) if fallback_links else ''

    content = re.sub(r'<title>.*?</title>', f'<title>{title}</title>', content, flags=re.DOTALL | re.IGNORECASE)
    content = re.sub(r'<meta\s+name="description"[^>]*>', f'<meta name="description" content="{description}" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+name="robots"[^>]*>', f'<meta name="robots" content="{robots}" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<link\s+rel="canonical"[^>]*>', f'<link rel="canonical" href="{canonical}" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+property="og:type"[^>]*>', '<meta property="og:type" content="website" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+property="og:site_name"[^>]*>', '<meta property="og:site_name" content="GenesisOs AI Coach" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+property="og:url"[^>]*>', f'<meta property="og:url" content="{canonical}" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+property="og:title"[^>]*>', f'<meta property="og:title" content="{title}" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+property="og:description"[^>]*>', f'<meta property="og:description" content="{description}" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+name="twitter:card"[^>]*>', '<meta name="twitter:card" content="summary" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+name="twitter:title"[^>]*>', f'<meta name="twitter:title" content="{title}" />', content, flags=re.IGNORECASE)
    content = re.sub(r'<meta\s+name="twitter:description"[^>]*>', f'<meta name="twitter:description" content="{description}" />', content, flags=re.IGNORECASE)
    if origin != 'https://learn.genesisengine.org':
        content = content.replace(
            '"url": "https://learn.genesisengine.org/"',
            f'"url": "{origin}/"',
        )
    fallback = '<noscript><main><h1>{}</h1><p>{}</p>{}</main></noscript>'.format(
        title,
        fallback_body,
        fallback_navigation,
    )
    content = re.sub(r'<noscript>.*?</noscript>', fallback, content, count=1, flags=re.DOTALL | re.IGNORECASE)
    return content

from portal.admin_site import admin_site
from portal.middleware import is_staging_noindex_host
from blog.views import BlogRedirectView
from accounts.views import TenantTokenObtainPairView, TenantTokenRefreshView, CurrentUserView, LogoutView, VerifyOTPView
from portal.webhook_views import PaystackWebhookView


def _is_genesis_learn_host(request):
    hostname = request.get_host().split(':', 1)[0].lower()
    learn_hosts = {
        str(h).strip().lower()
        for h in (getattr(settings, 'LEARN_HOSTS', None) or [])
        if str(h).strip()
    }
    if learn_hosts:
        return hostname in learn_hosts or hostname.startswith(('learn.', 'study.'))
    return (
        hostname in {
            'learn.genesisengine.org',
            'study.genesisengine.org',
            'learn.localhost',
            'study.localhost',
            'learn.genesis-operating-system.st.addinysite.com',
            'study.genesis-operating-system.st.addinysite.com',
            'learn.genesis-operating-system-2.st.addinysite.com',
            'study.genesis-operating-system-2.st.addinysite.com',
        }
        or hostname.startswith(('learn.', 'study.'))
    )


def _is_staging_learn_host(request):
    return is_staging_noindex_host(request.get_host())


def _inject_noindex_meta(content):
    if re.search(r'<meta\s+name="robots"[^>]*>', content, flags=re.IGNORECASE):
        return re.sub(
            r'<meta\s+name="robots"[^>]*>',
            '<meta name="robots" content="noindex,nofollow" />',
            content,
            flags=re.IGNORECASE,
        )
    if '<head>' in content:
        return content.replace(
            '<head>',
            '<head>\n    <meta name="robots" content="noindex,nofollow" />',
            1,
        )
    if '<head ' in content:
        return re.sub(
            r'(<head[^>]*>)',
            r'\1\n    <meta name="robots" content="noindex,nofollow" />',
            content,
            count=1,
            flags=re.IGNORECASE,
        )
    return '<meta name="robots" content="noindex,nofollow" />\n' + content


def _get_learn_site_origin(request):
    hostname = request.get_host().split(':', 1)[0].lower()
    if hostname == 'study.genesisengine.org':
        return 'https://study.genesisengine.org'
    if hostname.startswith('study.'):
        if hostname == 'study.localhost' and settings.DEBUG:
            return f'http://{request.get_host()}'
        return f'https://{hostname}'
    return 'https://learn.genesisengine.org'


def _serve_dist_asset(request, filename):
    """Serve allowed root-level built assets (e.g. OG images) from FRONTEND_DIST."""
    allowed = {'og-image.png': 'image/png', 'og-image-learn.png': 'image/png'}
    content_type = allowed.get(filename)
    if not content_type:
        raise Http404('Asset not found.')
    asset_path = Path(settings.FRONTEND_DIST) / filename
    if not asset_path.is_file():
        raise Http404('Asset not found.')
    response = FileResponse(asset_path.open('rb'), content_type=content_type)
    response['Cache-Control'] = 'public, max-age=86400'
    return response


def robots_txt(request):
    if _is_staging_learn_host(request):
        body = (
            'User-agent: *\n'
            'Disallow: /\n'
        )
        response = HttpResponse(body, content_type='text/plain; charset=utf-8')
        response['X-Robots-Tag'] = 'noindex, nofollow'
        return response
    elif _is_genesis_learn_host(request):
        body = (
            'User-agent: *\n'
            'Allow: /\n'
            'Sitemap: https://learn.genesisengine.org/sitemap.xml\n'
        )
    else:
        body = (
            'User-agent: *\n'
            'Allow: /\n'
            'Disallow: /login\n'
            'Disallow: /admin\n'
            'Disallow: /student\n'
            'Disallow: /teacher\n'
            'Disallow: /dashboard\n'
            'Sitemap: https://genesisengine.org/sitemap.xml\n'
        )
    return HttpResponse(body, content_type='text/plain; charset=utf-8')


def sitemap_xml(request):
    if _is_staging_learn_host(request):
        response = HttpResponse(
            'Sitemap is not published on staging hosts.\n',
            status=404,
            content_type='text/plain; charset=utf-8',
        )
        response['X-Robots-Tag'] = 'noindex, nofollow'
        return response
    if _is_genesis_learn_host(request):
        from blog.models import BlogCategory, BlogPost
        from django.utils import timezone

        origin = _get_learn_site_origin(request)
        now = timezone.now()
        blog_urls = [
            '  <url><loc>{}/blog/{}/</loc><lastmod>{}</lastmod></url>'.format(
                xml_escape(origin), xml_escape(slug), updated_at.date().isoformat()
            )
            for slug, updated_at in BlogPost.objects.published().values_list('slug', 'updated_at')
        ]
        category_urls = [
            '  <url><loc>{}/blog/category/{}/</loc></url>'.format(
                xml_escape(origin), xml_escape(slug)
            )
            for slug in BlogCategory.objects.filter(
                posts__status=BlogPost.STATUS_PUBLISHED,
                posts__is_published=True,
                posts__published_at__lte=now,
            ).distinct().order_by('slug').values_list('slug', flat=True)
        ]
        body = '\n'.join([
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
            f'  <url><loc>{xml_escape(origin)}/</loc></url>',
            f'  <url><loc>{xml_escape(origin)}/team</loc></url>',
            f'  <url><loc>{xml_escape(origin)}/guide</loc></url>',
            f'  <url><loc>{xml_escape(origin)}/blog/</loc></url>',
            *category_urls,
            *blog_urls,
            '</urlset>',
        ])
    else:
        from lessons.models import CurriculumIndicator, CurriculumStrand
        from django.db.models import Count

        def slug(value):
            import re
            return re.sub(r'^-|-$', '', re.sub(r'[^a-z0-9]+', '-', str(value).strip().lower()))

        base_urls = [
            'https://genesisengine.org/',
            'https://genesisengine.org/lesson-plans',
            'https://genesisengine.org/plan',
            'https://genesisengine.org/lesson-plans/editorial-policy',
        ]
        pairs = (
            CurriculumStrand.objects
            .values('subject__name', 'level__name')
            .annotate(strands_count=Count('id', distinct=True))
            .order_by('level__name', 'subject__name')
        )
        urls = list(base_urls)
        for pair in pairs:
            level_name = str(pair['level__name'] or '').strip()
            normalized_level = level_name.casefold()
            if (
                level_name
                and normalized_level != 'creche'
                and not normalized_level.startswith('nursery')
            ):
                urls.append(
                    'https://genesisengine.org/lesson-plans/{}/{}'.format(
                        slug(level_name),
                        slug(pair['subject__name']),
                    )
                )
                indicator_pairs = CurriculumIndicator.objects.filter(
                    content_standard__sub_strand__strand__subject__name=pair['subject__name'],
                    content_standard__sub_strand__strand__level__name=level_name,
                ).values_list('code', flat=True).distinct()
                for code in indicator_pairs:
                    urls.append(
                        'https://genesisengine.org/lesson-plans/{}/{}/{}'.format(
                            slug(level_name),
                            slug(pair['subject__name']),
                            str(code).replace('.', '_'),
                        )
                    )

        url_nodes = [
            '  <url><loc>{}</loc></url>'.format(xml_escape(url))
            for url in dict.fromkeys(urls)
        ]
        body = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            + '\n'.join(url_nodes)
            + '\n</urlset>'
        )
    return HttpResponse(body, content_type='application/xml; charset=utf-8')


def _inject_runtime_config(content, request):
    """
    Injects window.__GENESIS_CONFIG__ into the HTML head so React client-side
    routing and tenant resolution dynamically knows the active platform domains
    without requiring frontend rebuilds.
    """
    from portal.services.ai_service import AIService
    parent_hosts = getattr(settings, 'PARENT_HOSTS', ['genesisengine.org'])
    learn_hosts = list(getattr(settings, 'LEARN_HOSTS', []))
    config = {
        'parentHosts': parent_hosts,
        'learnHosts': learn_hosts,
        'currentHost': request.get_host().split(':', 1)[0].lower(),
        'environment': getattr(settings, 'ENVIRONMENT', 'development'),
        'learnAppUrl': getattr(settings, 'LEARN_APP_URL', ''),
        'answerChallengeEnabled': (
            bool(getattr(settings, 'ANSWER_CHALLENGE_ENABLED', True))
            and bool(AIService.get_provider_config().get('openrouter_api_key'))
        ),
        'studyNotesStreamingEnabled': bool(getattr(settings, 'STUDY_NOTES_STREAMING_ENABLED', False)),
        'studyNotesChatEnabled': bool(getattr(settings, 'STUDY_NOTES_CHAT_ENABLED', False)),
        'lessonPlanStreamingEnabled': bool(getattr(settings, 'LESSON_PLAN_STREAMING_ENABLED', False)),
        'questionStreamingEnabled': bool(getattr(settings, 'QUESTION_STREAMING_ENABLED', True)),
    }
    config_script = (
        '<script id="genesis-runtime-config">'
        f'window.__GENESIS_CONFIG__={json.dumps(config)};'
        '</script>'
    )
    if '<head>' in content:
        return content.replace('<head>', f'<head>\n    {config_script}', 1)
    elif '<head ' in content:
        return re.sub(r'(<head[^>]*>)', r'\1\n    ' + config_script, content, count=1, flags=re.IGNORECASE)
    return config_script + content


def frontend_app(request):
    template_name = 'learn.html' if _is_genesis_learn_host(request) else 'index.html'

    # --- DEPLOYMENT DEBUG LOG ---
    # Confirms which physical index.html is being served so the host's
    # server log proves the latest build is actually deployed.
    try:
        index_path = Path(settings.FRONTEND_DIST) / template_name
        if index_path.exists():
            content = index_path.read_bytes()
            md5 = hashlib.md5(content).hexdigest()
            size = len(content)
            mtime = index_path.stat().st_mtime
            import datetime
            mtime_str = datetime.datetime.utcfromtimestamp(mtime).strftime('%Y-%m-%d %H:%M:%S UTC')
            logger.warning(
                "[GENESIS DEPLOY CHECK] Serving %s | size=%d bytes | md5=%s | modified=%s | FRONTEND_DIST=%s",
                template_name, size, md5, mtime_str, settings.FRONTEND_DIST,
            )
        else:
            logger.error(
                "[GENESIS DEPLOY CHECK] %s NOT FOUND at %s", template_name, index_path
            )
    except Exception as _exc:
        logger.exception("[GENESIS DEPLOY CHECK] Failed to inspect %s: %s", template_name, _exc)
    # --- END DEPLOYMENT DEBUG LOG ---

    if template_name == 'learn.html':
        metadata = _learn_page_metadata(request.path)
        index_path = settings.FRONTEND_DIST / template_name
        if index_path.exists():
            content = index_path.read_text(encoding='utf-8')
            content = _inject_runtime_config(content, request)
            response = HttpResponse(
                _inject_learn_page_metadata(content, request, metadata),
                content_type='text/html; charset=utf-8',
            )
            response['Cache-Control'] = 'no-cache, no-store, must-revalidate'
            response['Pragma'] = 'no-cache'
            if _is_staging_learn_host(request):
                response['X-Robots-Tag'] = 'noindex, nofollow'
            return response
    elif template_name == 'index.html':
        metadata = _public_lesson_metadata(request.path)
        index_path = settings.FRONTEND_DIST / template_name
        if index_path.exists():
            content = index_path.read_text(encoding='utf-8')
            content = _inject_runtime_config(content, request)
            if metadata:
                content = _inject_public_lesson_metadata(content, request, metadata)
            if _is_staging_learn_host(request):
                content = _inject_noindex_meta(content)
            response = HttpResponse(
                content,
                content_type='text/html; charset=utf-8',
            )
            response['Cache-Control'] = 'no-cache, no-store, must-revalidate'
            response['Pragma'] = 'no-cache'
            if _is_staging_learn_host(request):
                response['X-Robots-Tag'] = 'noindex, nofollow'
            return response
    return TemplateView.as_view(template_name=template_name)(request)

urlpatterns = [
    # Genesis Command Center
    path('genesis-admin/', admin_site.urls),

    # --- REST API ---
    # Auth: obtain and refresh JWT tokens
    path('api/token/', TenantTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('api/token/verify-otp/', VerifyOTPView.as_view(), name='token_verify_otp'),
    path('api/token/refresh/', TenantTokenRefreshView.as_view(), name='token_refresh'),
    
    # Auth endpoints (Moved to portal.api.api_urls for enhanced functionality)
    # path('api/auth/me/', CurrentUserView.as_view(), name='auth_me'),
    # path('api/auth/logout/', LogoutView.as_view(), name='auth_logout'),
    
    # All Portal API endpoints (Auth, Students, Teachers, Admin Dashboards)
    path('api/', include('portal.api.api_urls')),
    # Shared/Public API Endpoints
    path('api/accounts/', include('accounts.public_urls')),
    path('api/learn/auth/', include('learn_auth.urls')),
    
    # Admin-Specific Namespace
    path('api/admin/accounts/', include('accounts.urls')),
    path('api/admin/students/', include('students.urls')),
    path('api/admin/staff/', include('staff.urls')),
    path('api/exams/', include('exams.urls')),
    path('api/academics/', include('academics.urls')),
    path('api/attendance/', include('attendance.urls')),
    path('api/marketing/', include('marketing.urls')),
    path('api/ambassadors/', include('ambassadors.urls')),
    path('api/lessons/', include('lessons.urls')),
    path('api/blog/', include('blog.api_urls')),
    path('api/ai-coach/question-generator/', include('ai_coach_questions.urls')),

    # Blog (server-rendered for SEO on learn host)
    path('blog/', include('blog.urls')),
    path('blog', BlogRedirectView.as_view(url='/blog/', permanent=True, query_string=True)),

    # -------------------------------------------------------------------------
    # Core Finance Module API Routes
    path('api/finance/', include('finance.urls', namespace='finance')),

    # Communications (Announcements / SMS / Email broadcast)
    path('api/communications/', include('communications.urls', namespace='communications')),

    # SaaS Billing (Genesis OS Platform Subscription)
    path('api/billing/', include('accounts.billing_urls')),

    # Webhooks (Paystack - CSRF exempt, signature-verified)
    path('api/webhooks/paystack/', PaystackWebhookView.as_view(), name='paystack-webhook'),

    # Ping Endpoint for UptimeRobot
    path('api/ping/', lambda r: JsonResponse({'status': 'ok'})),

    # API 404 Catch-all (Ensures invalid API calls return JSON, not HTML)
    re_path(r'^api/.*$', lambda r: JsonResponse({'error': 'API endpoint not found', 'status': 404}, status=404)),

    # Root-level social preview assets (also exist under /static/)
    path('og-image.png', _serve_dist_asset, {'filename': 'og-image.png'}, name='og-image'),
    path('og-image-learn.png', _serve_dist_asset, {'filename': 'og-image-learn.png'}, name='og-image-learn'),

    # Search crawler discovery endpoints; Learn has a separate public sitemap.
    path('robots.txt', robots_txt, name='robots-txt'),
    path('sitemap.xml', sitemap_xml, name='sitemap-xml'),

    # React Frontend Catch-all: serve index.html for any other route
    re_path(r'^.*$', frontend_app, name='react-frontend'),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
