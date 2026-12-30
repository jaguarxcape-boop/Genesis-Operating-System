import assert from 'node:assert/strict';
import test from 'node:test';
import {
  VIEW_MODE_STORAGE_KEY,
  canSyncLearnArtifact,
  clearStoredViewMode,
  getDefaultHomePathForViewMode,
  getRedirectPathForViewMode,
  isSharedLearnPath,
  isTemporaryViewMode,
  normalizeViewMode,
  readStoredViewMode,
  resolveActiveViewMode,
  writeStoredViewMode,
} from './learnProfileMode.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

test('normalizes valid view modes and rejects invalid values', () => {
  assert.equal(normalizeViewMode('teacher'), 'teacher');
  assert.equal(normalizeViewMode(' LEARNER '), 'learner');
  assert.equal(normalizeViewMode('admin'), null);
  assert.equal(normalizeViewMode(''), null);
  assert.equal(normalizeViewMode(null), null);
});

test('reads, writes, and clears view mode scoped to account id', () => {
  const storage = createMemoryStorage();
  writeStoredViewMode(storage, 'acc-1', 'learner');
  assert.equal(readStoredViewMode(storage, 'acc-1'), 'learner');
  assert.equal(readStoredViewMode(storage, 'acc-2'), null);

  storage.setItem(VIEW_MODE_STORAGE_KEY, '{bad-json');
  assert.equal(readStoredViewMode(storage, 'acc-1'), null);

  storage.setItem(VIEW_MODE_STORAGE_KEY, JSON.stringify({ accountId: 'acc-1', mode: 'invalid' }));
  assert.equal(readStoredViewMode(storage, 'acc-1'), null);

  writeStoredViewMode(storage, 'acc-1', 'teacher');
  assert.equal(readStoredViewMode(storage, 'acc-1'), 'teacher');

  writeStoredViewMode(storage, 'acc-1', 'invalid');
  assert.equal(storage.getItem(VIEW_MODE_STORAGE_KEY), null);

  writeStoredViewMode(storage, 'acc-1', 'learner');
  clearStoredViewMode(storage);
  assert.equal(readStoredViewMode(storage, 'acc-1'), null);
});

test('resolves active view mode and detects temporary overrides', () => {
  const teacherSession = {
    authenticated: true,
    onboarding_required: false,
    account: { id: 'acc-1' },
    profile: { id: 'p-1', kind: 'teacher' },
  };
  const onboardingSession = {
    authenticated: true,
    onboarding_required: true,
    account: { id: 'acc-2' },
    profile: null,
  };

  assert.equal(resolveActiveViewMode(null, 'teacher'), null);
  assert.equal(resolveActiveViewMode({ authenticated: false }, 'learner'), null);
  assert.equal(resolveActiveViewMode(onboardingSession, 'teacher'), null);
  assert.equal(resolveActiveViewMode(teacherSession, null), 'teacher');
  assert.equal(resolveActiveViewMode(teacherSession, 'learner'), 'learner');

  assert.equal(isTemporaryViewMode(teacherSession, 'teacher'), false);
  assert.equal(isTemporaryViewMode(teacherSession, 'learner'), true);
  assert.equal(isTemporaryViewMode(null, 'learner'), false);
});

test('computes default home paths and shared Learn paths', () => {
  assert.equal(getDefaultHomePathForViewMode('learner'), '/practice');
  assert.equal(getDefaultHomePathForViewMode('teacher'), '/');
  assert.equal(getDefaultHomePathForViewMode(null), '/');

  assert.equal(isSharedLearnPath('/blog'), true);
  assert.equal(isSharedLearnPath('/blog/my-post/'), true);
  assert.equal(isSharedLearnPath('/guide'), true);
  assert.equal(isSharedLearnPath('/team'), true);
  assert.equal(isSharedLearnPath('/privacy'), true);
  assert.equal(isSharedLearnPath('/profile'), true);
  assert.equal(isSharedLearnPath('/profile/'), true);
  assert.equal(isSharedLearnPath('/settings'), true);
  assert.equal(isSharedLearnPath('/settings/'), true);
  assert.equal(isSharedLearnPath('/share/token-123'), true);
  assert.equal(isSharedLearnPath('/create'), false);
  assert.equal(isSharedLearnPath('/practice'), false);
});

test('redirects routes appropriately for guest, teacher, and learner modes', () => {
  // Guest sees everything
  assert.equal(getRedirectPathForViewMode('/', null), null);
  assert.equal(getRedirectPathForViewMode('/practice', null), null);
  assert.equal(getRedirectPathForViewMode('/create', null), null);

  // Teacher redirects /practice -> /, keeps teacher and shared pages
  assert.equal(getRedirectPathForViewMode('/practice', 'teacher'), '/');
  assert.equal(getRedirectPathForViewMode('/practice/', 'teacher'), '/');
  assert.equal(getRedirectPathForViewMode('/', 'teacher'), null);
  assert.equal(getRedirectPathForViewMode('/create', 'teacher'), null);
  assert.equal(getRedirectPathForViewMode('/ai-coach', 'teacher'), null);
  assert.equal(getRedirectPathForViewMode('/blog/post', 'teacher'), null);
  assert.equal(getRedirectPathForViewMode('/profile', 'teacher'), null);
  assert.equal(getRedirectPathForViewMode('/settings', 'teacher'), null);

  // Learner redirects / and teacher routes -> /practice, keeps /practice and shared pages
  assert.equal(getRedirectPathForViewMode('/', 'learner'), '/practice');
  assert.equal(getRedirectPathForViewMode('/homepage', 'learner'), '/practice');
  assert.equal(getRedirectPathForViewMode('/create', 'learner'), '/practice');
  assert.equal(getRedirectPathForViewMode('/assessment', 'learner'), '/practice');
  assert.equal(getRedirectPathForViewMode('/learning', 'learner'), '/practice');
  assert.equal(getRedirectPathForViewMode('/materials', 'learner'), '/practice');
  assert.equal(getRedirectPathForViewMode('/ai-coach', 'learner'), '/practice');
  assert.equal(getRedirectPathForViewMode('/plan', 'learner'), '/practice');
  assert.equal(getRedirectPathForViewMode('/practice', 'learner'), null);
  assert.equal(getRedirectPathForViewMode('/blog', 'learner'), null);
  assert.equal(getRedirectPathForViewMode('/blog/post', 'learner'), null);
  assert.equal(getRedirectPathForViewMode('/guide', 'learner'), null);
  assert.equal(getRedirectPathForViewMode('/team', 'learner'), null);
  assert.equal(getRedirectPathForViewMode('/privacy', 'learner'), null);
  assert.equal(getRedirectPathForViewMode('/profile', 'learner'), null);
  assert.equal(getRedirectPathForViewMode('/settings', 'learner'), null);
  assert.equal(getRedirectPathForViewMode('/share/abc', 'learner'), null);
});

test('guards artifact syncs against temporary view mode and cross-role writes', () => {
  const teacherSession = {
    authenticated: true,
    profile: { kind: 'teacher' },
  };
  const learnerSession = {
    authenticated: true,
    profile: { kind: 'learner' },
  };

  assert.equal(canSyncLearnArtifact(null, null, 'practice'), false);
  assert.equal(canSyncLearnArtifact(teacherSession, 'teacher', 'teacher_resource'), true);
  assert.equal(canSyncLearnArtifact(teacherSession, 'teacher', 'practice'), false);
  assert.equal(canSyncLearnArtifact(teacherSession, 'learner', 'practice'), false);
  assert.equal(canSyncLearnArtifact(teacherSession, 'learner', 'teacher_resource'), false);

  assert.equal(canSyncLearnArtifact(learnerSession, 'learner', 'practice'), true);
  assert.equal(canSyncLearnArtifact(learnerSession, 'learner', 'lesson'), true);
  assert.equal(canSyncLearnArtifact(learnerSession, 'learner', 'teacher_resource'), false);
  assert.equal(canSyncLearnArtifact(learnerSession, 'teacher', 'teacher_resource'), false);
  assert.equal(canSyncLearnArtifact(learnerSession, 'teacher', 'lesson'), false);
  assert.equal(canSyncLearnArtifact(learnerSession, 'learner', 'preference'), true);
});

