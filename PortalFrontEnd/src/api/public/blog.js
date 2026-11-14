/**
 * Public Blog API Service
 * Unauthenticated calls for fetching blog posts and categories.
 */

import { apiGet } from '../auth/client';

/** Fetch all published blog posts. */
export async function fetchBlogPosts() {
  return await apiGet('/blog/posts/', { skipAuth: true });
}

/** Fetch a single published blog post by slug. */
export async function fetchBlogPost(slug) {
  return await apiGet(`/blog/posts/${encodeURIComponent(slug)}/`, { skipAuth: true });
}

/** Fetch all blog categories. */
export async function fetchBlogCategories() {
  return await apiGet('/blog/categories/', { skipAuth: true });
}

/** Fetch blog stats (published post count). */
export async function fetchBlogStats() {
  return await apiGet('/blog/stats/', { skipAuth: true });
}
