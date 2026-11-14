import { useCallback, useState } from 'react';

const API_BASE = '/api/v1/ai-coach/question-generator';

/**
 * Hook for managing API calls to the WAEC Question Generator backend
 * Handles authentication, error management, and loading states
 */
export const useQuestionGeneratorAPI = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Get authentication token from localStorage or context
  const getAuthToken = () => {
    return localStorage.getItem('authToken') || '';
  };

  const fetchAPI = useCallback(async (endpoint, options = {}) => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers: {
          'Authorization': `Bearer ${getAuthToken()}`,
          'Content-Type': 'application/json',
          ...options.headers,
        },
      });

      if (!response.ok) {
        const data = await response.json();
        const errorMsg = data.error || `HTTP ${response.status}`;
        
        // Handle rate limiting specifically
        if (response.status === 429) {
          setError({
            status: 429,
            message: errorMsg,
            retry_after: data.retry_after_seconds,
          });
        } else {
          setError({
            status: response.status,
            message: errorMsg,
            details: data,
          });
        }
        
        throw new Error(errorMsg);
      }

      return await response.json();
    } catch (err) {
      if (!error) { // Only set if not already set by response handler
        setError({
          message: err.message || 'Unknown error occurred',
          details: err,
        });
      }
      throw err;
    } finally {
      setLoading(false);
    }
  }, [error]);

  return { fetchAPI, loading, error, setError };
};

/**
 * Hook for creating a generation config
 */
export const useCreateConfig = () => {
  const { fetchAPI, loading, error, setError } = useQuestionGeneratorAPI();

  const createConfig = useCallback(async (configData) => {
    try {
      return await fetchAPI('/configs/', {
        method: 'POST',
        body: JSON.stringify(configData),
      });
    } catch (err) {
      throw err;
    }
  }, [fetchAPI]);

  return { createConfig, loading, error, setError };
};

/**
 * Hook for generating questions from a config
 */
export const useGenerateQuestions = () => {
  const { fetchAPI, loading, error, setError } = useQuestionGeneratorAPI();

  const generate = useCallback(async (configId, useMock = false) => {
    try {
      return await fetchAPI(`/configs/${configId}/generate_questions/`, {
        method: 'POST',
        body: JSON.stringify({ use_mock: useMock }),
      });
    } catch (err) {
      throw err;
    }
  }, [fetchAPI]);

  return { generate, loading, error, setError };
};

/**
 * Hook for fetching all questions with filters
 */
export const useGetQuestions = () => {
  const { fetchAPI, loading, error, setError } = useQuestionGeneratorAPI();

  const getQuestions = useCallback(async (params = {}) => {
    try {
      const queryParams = new URLSearchParams(params);
      return await fetchAPI(`/questions/?${queryParams.toString()}`, {
        method: 'GET',
      });
    } catch (err) {
      throw err;
    }
  }, [fetchAPI]);

  return { getQuestions, loading, error, setError };
};

/**
 * Hook for updating a single question
 */
export const useUpdateQuestion = () => {
  const { fetchAPI, loading, error, setError } = useQuestionGeneratorAPI();

  const updateQuestion = useCallback(async (questionId, updateData) => {
    try {
      return await fetchAPI(`/questions/${questionId}/`, {
        method: 'PATCH',
        body: JSON.stringify(updateData),
      });
    } catch (err) {
      throw err;
    }
  }, [fetchAPI]);

  return { updateQuestion, loading, error, setError };
};

/**
 * Hook for approving a question
 */
export const useApproveQuestion = () => {
  const { fetchAPI, loading, error, setError } = useQuestionGeneratorAPI();

  const approve = useCallback(async (questionId, reason = '') => {
    try {
      return await fetchAPI(`/questions/${questionId}/approve/`, {
        method: 'POST',
        body: JSON.stringify({ status: 'approved', reason }),
      });
    } catch (err) {
      throw err;
    }
  }, [fetchAPI]);

  return { approve, loading, error, setError };
};

/**
 * Hook for bulk operations on questions
 */
export const useBulkActions = () => {
  const { fetchAPI, loading, error, setError } = useQuestionGeneratorAPI();

  const bulkApprove = useCallback(async (questionIds, status = 'approved') => {
    try {
      return await fetchAPI('/bulk-actions/bulk_approve/', {
        method: 'POST',
        body: JSON.stringify({ question_ids: questionIds, status }),
      });
    } catch (err) {
      throw err;
    }
  }, [fetchAPI]);

  const bulkDelete = useCallback(async (questionIds) => {
    try {
      return await fetchAPI('/bulk-actions/bulk_delete/', {
        method: 'POST',
        body: JSON.stringify({ question_ids: questionIds }),
      });
    } catch (err) {
      throw err;
    }
  }, [fetchAPI]);

  return { bulkApprove, bulkDelete, loading, error, setError };
};

/**
 * Hook for debounced search/filter
 */
export const useDebounce = (value, delay = 300) => {
  const [debouncedValue, setDebouncedValue] = useState(value);

  React.useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(handler);
  }, [value, delay]);

  return debouncedValue;
};

/**
 * Hook for polling generation status
 */
export const usePollStatus = (configId, isGenerating, pollInterval = 1000) => {
  const [status, setStatus] = useState(null);
  const { fetchAPI } = useQuestionGeneratorAPI();

  React.useEffect(() => {
    if (!isGenerating || !configId) return;

    const poll = async () => {
      try {
        const data = await fetchAPI(`/configs/${configId}/`, {
          method: 'GET',
        });
        setStatus(data);
      } catch (err) {
        // Error handling in useGenerateQuestions
      }
    };

    poll(); // Initial call
    const interval = setInterval(poll, pollInterval);

    return () => clearInterval(interval);
  }, [configId, isGenerating, pollInterval, fetchAPI]);

  return status;
};
