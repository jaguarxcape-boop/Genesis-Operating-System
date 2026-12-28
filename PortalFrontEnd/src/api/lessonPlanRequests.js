import { apiPost } from './auth/client';

// The server's AI step budget is 50 seconds. Leave room for parsing and network
// overhead so the browser does not abort a live step and collide with its lock.
const WEEKLY_STEP_TIMEOUT_MS = 120000;
const MAX_AUTO_RETRIES = 2;
const RETRY_INTERVAL_MS = 5000;

function createAbortError() {
  const err = new Error('Generation cancelled.');
  err.name = 'AbortError';
  return err;
}

function isRateLimitError(error) {
  const status = error?.status || error?.response?.status;
  const data = error?.data || error?.response?.data || {};
  const rawMessage = String(data.detail || data.message || error?.message || '');
  return (
    status === 429 ||
    data.rate_limited === true ||
    /request was throttled/i.test(rawMessage)
  );
}

export function classifyWeeklyStepError(error) {
  if (!error || error?.name === 'AbortError') {
    return { retryable: false, delayMs: 0, reason: 'cancelled' };
  }

  // Never spam 5s retries on rate limits — caller shows the minute countdown timer.
  if (isRateLimitError(error)) {
    return { retryable: false, delayMs: 0, reason: 'rate_limit' };
  }

  const status = Number(error?.status || error?.response?.status);
  const data = error?.data || error?.response?.data || {};

  // Explicit client / validation / auth errors must not auto-retry.
  if (Number.isFinite(status) && status >= 400 && status < 500) {
    return { retryable: false, delayMs: 0, reason: 'client_error' };
  }

  // Backend busy lock with an explicit safe retry delay.
  const retryAfterSeconds = Number(data?.retry_after_seconds);
  if (
    status === 503 &&
    data?.retryable === true &&
    Number.isFinite(retryAfterSeconds) &&
    retryAfterSeconds > 0 &&
    retryAfterSeconds <= 60
  ) {
    return {
      retryable: true,
      delayMs: Math.max(RETRY_INTERVAL_MS, Math.ceil(retryAfterSeconds) * 1000),
      reason: 'Server is busy finishing another step',
    };
  }

  // Transient server errors (respect explicit server opt-out such as after
  // backend outline repair has already run).
  if (status === 500 || status === 502 || status === 503 || status === 504) {
    if (data?.retryable === false) {
      return { retryable: false, delayMs: 0, reason: 'non_retryable_server_error' };
    }
    return {
      retryable: true,
      delayMs: RETRY_INTERVAL_MS,
      reason: 'Temporary server error',
    };
  }

  // Network drops or request timeouts (no HTTP status returned).
  const msg = String(error?.message || '');
  if (
    error?.name === 'TypeError' ||
    error?.name === 'TimeoutError' ||
    /timed?\s*out|failed to fetch|network/i.test(msg)
  ) {
    return {
      retryable: true,
      delayMs: RETRY_INTERVAL_MS,
      reason: 'Connection or timeout issue',
    };
  }

  return { retryable: false, delayMs: 0, reason: 'unknown' };
}

function waitWithCountdown({ delayMs, signal, onTick }) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    const totalSeconds = Math.max(1, Math.ceil(delayMs / 1000));
    let remaining = totalSeconds;
    let timerId = null;

    const cleanup = () => {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      signal?.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      cleanup();
      reject(createAbortError());
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    const tick = () => {
      onTick?.(remaining);
      if (remaining <= 0) {
        cleanup();
        resolve();
        return;
      }
      remaining -= 1;
      timerId = setTimeout(tick, 1000);
    };

    tick();
  });
}

export async function postWeeklyLessonPlanStep(endpoint, payload, options = {}) {
  const { onRetryStateChange, signal, ...requestOptions } = options;
  let retriesUsed = 0;

  try {
    while (true) {
      if (signal?.aborted) {
        throw createAbortError();
      }
      try {
        const result = await apiPost(endpoint, payload, {
          ...requestOptions,
          timeoutMs: WEEKLY_STEP_TIMEOUT_MS,
        });
        onRetryStateChange?.(null);
        return result;
      } catch (error) {
        if (signal?.aborted) {
          throw createAbortError();
        }
        const classification = classifyWeeklyStepError(error);
        if (!classification.retryable || retriesUsed >= MAX_AUTO_RETRIES) {
          if (classification.retryable && retriesUsed >= MAX_AUTO_RETRIES) {
            error.autoRetriesExhausted = true;
          }
          onRetryStateChange?.(null);
          throw error;
        }

        retriesUsed += 1;
        const totalWaitSeconds = Math.max(1, Math.ceil(classification.delayMs / 1000));
        await waitWithCountdown({
          delayMs: classification.delayMs,
          signal,
          onTick: (secondsRemaining) => {
            onRetryStateChange?.({
              active: true,
              attempt: retriesUsed,
              maxRetries: MAX_AUTO_RETRIES,
              secondsRemaining,
              totalWaitSeconds,
              step: payload?.weekly_plan_step || 'step',
              reason: classification.reason,
            });
          },
        });
      }
    }
  } finally {
    onRetryStateChange?.(null);
  }
}

export async function extractLessonSourceMaterial(files, { isPublic = false } = {}) {
  const formData = new FormData();
  files.forEach((file) => formData.append('files', file));
  const endpoint = isPublic
    ? '/lessons/public/source-material/extract/'
    : '/lessons/source-material/extract/';

  return await apiPost(endpoint, formData, {
    skipAuth: isPublic,
    timeoutMs: 120000,
  });
}
