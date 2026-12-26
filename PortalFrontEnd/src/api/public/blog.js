/**
 * Public Blog API Service
 * Unauthenticated calls for fetching blog posts, categories, and related guides.
 */

import { apiGet } from '../auth/client';

/**
 * Fetch published blog posts with optional server-side filters and pagination.
 * @param {object} [params]
 * @param {string} [params.category] - Category slug
 * @param {string} [params.tag] - Tag slug
 * @param {string} [params.search] - Search query
 * @param {number} [params.page] - 1-indexed page number
 * @param {number} [params.pageSize] - Items per page (max 50)
 * @param {string} [params.ordering] - 'newest' | 'oldest'
 */
export async function fetchBlogPosts(params = {}) {
  const query = new URLSearchParams();
  if (params.category) query.set('category', params.category);
  if (params.tag) query.set('tag', params.tag);
  if (params.search) query.set('search', params.search);
  if (params.page && params.page > 1) query.set('page', String(params.page));
  if (params.pageSize) query.set('page_size', String(params.pageSize));
  if (params.ordering) query.set('ordering', params.ordering);

  const qs = query.toString();
  return await apiGet(`/blog/posts/${qs ? `?${qs}` : ''}`, { skipAuth: true });
}

/** Fetch a single published blog post by slug. */
export async function fetchBlogPost(slug) {
  return await apiGet(`/blog/posts/${encodeURIComponent(slug)}/`, { skipAuth: true });
}

/** Fetch up to 3 related published blog posts for an article slug. */
export async function fetchRelatedBlogPosts(slug) {
  return await apiGet(`/blog/posts/${encodeURIComponent(slug)}/related/`, { skipAuth: true });
}

/** Fetch all blog categories with published post counts. */
export async function fetchBlogCategories() {
  return await apiGet('/blog/categories/', { skipAuth: true });
}

/** Fetch blog stats (published post count). */
export async function fetchBlogStats() {
  return await apiGet('/blog/stats/', { skipAuth: true });
}
