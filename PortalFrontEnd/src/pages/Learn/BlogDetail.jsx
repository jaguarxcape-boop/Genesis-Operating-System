import React, { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { fetchBlogPost } from '../../api/public/blog';
import { LEARN_PATHS } from './learnRoutes';

export default function BlogDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await fetchBlogPost(slug);
        if (active) setPost(data);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [slug]);

  if (loading) {
    return (
      <div className="learn-page learn-blog-detail">
        <div className="learn-page-intro">
          <h1>Loading post…</h1>
        </div>
      </div>
    );
  }

  if (error || !post) {
    return (
      <div className="learn-page learn-blog-detail">
        <div className="learn-page-intro">
          <h1>Post not found</h1>
          <p>{error || 'The requested blog post could not be found.'}</p>
          <button
            type="button"
            onClick={() => navigate(LEARN_PATHS.BLOG, { replace: true })}
          >
            Back to Blog
          </button>
        </div>
      </div>
    );
  }

  const metaTitle = post.seo_title || post.title;
  const metaDescription = post.seo_description || post.excerpt || (post.content || '').slice(0, 160);
  const canonicalUrl = post.canonical_url
    ? post.canonical_url
    : `${window.location.origin}${LEARN_PATHS.BLOG}/${post.slug}/`;

  return (
    <div className="learn-page learn-blog-detail">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <Helmet>
        <title>{metaTitle}</title>
        <meta name="description" content={metaDescription} />
        {post.seo_keywords && <meta name="keywords" content={post.seo_keywords} />}
        <meta name="robots" content="index,follow,max-image-preview:large" />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="GenesisOs AI Coach" />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:title" content={metaTitle} />
        <meta property="og:description" content={metaDescription} />
        {post.featured_image && (
          <meta property="og:image" content={post.featured_image} />
        )}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={metaTitle} />
        <meta name="twitter:description" content={metaDescription} />
        {post.featured_image && (
          <meta name="twitter:image" content={post.featured_image} />
        )}
        <script type="application/ld+json">{JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: metaTitle,
          description: metaDescription,
          datePublished: post.published_at,
          dateModified: post.updated_at,
          author: post.author_name
            ? { '@type': 'Person', name: post.author_name }
            : undefined,
          publisher: {
            '@type': 'Organization',
            name: 'GenesisOs AI Coach',
            url: window.location.origin + '/',
          },
          url: canonicalUrl,
          mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': canonicalUrl,
          },
        })}</script>
      </Helmet>
      <article id="main-content" className="blog-post">
        <header className="blog-post-header">
          {post.category && (
            <span className="post-category">{post.category.name}</span>
          )}
          <h1>{post.title}</h1>
          <div className="post-meta">
            {post.published_at && (
              <time dateTime={post.published_at}>
                {new Date(post.published_at).toLocaleDateString('en-GH', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </time>
            )}
            {post.author_name && <span className="post-author">By {post.author_name}</span>}
            {post.reading_time && <span className="read-time">{post.reading_time} min read</span>}
          </div>
          {post.excerpt && <p className="post-excerpt">{post.excerpt}</p>}
        </header>

        <div className="post-content">
          {post.content
            .split(/\n{2,}/)
            .map((para, i) => (
              <p key={i}>{para}</p>
            ))}
        </div>

        {post.tags && post.tags.length > 0 && (
          <div className="post-tags">
            {post.tags.map((tag) => (
              <a
                key={tag.slug}
                href={`${LEARN_PATHS.BLOG}/?tag=${encodeURIComponent(tag.slug)}`}
                className="post-tag"
              >
                #{tag.name}
              </a>
            ))}
          </div>
        )}

        <nav className="post-actions" aria-label="Post actions">
          <Link to={LEARN_PATHS.BLOG} className="back-link">
            ← Back to Blog
          </Link>
          <Link to="/" className="btn">
            Try GenesisOs AI Coach
          </Link>
        </nav>
      </article>
    </div>
  );
}
