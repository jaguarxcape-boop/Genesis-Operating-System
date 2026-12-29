import React, { useEffect, useState, useMemo } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Clock,
  Calendar,
  Share2,
  Check,
  Copy,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import { useSound } from '../../hooks/useSound';
import { fadeSlideUp } from '../../motion/presets';
import { SPRING } from '../../motion/tokens';
import { fetchBlogPost, fetchRelatedBlogPosts } from '../../api/public/blog';
import { isStagingLearnHostname } from '../../api/config';
import { LEARN_PATHS } from './learnRoutes';
import { useLearnAuthStore } from './learnAuthStore';
import './Blog.css';

const FALLBACK_AUTHOR = 'Genesis Curriculum Team';

/**
 * Helper to slugify heading text for in-page anchor navigation.
 */
function slugifyHeading(text) {
  return String(text || '')
    .replace(/[`*_~]/g, '')
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '') || 'section';
}

/**
 * Recursively extract plain text from ReactMarkdown children so headings
 * containing bold/italic/code nodes still generate accurate anchor IDs.
 */
function extractTextFromChildren(children) {
  if (children === null || children === undefined || typeof children === 'boolean') {
    return '';
  }
  if (typeof children === 'string' || typeof children === 'number') {
    return String(children);
  }
  if (Array.isArray(children)) {
    return children.map(extractTextFromChildren).join('');
  }
  if (React.isValidElement(children)) {
    return extractTextFromChildren(children.props?.children);
  }
  return '';
}

/**
 * Strip a leading `# Heading` if it duplicates or is a short prefix of the
 * article title already displayed in the page header.
 */
function stripDuplicateLeadingH1(content, title) {
  if (!content) return '';
  const match = content.match(/^\s*#\s+(.+?)\s*\n+/);
  if (!match) return content;
  const headingNorm = match[1].toLowerCase().replace(/[^\w\s]/g, '').trim();
  const titleNorm = String(title || '').toLowerCase().replace(/[^\w\s]/g, '').trim();
  if (
    headingNorm
    && titleNorm
    && (headingNorm === titleNorm || titleNorm.startsWith(headingNorm) || headingNorm.startsWith(titleNorm))
  ) {
    return content.slice(match[0].length);
  }
  return content;
}

function resolveMediaUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${window.location.origin}${raw.startsWith('/') ? raw : `/${raw}`}`;
}

function getContextualCta(categorySlug) {
  if (categorySlug === 'lesson-planning') {
    return {
      heading: 'Write NaCCA Lesson Plans in Seconds',
      body: 'Turn any Basic or JHS curriculum indicator into a structured weekly lesson plan with starter activities, exemplars, and assessment prompts.',
      primaryLabel: 'Create a Lesson Plan',
      primaryTo: `${LEARN_PATHS.CREATE}?type=lesson_plan`,
    };
  }
  if (categorySlug === 'ai-teaching') {
    return {
      heading: 'Try Curriculum-Grounded AI Teaching Tools',
      body: 'Generate NaCCA-aligned lesson plans, learner notes, and classroom assessment questions tailored for Ghanaian schools.',
      primaryLabel: 'Open Creation Studio',
      primaryTo: LEARN_PATHS.CREATE,
    };
  }
  return {
    heading: 'Generate NaCCA Lesson Plans & Learner Notes',
    body: 'Experience intelligent strand mapping, exemplar-guided activities, and instant weekly scheme of work generation tailored for Basic and JHS classrooms.',
    primaryLabel: 'Try GenesisOs AI Coach Free',
    primaryTo: LEARN_PATHS.CREATE,
  };
}

export default function BlogDetail() {
  const { playCopy, playNavigate, playClick } = useSound();
  const activeViewMode = useLearnAuthStore((state) => state.activeViewMode);
  const { slug } = useParams();
  const navigate = useNavigate();
  const [post, setPost] = useState(null);
  const [relatedPosts, setRelatedPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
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
    setLoading(true);
    setError(null);
    setPost(null);
    setRelatedPosts([]);
    setImageFailed(false);
    setScrollProgress(0);

    async function load() {
      try {
        const [data, related] = await Promise.all([
          fetchBlogPost(slug),
          fetchRelatedBlogPosts(slug).catch(() => []),
        ]);
        if (!active) return;
        setPost(data);
        setRelatedPosts(Array.isArray(related) ? related : related?.results || []);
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

  const cleanedContent = useMemo(
    () => stripDuplicateLeadingH1(post?.content || '', post?.title || ''),
    [post?.content, post?.title]
  );

  // Extract H2 and H3 headings for dynamic Table of Contents, skipping fenced code blocks
  const tableOfContents = useMemo(() => {
    if (!cleanedContent) return [];
    const lines = cleanedContent.split('\n');
    const items = [];
    let inCodeFence = false;
    for (const line of lines) {
      if (/^\s*```/.test(line)) {
        inCodeFence = !inCodeFence;
        continue;
      }
      if (inCodeFence) continue;
      const match = line.match(/^(#{2,3})\s+(.+)$/);
      if (match) {
        const depth = match[1].length;
        const text = match[2].trim().replace(/[`*_~]/g, '');
        items.push({
          depth,
          text,
          id: slugifyHeading(text),
        });
      }
    }
    return items;
  }, [cleanedContent]);

  if (loading) {
    return (
      <div className="learn-page learn-blog-detail">
        <div className="blog-article" style={{ textAlign: 'center', padding: '4rem 2rem' }}>
          <h1 className="blog-title" style={{ fontSize: '1.5rem' }}>Loading article…</h1>
          <p className="blog-excerpt-lead" style={{ fontSize: '1rem', marginBottom: 0 }}>
            Fetching NaCCA educational resources…
          </p>
        </div>
      </div>
    );
  }

  if (error || !post) {
    return (
      <div className="learn-page learn-blog-detail">
        <div className="blog-article" style={{ textAlign: 'center', padding: '4rem 2rem' }}>
          <h1 className="blog-title" style={{ fontSize: '1.75rem', marginBottom: '1rem' }}>Article Not Found</h1>
          <p className="blog-excerpt-lead" style={{ fontSize: '1rem', marginBottom: '2rem' }}>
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
  const absoluteImageUrl = resolveMediaUrl(post.featured_image);
  const displayAuthor = post.author_name || FALLBACK_AUTHOR;
  const contextualCta = getContextualCta(post.category?.slug);

  const authorInitials = post.author_name
    ? post.author_name
        .split(' ')
        .filter(Boolean)
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'GC';

  const formattedDate = post.published_at
    ? new Date(post.published_at).toLocaleDateString('en-GH', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null;

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(canonicalUrl);
      } else {
        const input = document.createElement('textarea');
        input.value = canonicalUrl;
        input.setAttribute('readonly', '');
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopied(true);
      playCopy();
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Leave state unchanged if clipboard permission is denied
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
        <meta name="robots" content={isStagingLearnHostname() ? 'noindex,nofollow' : 'index,follow,max-image-preview:large'} />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:type" content="article" />
        <meta property="og:site_name" content="GenesisOs AI Coach" />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:title" content={metaTitle} />
        <meta property="og:description" content={metaDescription} />
        {absoluteImageUrl && <meta property="og:image" content={absoluteImageUrl} />}
        <meta name="twitter:card" content={absoluteImageUrl ? 'summary_large_image' : 'summary'} />
        <meta name="twitter:title" content={metaTitle} />
        <meta name="twitter:description" content={metaDescription} />
        {absoluteImageUrl && <meta name="twitter:image" content={absoluteImageUrl} />}
        <script type="application/ld+json">
          {JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: metaTitle,
            description: metaDescription,
            ...(absoluteImageUrl ? { image: absoluteImageUrl } : {}),
            datePublished: post.published_at,
            dateModified: post.updated_at,
            author: post.author_name
              ? { '@type': 'Person', name: post.author_name }
              : { '@type': 'Organization', name: 'GenesisOs AI Coach' },
            publisher: {
              '@type': 'Organization',
              name: 'GenesisOs AI Coach',
              url: `${window.location.origin}/`,
            },
            url: canonicalUrl,
            mainEntityOfPage: {
              '@type': 'WebPage',
              '@id': canonicalUrl,
            },
          })}
        </script>
      </Helmet>

      <motion.article
        id="main-content"
        className="blog-article"
        variants={fadeSlideUp}
        initial="initial"
        animate="animate"
      >
        {/* Navigation Breadcrumb */}
        <nav className="blog-top-nav" aria-label="Breadcrumb">
          <Link to={LEARN_PATHS.BLOG} className="blog-back-link" onClick={() => playNavigate()}>
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back to All Articles</span>
          </Link>
          <span className="blog-series-label">{post.category?.name || 'GenesisOs Blog'}</span>
        </nav>

        {/* Article Header */}
        <header className="blog-header">
          {post.category && (
            <Link
              to={`${LEARN_PATHS.BLOG}/category/${post.category.slug}`}
              className="blog-category-badge"
            >
              {post.category.name}
            </Link>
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
              <span className="blog-author-name">{displayAuthor}</span>
            </div>

            {formattedDate && (
              <>
                <span className="blog-meta-divider" aria-hidden="true">•</span>
                <span className="blog-meta-item">
                  <Calendar size={14} aria-hidden="true" />
                  <time dateTime={post.published_at}>{formattedDate}</time>
                </span>
              </>
            )}

            {post.reading_time ? (
              <>
                <span className="blog-meta-divider" aria-hidden="true">•</span>
                <span className="blog-read-time-badge">
                  <Clock size={14} aria-hidden="true" />
                  <span>{post.reading_time} min read</span>
                </span>
              </>
            ) : null}
          </div>
        </header>

        {/* Featured Image */}
        {post.featured_image && !imageFailed && (
          <figure className="blog-featured-media">
            <img
              src={post.featured_image}
              alt={post.title}
              loading="lazy"
              onError={() => setImageFailed(true)}
            />
          </figure>
        )}

        {/* Table of Contents (if 2 or more headings present) */}
        {tableOfContents.length >= 2 && (
          <nav className="blog-toc-card" aria-label="Table of Contents">
            <div className="blog-toc-header">
              <BookOpen size={16} aria-hidden="true" />
              <span>Table of Contents</span>
            </div>
            <ul className="blog-toc-list">
              {tableOfContents.map((item) => (
                <li
                  key={item.id}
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
                const id = slugifyHeading(extractTextFromChildren(children));
                return (
                  <h2 id={id} {...props}>
                    {children}
                  </h2>
                );
              },
              h2: ({ node, children, ...props }) => {
                const id = slugifyHeading(extractTextFromChildren(children));
                return (
                  <h2 id={id} {...props}>
                    {children}
                  </h2>
                );
              },
              h3: ({ node, children, ...props }) => {
                const id = slugifyHeading(extractTextFromChildren(children));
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
            {cleanedContent}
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
            <Share2 size={16} aria-hidden="true" />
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
                  <Check size={14} style={{ color: '#10b981' }} aria-hidden="true" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy size={14} aria-hidden="true" />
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
            <h4>{displayAuthor}</h4>
            <div className="blog-author-role">Curriculum &amp; Pedagogical Specialist</div>
            <p className="blog-author-bio">
              Helping Ghanaian teachers, headmasters, and curriculum leads align daily instruction with GES/NaCCA national standards, Bloom&apos;s cognitive taxonomy, and automated lesson preparation.
            </p>
          </div>
        </section>

        {/* Related Articles */}
        {relatedPosts.length > 0 && (
          <section className="blog-related-section" aria-labelledby="blog-related-heading">
            <h2 id="blog-related-heading" className="blog-related-heading">
              Related Guides
            </h2>
            <div className="blog-related-grid">
              {relatedPosts.map((item) => (
                <motion.article
                  key={item.slug || item.id}
                  className="blog-related-card"
                  whileHover={{ y: -4, transition: SPRING.bouncy }}
                  whileTap={{ scale: 0.985 }}
                >
                  <div className="blog-related-meta">
                    {item.category && (
                      <span className="post-category">{item.category.name}</span>
                    )}
                    {item.reading_time ? (
                      <span>{item.reading_time} min read</span>
                    ) : null}
                  </div>
                  <h3>
                    <Link to={`${LEARN_PATHS.BLOG}/${item.slug}`} onClick={() => playClick()}>{item.title}</Link>
                  </h3>
                  {item.excerpt && <p>{item.excerpt}</p>}
                  <Link to={`${LEARN_PATHS.BLOG}/${item.slug}`} className="blog-related-link" onClick={() => playClick()}>
                    <span>Read guide</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </motion.article>
              ))}
            </div>
          </section>
        )}

        {/* Contextual Educational Call to Action */}
        <section className="blog-footer-cta">
          <div className="blog-footer-cta-eyebrow">
            <Sparkles size={18} aria-hidden="true" />
            <span>GenesisOs AI Coach</span>
          </div>
          <h3>{contextualCta.heading}</h3>
          <p>{contextualCta.body}</p>
          <div className="blog-cta-actions">
            {activeViewMode !== 'learner' && (
              <Link to={contextualCta.primaryTo} className="blog-cta-btn" onClick={() => playNavigate()}>
                {contextualCta.primaryLabel}
              </Link>
            )}
            {activeViewMode !== 'teacher' && (
              <Link to={LEARN_PATHS.PRACTICE} className="blog-cta-btn blog-cta-btn--secondary" onClick={() => playNavigate()}>
                Practice Questions
              </Link>
            )}
          </div>
        </section>
      </motion.article>
    </div>
  );
}
