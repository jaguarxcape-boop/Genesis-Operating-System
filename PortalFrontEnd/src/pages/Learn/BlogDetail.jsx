import React, { useEffect, useState, useMemo } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Clock,
  Calendar,
  Share2,
  Check,
  Copy,
  ArrowLeft,
  BookOpen,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import { fetchBlogPost } from '../../api/public/blog';
import { LEARN_PATHS } from './learnRoutes';
import './Blog.css';

/**
 * Helper to slugify heading text for in-page anchor navigation.
 */
function slugifyHeading(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-');
}

export default function BlogDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  // Dynamic reading progress bar
  useEffect(() => {
    const onScroll = () => {
      const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (totalHeight > 0) {
        const current = window.scrollY;
        setScrollProgress(Math.min(100, Math.max(0, (current / totalHeight) * 100)));
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
    return () => {
      active = false;
    };
  }, [slug]);

  // Extract H2 and H3 headings for dynamic Table of Contents
  const tableOfContents = useMemo(() => {
    if (!post?.content) return [];
    const lines = post.content.split('\n');
    const items = [];
    for (const line of lines) {
      const match = line.match(/^(#{2,3})\s+(.+)$/);
      if (match) {
        const depth = match[1].length;
        const text = match[2].trim();
        items.push({
          depth,
          text,
          id: slugifyHeading(text),
        });
      }
    }
    return items;
  }, [post?.content]);

  if (loading) {
    return (
      <div className="learn-page learn-blog-detail">
        <div className="blog-article" style={{ textAlign: 'center', padding: '4rem 2rem' }}>
          <h1 style={{ fontSize: '1.5rem', color: '#0f172a' }}>Loading article…</h1>
          <p style={{ color: '#64748b' }}>Fetching NaCCA educational resources…</p>
        </div>
      </div>
    );
  }

  if (error || !post) {
    return (
      <div className="learn-page learn-blog-detail">
        <div className="blog-article" style={{ textAlign: 'center', padding: '4rem 2rem' }}>
          <h1 style={{ fontSize: '1.75rem', color: '#0f172a', marginBottom: '1rem' }}>Article Not Found</h1>
          <p style={{ color: '#64748b', marginBottom: '2rem' }}>
            {error || 'The requested article could not be located in our publication index.'}
          </p>
          <button
            type="button"
            className="blog-cta-btn"
            onClick={() => navigate(LEARN_PATHS.BLOG, { replace: true })}
          >
            ← Return to Blog Index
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

  const authorInitials = post.author_name
    ? post.author_name
        .split(' ')
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'GO';

  const formattedDate = post.published_at
    ? new Date(post.published_at).toLocaleDateString('en-GH', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null;

  const handleCopyLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(canonicalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const whatsappShareUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(`${post.title} — ${canonicalUrl}`)}`;
  const xShareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(post.title)}&url=${encodeURIComponent(canonicalUrl)}`;
  const linkedInShareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(canonicalUrl)}`;

  return (
    <div className="learn-page learn-blog-detail">
      {/* Top Reading Progress Bar */}
      <div
        className="blog-reading-progress"
        style={{ width: `${scrollProgress}%` }}
        aria-hidden="true"
      />

      <Helmet>
        <title>{metaTitle}</title>
        <meta name="description" content={metaDescription} />
        {post.seo_keywords && <meta name="keywords" content={post.seo_keywords} />}
        <meta name="robots" content="index,follow,max-image-preview:large" />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:type" content="article" />
        <meta property="og:site_name" content="GenesisOs AI Coach" />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:title" content={metaTitle} />
        <meta property="og:description" content={metaDescription} />
        {post.featured_image && <meta property="og:image" content={post.featured_image} />}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={metaTitle} />
        <meta name="twitter:description" content={metaDescription} />
        {post.featured_image && <meta name="twitter:image" content={post.featured_image} />}
        <script type="application/ld+json">
          {JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: metaTitle,
            description: metaDescription,
            datePublished: post.published_at,
            dateModified: post.updated_at,
            author: post.author_name
              ? { '@type': 'Person', name: post.author_name }
              : { '@type': 'Organization', name: 'GenesisOs AI Coach' },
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
          })}
        </script>
      </Helmet>

      <article id="main-content" className="blog-article">
        {/* Navigation Breadcrumb */}
        <nav className="blog-top-nav" aria-label="Breadcrumb">
          <Link to={LEARN_PATHS.BLOG} className="blog-back-link">
            <ArrowLeft size={16} />
            <span>Back to All Articles</span>
          </Link>
          <span style={{ color: '#94a3b8' }}>Ghana NaCCA Standards Series</span>
        </nav>

        {/* Article Header */}
        <header className="blog-header">
          {post.category && (
            <span className="blog-category-badge">{post.category.name}</span>
          )}

          <h1 className="blog-title">{post.title}</h1>

          {post.excerpt && (
            <p className="blog-excerpt-lead">{post.excerpt}</p>
          )}

          <div className="blog-meta-row">
            <div className="blog-author-info">
              <div className="blog-avatar-circle" aria-hidden="true">
                {authorInitials}
              </div>
              <span className="blog-author-name">
                {post.author_name || 'Genesis Curriculum Team'}
              </span>
            </div>

            {formattedDate && (
              <>
                <span className="blog-meta-divider" aria-hidden="true">•</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Calendar size={14} />
                  <time dateTime={post.published_at}>{formattedDate}</time>
                </span>
              </>
            )}

            {post.reading_time && (
              <>
                <span className="blog-meta-divider" aria-hidden="true">•</span>
                <span className="blog-read-time-badge">
                  <Clock size={14} />
                  <span>{post.reading_time} min read</span>
                </span>
              </>
            )}
          </div>
        </header>

        {/* Featured Image */}
        {post.featured_image && (
          <figure className="blog-featured-media">
            <img
              src={post.featured_image}
              alt={post.title}
              loading="lazy"
            />
          </figure>
        )}

        {/* Table of Contents (if 2 or more headings present) */}
        {tableOfContents.length >= 2 && (
          <nav className="blog-toc-card" aria-label="Table of Contents">
            <div className="blog-toc-header">
              <BookOpen size={16} />
              <span>Table of Contents</span>
            </div>
            <ul className="blog-toc-list">
              {tableOfContents.map((item, idx) => (
                <li
                  key={idx}
                  className={`blog-toc-item depth-${item.depth}`}
                >
                  <a href={`#${item.id}`} className="blog-toc-link">
                    {item.text}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {/* Rich Markdown Article Body */}
        <div className="post-content prose">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              h1: ({ node, children, ...props }) => {
                const text = String(children);
                const id = slugifyHeading(text);
                return (
                  <h2 id={id} {...props}>
                    {children}
                  </h2>
                );
              },
              h2: ({ node, children, ...props }) => {
                const text = String(children);
                const id = slugifyHeading(text);
                return (
                  <h2 id={id} {...props}>
                    {children}
                  </h2>
                );
              },
              h3: ({ node, children, ...props }) => {
                const text = String(children);
                const id = slugifyHeading(text);
                return (
                  <h3 id={id} {...props}>
                    {children}
                  </h3>
                );
              },
              table: ({ node, children, ...props }) => (
                <div className="blog-table-wrapper" tabIndex={0} role="region" aria-label="Data Table">
                  <table className="blog-table" {...props}>
                    {children}
                  </table>
                </div>
              ),
              thead: ({ node, children, ...props }) => (
                <thead className="blog-thead" {...props}>
                  {children}
                </thead>
              ),
              tbody: ({ node, children, ...props }) => (
                <tbody className="blog-tbody" {...props}>
                  {children}
                </tbody>
              ),
              th: ({ node, children, ...props }) => (
                <th className="blog-th" scope="col" {...props}>
                  {children}
                </th>
              ),
              td: ({ node, children, ...props }) => (
                <td className="blog-td" {...props}>
                  {children}
                </td>
              ),
              a: ({ node, href, children, ...props }) => {
                const isExternal = href?.startsWith('http') && !href?.includes(window.location.hostname);
                return (
                  <a
                    href={href}
                    target={isExternal ? '_blank' : undefined}
                    rel={isExternal ? 'noopener noreferrer' : undefined}
                    className="blog-link"
                    {...props}
                  >
                    {children}
                    {isExternal && (
                      <ExternalLink
                        size={12}
                        style={{ display: 'inline', marginLeft: '3px', verticalAlign: 'baseline' }}
                        aria-hidden="true"
                      />
                    )}
                  </a>
                );
              },
              blockquote: ({ node, children, ...props }) => (
                <blockquote className="blog-callout" {...props}>
                  {children}
                </blockquote>
              ),
            }}
          >
            {post.content}
          </ReactMarkdown>
        </div>

        {/* Post Tags */}
        {post.tags && post.tags.length > 0 && (
          <div className="blog-tags-container" aria-label="Article tags">
            {post.tags.map((tag) => (
              <Link
                key={tag.slug}
                to={`${LEARN_PATHS.BLOG}?tag=${encodeURIComponent(tag.slug)}`}
                className="blog-tag-pill"
              >
                #{tag.name}
              </Link>
            ))}
          </div>
        )}

        {/* Social Share Dock */}
        <section className="blog-share-section" aria-label="Share article">
          <div className="blog-share-title">
            <Share2 size={16} style={{ display: 'inline', marginRight: '6px', verticalAlign: 'middle' }} />
            <span>Share this guide with colleagues:</span>
          </div>
          <div className="blog-share-buttons">
            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="share-btn whatsapp"
              aria-label="Share via WhatsApp"
            >
              WhatsApp
            </a>
            <a
              href={xShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="share-btn x-twitter"
              aria-label="Share on X"
            >
              X (Twitter)
            </a>
            <a
              href={linkedInShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="share-btn linkedin"
              aria-label="Share on LinkedIn"
            >
              LinkedIn
            </a>
            <button
              type="button"
              onClick={handleCopyLink}
              className="share-btn copy-link"
              aria-label="Copy article link"
            >
              {copied ? (
                <>
                  <Check size={14} style={{ color: '#10b981' }} />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy size={14} />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Author Bio Card */}
        <section className="blog-author-card">
          <div className="blog-author-avatar-lg" aria-hidden="true">
            {authorInitials}
          </div>
          <div className="blog-author-details">
            <h4>{post.author_name || 'Genesis Education Insights'}</h4>
            <div className="blog-author-role">Curriculum & Pedagogical Specialist</div>
            <p className="blog-author-bio">
              Helping Ghanaian teachers, headmasters, and curriculum leads align daily instruction with GES/NaCCA national standards, Bloom's cognitive taxonomy, and automated lesson preparation.
            </p>
          </div>
        </section>

        {/* Educational Call to Action */}
        <section className="blog-footer-cta">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', color: '#f59e0b', marginBottom: '0.75rem', fontWeight: '600' }}>
            <Sparkles size={18} />
            <span>GenesisOs AI Assistant</span>
          </div>
          <h3>Generate NaCCA Lesson Plans in Seconds</h3>
          <p>
            Experience intelligent strand mapping, exemplar-guided activities, and instant weekly scheme of work generation tailored for basic and JHS classrooms.
          </p>
          <Link to="/" className="blog-cta-btn">
            Try GenesisOs AI Coach Free
          </Link>
        </section>
      </article>
    </div>
  );
}
