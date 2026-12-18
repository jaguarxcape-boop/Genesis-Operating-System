export class LearnerRequestError extends Error {
  constructor(message, retryAfterMs = 0, code = '') {
    super(message);
    this.name = 'LearnerRequestError';
    this.retryAfterMs = retryAfterMs;
    this.code = code;
  }
}

function retryDelay(value) {
  if (!value) return 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 2147483647);
  const date = Date.parse(value);
  return Number.isNaN(date) ? 0 : Math.min(Math.max(0, date - Date.now()), 2147483647);
}

export async function readLearnerResponse(response, fallback, objectiveValidationMessage = '') {
  let data;
  try {
    data = await response.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    data = null;
  }
  if (!response.ok) {
    if (response.status === 429) {
      const delay = retryDelay(response.headers.get('Retry-After'))
        || (typeof data?.retry_after_seconds === 'number' ? retryDelay(String(data.retry_after_seconds)) : 0);
      const wait = delay ? ` Please wait ${Math.ceil(delay / 1000)} seconds before trying again.` : ' Please wait before trying again.';
      throw new LearnerRequestError(`Too many requests.${wait}`, delay, 'rate_limit');
    }
    const hasDetail = response.status < 500 && typeof (data?.error || data?.detail) === 'string';
    const objectiveValidation = !hasDetail && response.status === 400 && data?.objectives && objectiveValidationMessage;
    const message = hasDetail
      ? data.error || data.detail
      : objectiveValidation ? objectiveValidationMessage : fallback;
    throw new LearnerRequestError(message, 0, objectiveValidation ? 'objective_validation' : '');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new LearnerRequestError('The response was incomplete. Please try again.');
  }
  return data;
}

export function learnerErrorMessage(error, fallback) {
  return error instanceof LearnerRequestError ? error.message : fallback;
}
