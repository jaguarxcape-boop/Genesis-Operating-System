import { API_BASE_URL } from '../../api/config';

const BASE = `${API_BASE_URL}/learn/auth`;

let sessionExpiredHandler = null;

export function registerSessionExpiredHandler(handler) {
  sessionExpiredHandler = typeof handler === 'function' ? handler : null;
  return () => {
    if (sessionExpiredHandler === handler) {
      sessionExpiredHandler = null;
    }
  };
}

function notifySessionExpired(detail) {
  if (typeof sessionExpiredHandler !== 'function') return;
  try {
    sessionExpiredHandler(detail);
  } catch {
    // Never let subscriber errors swallow the original API error.
  }
}

async function readJson(response) {
  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }
  if (!response.ok) {
    if (response.status === 401 && data?.code === 'session_expired') {
      notifySessionExpired(data.detail || 'Your 7-day session has expired. Please sign in again.');
    }
    const error = new Error(data.detail || 'Request could not be completed.');
    error.status = response.status;
    error.code = data.code || null;
    error.data = data;
    throw error;
  }
  return data;
}

async function getCsrfToken() {
  const response = await fetch(`${BASE}/csrf/`, { credentials: 'include' });
  const data = await readJson(response);
  return data.csrfToken;
}

export async function getLearnSession() {
  const response = await fetch(`${BASE}/me/`, { credentials: 'include' });
  if (response.status === 401) {
    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }
    if (data?.code === 'session_expired') {
      return {
        authenticated: false,
        expired: true,
        code: 'session_expired',
        detail: data.detail || 'Your 7-day session has expired. Please sign in again.',
      };
    }
    return null;
  }
  return readJson(response);
}

export async function requestLearnOtp(phone) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/otp/request/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify({ phone }),
  });
  return readJson(response);
}

export async function verifyLearnOtp({
  phone,
  code,
  kind,
  displayName,
  gradeLevel,
  subjects,
  schoolName,
  preferredDialect,
  preferences,
  consent,
}) {
  const csrfToken = await getCsrfToken();
  const body = {
    phone,
    code,
    kind,
    display_name: displayName,
    grade_level: gradeLevel,
    subjects,
    consent,
    consent_version: '2026-01',
  };
  if (schoolName !== undefined) body.school_name = schoolName;
  if (preferredDialect !== undefined) body.preferred_dialect = preferredDialect;
  if (preferences !== undefined) body.preferences = preferences;
  const response = await fetch(`${BASE}/otp/verify/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify(body),
  });
  return readJson(response);
}

export async function completeLearnOnboarding({
  kind,
  displayName,
  gradeLevel,
  subjects,
  schoolName,
  preferredDialect,
  preferences,
  consent,
}) {
  const csrfToken = await getCsrfToken();
  const body = {
    kind,
    display_name: displayName,
    grade_level: gradeLevel,
    subjects,
    consent,
    consent_version: '2026-01',
  };
  if (schoolName !== undefined) body.school_name = schoolName;
  if (preferredDialect !== undefined) body.preferred_dialect = preferredDialect;
  if (preferences !== undefined) body.preferences = preferences;
  const response = await fetch(`${BASE}/onboarding/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify(body),
  });
  return readJson(response);
}

export async function logoutLearn() {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/logout/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
  });
  return readJson(response);
}

export async function logoutAllLearn() {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/logout-all/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
  });
  return readJson(response);
}

export async function importGuestLearnData({ lessons, goals, practice }) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/guest/import/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify({ lessons, goals, practice }),
  });
  return readJson(response);
}

export async function upsertLearnArtifact({ kind, externalId, payload, version }) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/artifacts/upsert/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify({ kind, external_id: externalId, payload, version }),
  });
  return readJson(response);
}

export async function listLearnArtifacts(kind = '') {
  const response = await fetch(`${BASE}/artifacts/${kind ? `?kind=${encodeURIComponent(kind)}` : ''}`, {
    credentials: 'include',
  });
  return readJson(response);
}

export async function setLearnPin(pin) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/security/pin/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify({ pin }),
  });
  return readJson(response);
}

export async function listLearnProfiles() {
  const response = await fetch(`${BASE}/profiles/`, { credentials: 'include' });
  return readJson(response);
}

export async function createLearnProfile(profile) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/profiles/create/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify(profile),
  });
  return readJson(response);
}

export async function updateLearnProfile(payload) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/profiles/update/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify(payload || {}),
  });
  return readJson(response);
}

export async function updateLearnPreferences(payload) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/preferences/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify(payload || {}),
  });
  return readJson(response);
}

export async function switchLearnProfile(profileId) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/profiles/switch/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify({ profile_id: profileId }),
  });
  return readJson(response);
}

export async function deleteLearnProfile(profileId) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/profiles/delete/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify({ profile_id: profileId }),
  });
  return readJson(response);
}

export async function listLearnSessions() {
  const response = await fetch(`${BASE}/sessions/`, { credentials: 'include' });
  return readJson(response);
}

export async function revokeLearnSession(sessionId) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/sessions/revoke/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify({ session_id: sessionId }),
  });
  return readJson(response);
}

export async function setLearnRecoveryEmail(email) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/security/recovery-email/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify({ email }),
  });
  return readJson(response);
}

export async function createLearnShare(artifactId) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/shares/create/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify({ artifact_id: artifactId }),
  });
  return readJson(response);
}

export async function revokeLearnShare(shareId) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/shares/revoke/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify({ share_id: shareId }),
  });
  return readJson(response);
}

export async function deleteLearnAccount(confirmation) {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/account/delete/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify({ confirmation }),
  });
  return readJson(response);
}

export async function reportLearnShare(token, reason, details = '') {
  const csrfToken = await getCsrfToken();
  const response = await fetch(`${BASE}/shares/${encodeURIComponent(token)}/report/`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken },
    body: JSON.stringify({ reason, details }),
  });
  return readJson(response);
}

export async function getLearnShare(token) {
  const response = await fetch(`${BASE}/shares/${encodeURIComponent(token)}/`, {
    credentials: 'include',
  });
  return readJson(response);
}
