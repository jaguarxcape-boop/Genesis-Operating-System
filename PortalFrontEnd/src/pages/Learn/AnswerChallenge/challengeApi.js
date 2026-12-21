import { API_BASE_URL, getRuntimeConfig } from '../../../api/config';

const CHALLENGE_BASE_URL = `${API_BASE_URL}/ai-coach/question-generator/public/challenge`;

export function isAnswerChallengeEnabled() {
  const runtime = getRuntimeConfig();
  if (runtime && typeof runtime.answerChallengeEnabled === 'boolean') {
    return runtime.answerChallengeEnabled;
  }
  return true;
}

async function readErrorMessage(response, fallback) {
  try {
    const data = await response.json();
    if (data && typeof data.error === 'string' && data.error.trim()) {
      return data.error.trim();
    }
    if (data && typeof data.detail === 'string' && data.detail.trim()) {
      return data.detail.trim();
    }
  } catch {
    // Ignore invalid JSON error bodies and fall back to friendly copy.
  }
  return fallback;
}

export async function challengeAnswer(payload, { signal } = {}) {
  const response = await fetch(`${CHALLENGE_BASE_URL}/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    if (response.status === 429) {
      throw new Error('You have reached the hourly limit for challenging answers. Please try again later.');
    }
    const message = await readErrorMessage(
      response,
      'Could not verify this answer right now. Please try again.',
    );
    throw new Error(message);
  }

  return response.json();
}

export async function respondToChallenge(challengeId, { accepted, comment = '' } = {}) {
  const response = await fetch(`${CHALLENGE_BASE_URL}/${challengeId}/response/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accepted: Boolean(accepted), comment }),
  });

  if (!response.ok) {
    const message = await readErrorMessage(
      response,
      'Could not save your response. Please try again.',
    );
    throw new Error(message);
  }

  return response.json();
}
