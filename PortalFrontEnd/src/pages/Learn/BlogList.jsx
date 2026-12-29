import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { motion } from 'framer-motion';
import { BookOpen, Search, X } from 'lucide-react';
import { useSound } from '../../hooks/useSound';
import { playfulStaggerContainer } from '../../motion/presets';
import { SPRING } from '../../motion/tokens';
import { fetchBlogCategories, fetchBlogPosts, fetchBlogStats } from '../../api/public/blog';
import { isStagingLearnHostname } from '../../api/config';
import { getLearnPageMetadata, LEARN_PATHS } from './learnRoutes';
import './Blog.css';

const PAGE_SIZE = 9;

function BlogCardThumbnail({ src, categoryName }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="post-thumbnail-wrap" aria-hidden="true">
        <div className="post-thumbnail-fallback">
          <BookOpen size={24} />
          <span>{categoryName || 'GenesisOs AI Coach'}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="post-thumbnail-wrap">
      <img
        src={src}
        alt=""
        className="post-thumbnail"
        loading="lazy"
        onError={() => setFailed(true)}
      />
    </div>
  );
}

export default function BlogList() {
  const { playSelect, playClick } = useSound();
  const location = useLocation();
  const { slug: routeCategorySlug = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTag = searchParams.get('tag') || '';
  const activeSearch = searchParams.get('search') || '';
  const activeCategory = routeCategorySlug || searchParams.get('category') || '';
  const rawPage = parseInt(searchParams.get('page') || '1', 10);
  const activePage = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;

  const [posts, setPosts] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [categories, setCategories] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [searchInput, setSearchInput] = useState(activeSearch);
  const listTopRef = useRef(null);

  const pageMeta = getLearnPageMetadata(location.pathname);

  // Keep controlled search input in sync on back/forward or clear links
  useEffect(() => {
    setSearchInput(activeSearch);
  }, [activeSearch]);

  // Debounce search input -> URL ?search= parameter (resetting page to 1)
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === activeSearch) return undefined;

    const timer = setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (trimmed) {
        next.set('search', trimmed);
      } else {
        next.delete('search');
      }
      next.delete('page');
      setSearchParams(next, { replace: true });
    }, 280);

    return () => clearTimeout(timer);
  }, [searchInput, activeSearch, searchParams, setSearchParams]);

  // Load categories and total stats once on mount
  useEffect(() => {
    let active = true;
    Promise.all([
      fetchBlogCategories().catch(() => []),
      fetchBlogStats().catch(() => null),
    ]).then(([categoriesData, statsData]) => {
      if (!active) return;
      const list = Array.isArray(categoriesData) ? categoriesData : categoriesData?.results || [];
      setCategories(list);
      setStats(statsData);
    });
    return () => { active = false; };
  }, []);

  // Load filtered/paginated posts whenever filters or page change
  useEffect(() => {
    let active = true;
    async function loadPosts() {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchBlogPosts({
          category: activeCategory || undefined,
          tag: activeTag || undefined,
          search: activeSearch || undefined,
          page: activePage,
          pageSize: PAGE_SIZE,
        });
        if (!active) return;
        const results = Array.isArray(data) ? data : data?.results || [];
        const count = typeof data?.count === 'number' ? data.count : results.length;
        setPosts(results);
        setTotalCount(count);
      } catch (err) {
        if (!active) return;
        setError(err.message);
        setPosts([]);
        setTotalCount(0);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadPosts();
    return () => { active = false; };
  }, [activeCategory, activeTag, activeSearch, activePage, reloadKey]);

  const matchedCategory = useMemo(
    () => categories.find((cat) => cat.slug === activeCategory) || null,
    [categories, activeCategory]
  );

  const matchedCategoryName = useMemo(() => {
    if (!activeCategory) return '';
    if (matchedCategory?.name) return matchedCategory.name;
    const postMatch = posts.find((post) => post.category?.slug === activeCategory);
    if (postMatch?.category?.name) return postMatch.category.name;
    return activeCategory.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }, [activeCategory, matchedCategory, posts]);

  const hasFilter = Boolean(activeCategory || activeTag || activeSearch);
  const hasThinQuery = Boolean(activeTag || activeSearch || activePage > 1);
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const heading = activeCategory
    ? matchedCategoryName
    : activeTag
      ? `Posts tagged #${activeTag}`
      : 'GenesisOs AI Coach Blog';

  const summaryCount = hasFilter ? totalCount : (stats?.published_post_count ?? totalCount);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    const trimmed = searchInput.trim();
    const next = new URLSearchParams(searchParams);
    if (trimmed) {
      next.set('search', trimmed);
    } else {
      next.delete('search');
    }
    next.delete('page');
    setSearchParams(next, { replace: true });
  };

  const handleClearSearch = () => {
    setSearchInput('');
    const next = new URLSearchParams(searchParams);
    next.delete('search');
    next.delete('page');
    setSearchParams(next, { replace: true });
  };

  const handleClearTag = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('tag');
    next.delete('page');
    setSearchParams(next, { replace: true });
  };

  const handlePageChange = (targetPage) => {
    const safePage = Math.max(1, Math.min(totalPages, targetPage));
    const next = new URLSearchParams(searchParams);
    if (safePage <= 1) {
      next.delete('page');
    } else {
      next.set('page', String(safePage));
    }
    setSearchParams(next);
    if (listTopRef.current) {
      listTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const buildCategoryUrl = (slug) => {
    const next = new URLSearchParams();
    if (activeSearch) next.set('search', activeSearch);
    if (activeTag) next.set('tag', activeTag);
    const qs = next.toString();
    const base = slug ? `${LEARN_PATHS.BLOG}/category/${slug}` : LEARN_PATHS.BLOG;
    return qs ? `${base}?${qs}` : base;
  };

  const totalPublishedCount = stats?.published_post_count ?? totalCount;

  return (
    <div className="learn-page learn-blog-list" ref={listTopRef}>
      <Helmet>
        <title>{pageMeta.title}</title>
        <meta name="description" content={pageMeta.description} />
        <meta name="robots" content={isStagingLearnHostname() ? 'noindex,nofollow' : (hasThinQuery ? 'noindex,follow' : pageMeta.robots)} />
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
        <h1>{heading}</h1>
        <p>{matchedCategory?.description || pageMeta.description}</p>
        <p className="blog-list-meta">
          {loading ? 'Loading articles…' : (
            <>
              {summaryCount} article{summaryCount !== 1 ? 's' : ''}
              {activeCategory ? ` in ${matchedCategoryName}` : ''}
              {activeTag ? ` tagged #${activeTag}` : ''}
              {activeSearch ? ` matching “${activeSearch}”` : ''}
            </>
          )}
        </p>

        {/* Discovery Toolbar: Search + Category Filter Tabs */}
        <div className="blog-discovery-bar">
          <form className="blog-search-form" role="search" onSubmit={handleSearchSubmit}>
            <label htmlFor="blog-search-input" className="blog-sr-only">
              Search blog articles
            </label>
            <Search size={18} className="blog-search-icon" aria-hidden="true" />
            <input
              id="blog-search-input"
              type="search"
              className="blog-search-input"
              placeholder="Search NaCCA guides, subjects, or topics…"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
            {searchInput && (
              <button
                type="button"
                className="blog-search-clear"
                onClick={handleClearSearch}
                aria-label="Clear search"
              >
                <X size={16} aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </form>

          {categories.length > 0 && (
            <nav className="blog-category-tabs" aria-label="Filter articles by category">
              <Link
                to={buildCategoryUrl('')}
                className={`blog-category-tab${!activeCategory ? ' is-active' : ''}`}
                aria-current={!activeCategory ? 'page' : undefined}
                onClick={() => playSelect()}
              >
                {!activeCategory && (
                  <motion.span
                    layoutId="blog-active-category-pill"
                    transition={SPRING.pill}
                    className="blog-category-active-pill"
                    aria-hidden="true"
                  />
                )}
                <span>All Articles</span>
                <span className="blog-category-count">{totalPublishedCount}</span>
              </Link>
              {categories.map((cat) => (
                <Link
                  key={cat.slug}
                  to={buildCategoryUrl(cat.slug)}
                  className={`blog-category-tab${activeCategory === cat.slug ? ' is-active' : ''}`}
                  aria-current={activeCategory === cat.slug ? 'page' : undefined}
                  onClick={() => playSelect()}
                >
                  {activeCategory === cat.slug && (
                    <motion.span
                      layoutId="blog-active-category-pill"
                      transition={SPRING.pill}
                      className="blog-category-active-pill"
                      aria-hidden="true"
                    />
                  )}
                  <span>{cat.name}</span>
                  {typeof cat.post_count === 'number' && (
                    <span className="blog-category-count">{cat.post_count}</span>
                  )}
                </Link>
              ))}
            </nav>
          )}
        </div>

        {(activeTag || activeSearch) && (
          <div className="blog-active-filter-bar" role="status" aria-live="polite">
            {activeTag && (
              <button type="button" onClick={handleClearTag} className="blog-tag-pill blog-filter-chip">
                Tag: #{activeTag} <X size={14} aria-hidden="true" />
              </button>
            )}
            {activeSearch && (
              <button type="button" onClick={handleClearSearch} className="blog-tag-pill blog-filter-chip">
                Search: “{activeSearch}” <X size={14} aria-hidden="true" />
              </button>
            )}
            {hasFilter && (
              <Link to={LEARN_PATHS.BLOG} className="blog-reset-link">
                Reset all filters
              </Link>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="learn-error" role="alert">
          <p>Failed to load blog posts: {error}</p>
          <button type="button" className="blog-retry-btn" onClick={() => setReloadKey((key) => key + 1)}>
            Try again
          </button>
        </div>
      )}

      <motion.section
        id="main-content"
        className="blog-post-grid"
        aria-busy={loading}
        key={`${activeCategory}|${activeTag}|${activeSearch}|${activePage}`}
        variants={playfulStaggerContainer}
        initial="initial"
        animate="animate"
      >
        {!loading && posts.length === 0 && !error && (
          <div className="learn-empty-state">
            <p>
              {activeSearch
                ? `No articles matched “${activeSearch}”. Try a broader keyword or clear your filters.`
                : activeCategory
                  ? `No blog posts found in ${matchedCategoryName}.`
                  : activeTag
                    ? `No blog posts found for tag #${activeTag}.`
                    : 'No blog posts available yet. Check back soon.'}
            </p>
            <Link to={hasFilter ? LEARN_PATHS.BLOG : LEARN_PATHS.HOME} className="blog-tag-pill">
              {hasFilter ? 'Show all posts' : 'Back to AI Coach'}
            </Link>
          </div>
        )}

        {posts.map((post, index) => (
          <motion.article
            key={post.slug || post.id}
            className="blog-post-card"
            {...(index < 2
              ? {
                initial: { opacity: 0, y: 22, scale: 0.96 },
                animate: { opacity: 1, y: 0, scale: 1 },
                transition: { ...SPRING.bouncy, delay: index * 0.06 },
              }
              : {
                initial: { opacity: 0, y: 22, scale: 0.96 },
                whileInView: { opacity: 1, y: 0, scale: 1 },
                viewport: { once: true, amount: 0.12 },
                transition: { ...SPRING.bouncy, delay: (index % 3) * 0.05 },
              })}
            whileHover={{ y: -5, scale: 1.01, transition: SPRING.bouncy }}
            whileTap={{ scale: 0.985 }}
          >
            <BlogCardThumbnail
              src={post.featured_image}
              categoryName={post.category?.name}
            />
            <div className="post-meta">
              {post.category && (
                <span className="post-category">{post.category.name}</span>
              )}
              {post.published_at && (
                <time dateTime={post.published_at}>
                  {new Date(post.published_at).toLocaleDateString('en-GH', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </time>
              )}
              {post.reading_time ? (
                <span className="read-time">{post.reading_time} min read</span>
              ) : null}
            </div>
            <h2>
              <Link to={`${LEARN_PATHS.BLOG}/${post.slug}`} onClick={() => playClick()}>{post.title}</Link>
            </h2>
            {post.excerpt && <p className="post-excerpt">{post.excerpt}</p>}
            <Link to={`${LEARN_PATHS.BLOG}/${post.slug}`} className="read-more" onClick={() => playClick()}>
              Read more →
            </Link>
          </motion.article>
        ))}
      </motion.section>

      {!loading && !error && totalPages > 1 && (
        <nav className="blog-pagination" aria-label="Blog pagination">
          <button
            type="button"
            className="blog-page-btn"
            disabled={activePage <= 1}
            onClick={() => handlePageChange(activePage - 1)}
          >
            ← Previous
          </button>
          <span className="blog-page-info">
            Page {activePage} of {totalPages}
          </span>
          <button
            type="button"
            className="blog-page-btn"
            disabled={activePage >= totalPages}
            onClick={() => handlePageChange(activePage + 1)}
          >
            Next →
          </button>
        </nav>
      )}
    </div>
  );
}
