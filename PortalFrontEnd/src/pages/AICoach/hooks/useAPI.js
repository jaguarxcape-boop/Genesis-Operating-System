import { useState, useCallback, useEffect, useRef } from 'react';

/**
 * useAPI.js - Complete API integration layer for AICoach
 * Maps to backend: /api/v1/question-generator/
 * 
 * Endpoints:
 * - POST   /configs/ - Create generation config
 * - GET    /configs/{id}/ - Get config details
 * - POST   /configs/{id}/generate_questions/ - Generate questions
 * - GET    /questions/ - List questions (filterable)
 * - GET    /questions/{id}/ - Get question details
 * - PATCH  /questions/{id}/ - Update question
 * - DELETE /questions/{id}/ - Delete question
 * - PATCH  /bulk-actions/ - Approve/Reject/Delete multiple
 */

const API_BASE = import.meta.env.VITE_API_BASE || '/api/v1/question-generator';
const AUTH_TOKEN_KEY = import.meta.env.VITE_AUTH_TOKEN_KEY || 'authToken';

/**
 * Get authentication token from localStorage
 */
function getAuthToken() {
  return localStorage.getItem(AUTH_TOKEN_KEY) || '';
}

/**
 * Base fetch function with auth and error handling
 */
async function fetchAPI(endpoint, options = {}) {
  const token = getAuthToken();
  const url = `${API_BASE}${endpoint}`;
  
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  console.log(`[API] ${options.method || 'GET'} ${url}`);

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    const data = await response.json().catch(() => null);

    // Handle rate limiting
    if (response.status === 429) {
      const error = new Error(data?.error || 'Rate limited');
      error.status = 429;
      error.retryAfter = data?.retry_after_seconds || 60;
      console.warn(`[API] Rate limited - retry after ${error.retryAfter}s`);
      throw error;
    }

    if (!response.ok) {
      const errorMsg = data?.error || data?.detail || data?.message || `HTTP ${response.status}`;
      const error = new Error(errorMsg);
      error.status = response.status;
      error.data = data;
      console.error(`[API] Error ${response.status}: ${errorMsg}`);
      throw error;
    }

    console.log(`[API] Success ${response.status}`);
    return data;
  } catch (error) {
    console.error(`[API] Exception:`, error.message);
    throw error;
  }
}

/**
 * Hook: Create a question generation config
 * POST /configs/
 */
export function useCreateConfig() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const createConfig = useCallback(async (configData) => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetchAPI('/configs/', {
        method: 'POST',
        body: JSON.stringify(configData),
      });
      return response;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return { createConfig, loading, error };
}

/**
 * Hook: Generate questions from a config
 * POST /configs/{id}/generate_questions/
 */
export function useGenerateQuestions() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const generate = useCallback(async (configId, useMock = false) => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetchAPI(`/configs/${configId}/generate_questions/`, {
        method: 'POST',
        body: JSON.stringify({ use_mock: useMock }),
      });
      return response;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return { generate, loading, error };
}

/**
 * Hook: Poll for generation status
 * GET /configs/{id}/status/
 */
export function usePollStatus(configId, onComplete) {
  const [status, setStatus] = useState('pending');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const pollIntervalRef = useRef(null);

  const poll = useCallback(async () => {
    if (!configId) return;

    setLoading(true);
    try {
      const response = await fetchAPI(`/configs/${configId}/status/`);
      
      setStatus(response.status);
      setProgress(response.progress || 0);
      setError(response.error || null);

      if (response.status === 'completed' || response.status === 'failed') {
        if (pollIntervalRef.current) {
          clearInterval(pollIntervalRef.current);
        }
        onComplete?.();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [configId, onComplete]);

  useEffect(() => {
    if (!configId) return;

    // Poll immediately and then every 2 seconds
    poll();
    pollIntervalRef.current = setInterval(poll, 2000);

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, [configId, poll]);

  return { status, progress, error, loading };
}

/**
 * Hook: Get questions with filtering
 * GET /questions/?batch_id=&status=&bloom_level=&search=&page=
 */
export function useGetQuestions(options = {}) {
  const {
    batchId,
    status,
    bloomLevel,
    search,
    page = 1,
    pageSize = 25,
  } = options;

  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [hasMore, setHasMore] = useState(false);

  useEffect(() => {
    const fetchQuestions = async () => {
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams();
        if (batchId) params.append('config', batchId);
        if (status) params.append('approval_status', status);
        if (bloomLevel) params.append('bloom_level', bloomLevel);
        if (search) params.append('search', search);
        params.append('page', page);
        params.append('page_size', pageSize);

        const response = await fetchAPI(`/questions/?${params.toString()}`);
        
        setQuestions(response.results || []);
        setHasMore(response.next !== null);
      } catch (err) {
        setError(err.message);
        setQuestions([]);
      } finally {
        setLoading(false);
      }
    };

    fetchQuestions();
  }, [batchId, status, bloomLevel, search, page, pageSize]);

  return { questions, loading, error, hasMore };
}

/**
 * Hook: Update a single question
 * PATCH /questions/{id}/
 */
export function useUpdateQuestion() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const updateQuestion = useCallback(async (questionId, updates) => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetchAPI(`/questions/${questionId}/`, {
        method: 'PATCH',
        body: JSON.stringify({
          question_text: updates.stem,
          options: {
            A: updates.option_a,
            B: updates.option_b,
            C: updates.option_c,
            D: updates.option_d,
          },
          correct_answer: updates.correct_answer,
          explanation: updates.explanation,
        }),
      });
      return response;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return { updateQuestion, loading, error };
}

/**
 * Hook: Delete a single question
 * DELETE /questions/{id}/
 */
export function useDeleteQuestion() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const deleteQuestion = useCallback(async (questionId) => {
    setLoading(true);
    setError(null);

    try {
      await fetchAPI(`/questions/${questionId}/`, {
        method: 'DELETE',
      });
      return true;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return { deleteQuestion, loading, error };
}

/**
 * Hook: Bulk approve/reject/delete questions
 * PATCH /bulk-actions/
 */
export function useBulkActions() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const bulkApprove = useCallback(async ({ ids }) => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetchAPI('/bulk-actions/', {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'approve',
          question_ids: ids,
        }),
      });
      return response;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const bulkReject = useCallback(async ({ ids, reason, notes }) => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetchAPI('/bulk-actions/', {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'reject',
          question_ids: ids,
          reason,
          notes,
        }),
      });
      return response;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const bulkDelete = useCallback(async ({ ids }) => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetchAPI('/bulk-actions/', {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'delete',
          question_ids: ids,
        }),
      });
      return response;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return { bulkApprove, bulkReject, bulkDelete, loading, error };
}

/**
 * Hook: Get curriculum indicators
 * GET /indicators/?search=
 */
export function useGetIndicators(search = '') {
  const [indicators, setIndicators] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!search && indicators.length > 0) return; // Cache if already loaded

    const fetchIndicators = async () => {
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams();
        if (search) params.append('search', search);
        params.append('page_size', '100'); // Get more results for indicator selection

        const response = await fetchAPI(`/indicators/?${params.toString()}`);
        setIndicators(response.results || response);
      } catch (err) {
        setError(err.message);
        setIndicators([]);
      } finally {
        setLoading(false);
      }
    };

    fetchIndicators();
  }, [search]);

  return { indicators, loading, error };
}

/**
 * Utility: Check if error is a rate limit error
 */
export function isRateLimitError(error) {
  return error?.status === 429 || error?.message?.includes('rate');
}

/**
 * Utility: Get retry delay in seconds
 */
export function getRetryDelay(error) {
  return error?.retryAfter || 60;
}
