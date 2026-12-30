export const VIEW_MODE_STORAGE_KEY = 'genesis_learn_view_mode_v1';

const SHARED_EXACT_PATHS = new Set([
  '/guide',
  '/team',
  '/privacy',
  '/profile',
  '/settings',
  '/practice-mockup',
  '/math-diagram-lab',
  '/science-diagram-lab',
]);

const LEARNER_REDIRECT_PATHS = new Set([
  '/',
  '/homepage',
  '/create',
  '/assessment',
  '/learning',
  '/materials',
  '/ai-coach',
  '/plan',
]);

const LEARNER_ARTIFACT_KINDS = new Set(['lesson', 'practice', 'goal', 'quiz']);

function normalizePathname(pathname) {
  return String(pathname || '').replace(/\/+$/, '') || '/';
}

export function normalizeViewMode(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'teacher' || normalized === 'learner') {
    return normalized;
  }
  return null;
}

export function readStoredViewMode(storage, accountId) {
  if (!storage || !accountId) return null;
  try {
    const raw = storage.getItem(VIEW_MODE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (String(parsed.accountId || '') !== String(accountId)) return null;
    return normalizeViewMode(parsed.mode);
  } catch {
    return null;
  }
}

export function writeStoredViewMode(storage, accountId, mode) {
  if (!storage) return;
  const normalizedMode = normalizeViewMode(mode);
  if (!accountId || !normalizedMode) {
    clearStoredViewMode(storage);
    return;
  }
  try {
    storage.setItem(
      VIEW_MODE_STORAGE_KEY,
      JSON.stringify({ accountId: String(accountId), mode: normalizedMode }),
    );
  } catch {
    // Ignore storage quota / private mode errors.
  }
}

export function clearStoredViewMode(storage) {
  if (!storage) return;
  try {
    storage.removeItem(VIEW_MODE_STORAGE_KEY);
  } catch {
    // Ignore storage access errors.
  }
}

export function resolveActiveViewMode(session, viewModeOverride) {
  if (!session?.authenticated || session?.onboarding_required || !session?.profile?.kind) {
    return null;
  }
  return normalizeViewMode(viewModeOverride) || normalizeViewMode(session.profile.kind);
}

export function isTemporaryViewMode(session, activeViewMode) {
  return Boolean(
    session?.authenticated
    && session?.profile?.kind
    && activeViewMode
    && activeViewMode !== session.profile.kind,
  );
}

export function getDefaultHomePathForViewMode(viewMode) {
  return viewMode === 'learner' ? '/practice' : '/';
}

export function isSharedLearnPath(pathname) {
  const normalized = normalizePathname(pathname);
  if (SHARED_EXACT_PATHS.has(normalized)) return true;
  if (normalized === '/blog' || normalized.startsWith('/blog/')) return true;
  if (normalized.startsWith('/share/')) return true;
  return false;
}

export function getRedirectPathForViewMode(pathname, viewMode) {
  const normalizedViewMode = normalizeViewMode(viewMode);
  if (!normalizedViewMode) return null;
  if (isSharedLearnPath(pathname)) return null;

  const normalized = normalizePathname(pathname);
  if (normalizedViewMode === 'learner') {
    if (normalized === '/practice') return null;
    if (LEARNER_REDIRECT_PATHS.has(normalized)) return '/practice';
    return null;
  }

  if (normalizedViewMode === 'teacher') {
    if (normalized === '/practice') return '/';
    return null;
  }

  return null;
}

export function canSyncLearnArtifact(session, activeViewMode, artifactKind) {
  if (!session?.authenticated || !session?.profile?.kind) return false;
  const profileKind = normalizeViewMode(session.profile.kind);
  const currentViewMode = normalizeViewMode(activeViewMode);
  if (!profileKind) return false;
  if (currentViewMode && currentViewMode !== profileKind) return false;

  if (artifactKind === 'teacher_resource') {
    return profileKind === 'teacher';
  }
  if (LEARNER_ARTIFACT_KINDS.has(artifactKind)) {
    return profileKind === 'learner';
  }
  return true;
}

