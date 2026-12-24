import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { fetchBlogPosts, fetchBlogStats } from '../../api/public/blog';
import { getLearnPageMetadata, LEARN_PATHS } from './learnRoutes';
import './Blog.css';

export default function BlogList() {
  const location = useLocation();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const activeTag = new URLSearchParams(location.search).get('tag') || '';

  const pageMeta = getLearnPageMetadata(location.pathname);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [postsData, statsData] = await Promise.all([
          fetchBlogPosts(),
          fetchBlogStats(),
        ]);
        if (active) {
          setPosts(Array.isArray(postsData) ? postsData : postsData.results || []);
          setStats(statsData);
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [reloadKey]);

  if (loading) {
    return (
      <div className="learn-page learn-blog-list">
        <Helmet>
          <title>{pageMeta.title}</title>
          <meta name="description" content={pageMeta.description} />
          <meta name="robots" content={pageMeta.robots} />
          <link rel="canonical" href={`${window.location.origin}${pageMeta.canonicalPath}`} />
        </Helmet>
        <div className="learn-page-intro">
          <h1>GenesisOs AI Coach Blog</h1>
          <p>Loading posts…</p>
        </div>
      </div>
    );
  }

  const visiblePosts = activeTag
    ? posts.filter((post) => Array.isArray(post.tags) && post.tags.some((t) => t.slug === activeTag))
    : posts;
  const postCount = activeTag ? visiblePosts.length : (stats?.published_post_count ?? posts.length);

  return (
    <div className="learn-page learn-blog-list">
      <Helmet>
        <title>{pageMeta.title}</title>
        <meta name="description" content={pageMeta.description} />
        <meta name="robots" content={pageMeta.robots} />
        <link rel="canonical" href={`${window.location.origin}${pageMeta.canonicalPath}`} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="GenesisOs AI Coach" />
        <meta property="og:title" content={pageMeta.title} />
        <meta property="og:description" content={pageMeta.description} />
        <meta property="og:url" content={`${window.location.origin}${pageMeta.canonicalPath}`} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={pageMeta.title} />
        <meta name="twitter:description" content={pageMeta.description} />
      </Helmet>
      <div className="learn-page-intro">
        <h1>GenesisOs AI Coach Blog</h1>
        <p>{pageMeta.description}</p>
        <p style={{ marginTop: '0.5rem', color: 'var(--learn-muted)' }}>
          {postCount} published post{postCount !== 1 ? 's' : ''}
          {activeTag ? ` tagged #${activeTag}` : ''}
        </p>
        {activeTag && (
          <p style={{ marginTop: '0.5rem' }}>
            <Link to={LEARN_PATHS.BLOG} className="blog-tag-pill">
              Clear tag filter ×
            </Link>
          </p>
        )}
      </div>

      {error && (
        <div className="learn-error" role="alert">
          <p>Failed to load blog posts: {error}</p>
          <button type="button" onClick={() => setReloadKey((key) => key + 1)}>
            Try again
          </button>
        </div>
      )}

      <section id="main-content" className="blog-post-grid">
        {visiblePosts.length === 0 && !error && (
          <div className="learn-empty-state">
            <p>
              {activeTag
                ? `No blog posts found for tag #${activeTag}.`
                : 'No blog posts available yet. Check back soon.'}
            </p>
            <Link to={activeTag ? LEARN_PATHS.BLOG : LEARN_PATHS.HOME} className="blog-tag-pill">
              {activeTag ? 'Show all posts' : 'Back to AI Coach'}
            </Link>
          </div>
        )}
        {visiblePosts.map((post) => (
          <article key={post.slug || post.id} className="blog-post-card">
            {post.featured_image && (
              <img
                src={post.featured_image}
                alt={post.title}
                className="post-thumbnail"
                loading="lazy"
              />
            )}
            <div className="post-meta">
              {post.category && <span className="post-category">{post.category.name}</span>}
              {post.published_at && (
                <time dateTime={post.published_at}>
                  {new Date(post.published_at).toLocaleDateString('en-GH', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </time>
              )}
              {post.reading_time && <span className="read-time">{post.reading_time} min read</span>}
            </div>
            <h2>
              <Link to={`${LEARN_PATHS.BLOG}/${post.slug}`}>{post.title}</Link>
            </h2>
            {post.excerpt && <p className="post-excerpt">{post.excerpt}</p>}
            <Link to={`${LEARN_PATHS.BLOG}/${post.slug}`} className="read-more">
              Read more →
            </Link>
          </article>
        ))}
      </section>
    </div>
  );
}
