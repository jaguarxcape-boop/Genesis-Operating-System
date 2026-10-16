import { apiPost } from './auth/client';

const WEEKLY_STEP_TIMEOUT_MS = 70000;
const MAX_BUSY_RETRIES = 1;

export async function postWeeklyLessonPlanStep(endpoint, payload, options = {}) {
  let busyRetries = 0;

  while (true) {
    try {
      return await apiPost(endpoint, payload, {
        ...options,
        timeoutMs: WEEKLY_STEP_TIMEOUT_MS,
      });
    } catch (error) {
      const retryAfterSeconds = Number(error?.data?.retry_after_seconds);
      const isRetryableBusyResponse = error?.status === 503 &&
        error?.data?.retryable === true &&
        Number.isFinite(retryAfterSeconds) &&
        retryAfterSeconds > 0 &&
        retryAfterSeconds <= 60;

      if (!isRetryableBusyResponse || busyRetries >= MAX_BUSY_RETRIES) throw error;

      busyRetries += 1;
      await new Promise((resolve) => {
        setTimeout(resolve, retryAfterSeconds * 1000);
      });
    }
  }
}
