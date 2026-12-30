import { create } from 'zustand';
import {
  getLearnSession,
  listLearnArtifacts,
  registerSessionExpiredHandler,
  updateLearnPreferences,
  updateLearnProfile,
} from './learnAuthApi';
import {
  clearStoredViewMode,
  normalizeViewMode,
  readStoredViewMode,
  resolveActiveViewMode,
  writeStoredViewMode,
} from './learnProfileMode';
import {
  cancelPendingPreferenceSync,
  clearUserLocalCachesOnLogout,
  hydrateLocalPreferencesFromProfile,
  registerPreferenceSyncAdapters,
} from './learnPreferencesSync';
import { useThemeStore } from '../../store/themeStore';
import {
  setSoundCategoryEnabled,
  setSoundMuted,
  setSoundVolume,
} from '../../utils/soundEngine';

const MAX_TIMER_DELAY_MS = 2147483647; // Max 32-bit signed int for setTimeout
const EXPIRY_BUFFER_MS = 1500;
const CLOCK_SKEW_RETRY_MS = 30000;
const DEFAULT_EXPIRED_MESSAGE = 'Your 7-day session has expired. Please sign in again.';

let expiryTimerId = null;
let expiryDeadlineMs = null;
let visibilityListenerAttached = false;
let expiryRecheckInFlight = false;

function getSafeLocalStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function clearSessionExpiryWatcher() {
  if (expiryTimerId !== null) {
    clearTimeout(expiryTimerId);
    expiryTimerId = null;
  }
  expiryDeadlineMs = null;
}

function getSessionDeadlineMs(session) {
  const candidates = [
    session?.session?.expires_at,
    session?.session?.absolute_expires_at,
  ]
    .map((value) => (value ? Date.parse(value) : NaN))
    .filter((value) => Number.isFinite(value));
  if (!candidates.length) return null;
  return Math.min(...candidates);
}

function resolveViewModeFromSession(session, storage, resetLocalOverride = false) {
  if (!session?.authenticated || !session?.profile || session?.onboarding_required) {
    clearStoredViewMode(storage);
    return { viewModeOverride: null, activeViewMode: null };
  }

  const savedPrefMode = normalizeViewMode(session.profile.preferences?.workspace_mode);
  let storedOverride = null;
  if (resetLocalOverride) {
    clearStoredViewMode(storage);
  } else {
    storedOverride = readStoredViewMode(storage, session.account?.id);
  }

  const preferredOverride = storedOverride
    || (savedPrefMode && savedPrefMode !== session.profile.kind ? savedPrefMode : null);

  if (preferredOverride && preferredOverride !== session.profile.kind) {
    writeStoredViewMode(storage, session.account?.id, preferredOverride);
  } else if (preferredOverride === session.profile.kind) {
    clearStoredViewMode(storage);
  }

  const viewModeOverride = preferredOverride && preferredOverride !== session.profile.kind
    ? preferredOverride
    : null;
  const activeViewMode = resolveActiveViewMode(session, viewModeOverride);
  return { viewModeOverride, activeViewMode };
}

async function recheckSessionExpiry() {
  if (expiryRecheckInFlight) return;
  const state = useLearnAuthStore.getState();
  if (!state.session?.authenticated) {
    clearSessionExpiryWatcher();
    return;
  }

  expiryRecheckInFlight = true;
  try {
    const result = await getLearnSession();
    if (!useLearnAuthStore.getState().session?.authenticated) {
      clearSessionExpiryWatcher();
      return;
    }
    if (result?.expired) {
      useLearnAuthStore.getState().triggerSessionExpired(result.detail || DEFAULT_EXPIRED_MESSAGE);
      return;
    }
    if (!result || !result.authenticated) {
      useLearnAuthStore.getState().triggerSessionExpired(DEFAULT_EXPIRED_MESSAGE);
      return;
    }
    useLearnAuthStore.setState({ session: result });
    const nextDeadline = getSessionDeadlineMs(result);
    if (nextDeadline !== null) {
      const remaining = nextDeadline - Date.now();
      scheduleSessionExpiryCheck(result, remaining <= 0 ? CLOCK_SKEW_RETRY_MS : undefined);
    }
  } catch {
    // Transient offline/network error — retry later without forcing logout.
    if (useLearnAuthStore.getState().session?.authenticated) {
      expiryTimerId = setTimeout(() => {
        expiryTimerId = null;
        recheckSessionExpiry();
      }, 60000);
    }
  } finally {
    expiryRecheckInFlight = false;
  }
}

function attachVisibilityListener() {
  if (visibilityListenerAttached || typeof document === 'undefined') return;
  visibilityListenerAttached = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (expiryDeadlineMs !== null && Date.now() >= expiryDeadlineMs) {
      recheckSessionExpiry();
    }
  });
}

function scheduleSessionExpiryCheck(session, overrideDelayMs) {
  clearSessionExpiryWatcher();
  if (!session?.authenticated) return;
  const deadlineMs = getSessionDeadlineMs(session);
  if (deadlineMs === null) return;

  expiryDeadlineMs = deadlineMs;
  attachVisibilityListener();

  const remainingMs = deadlineMs - Date.now();
  if (overrideDelayMs === undefined && remainingMs <= 0) {
    recheckSessionExpiry();
    return;
  }

  const rawDelay = overrideDelayMs !== undefined ? overrideDelayMs : remainingMs + EXPIRY_BUFFER_MS;
  const clampedDelay = Math.min(Math.max(rawDelay, 1000), MAX_TIMER_DELAY_MS);
  expiryTimerId = setTimeout(() => {
    expiryTimerId = null;
    if (expiryDeadlineMs !== null && Date.now() + 2000 < expiryDeadlineMs) {
      scheduleSessionExpiryCheck(useLearnAuthStore.getState().session);
      return;
    }
    recheckSessionExpiry();
  }, clampedDelay);
}

export const useLearnAuthStore = create((set, get) => ({
  session: null,
  isLoading: true,
  artifacts: [],
  viewModeOverride: null,
  activeViewMode: null,
  sessionExpiredNotice: '',
  openAuthModalRequested: 0,

  dismissSessionExpiredNotice() {
    set({ sessionExpiredNotice: '' });
  },

  requestOpenAuthModal() {
    set((state) => ({ openAuthModalRequested: state.openAuthModalRequested + 1 }));
  },

  triggerSessionExpired(detail) {
    clearSessionExpiryWatcher();
    cancelPendingPreferenceSync();
    const message = typeof detail === 'string' && detail.trim() ? detail.trim() : DEFAULT_EXPIRED_MESSAGE;
    set((state) => ({
      session: null,
      isLoading: false,
      artifacts: [],
      viewModeOverride: null,
      activeViewMode: null,
      sessionExpiredNotice: message,
      openAuthModalRequested: state.openAuthModalRequested + 1,
    }));
  },

  async bootstrap() {
    const storage = getSafeLocalStorage();
    try {
      const session = await getLearnSession();
      if (session?.expired) {
        get().triggerSessionExpired(session.detail || DEFAULT_EXPIRED_MESSAGE);
        return;
      }
      if (session?.authenticated && session.profile && !session.onboarding_required) {
        hydrateLocalPreferencesFromProfile(session.profile);
        const { viewModeOverride, activeViewMode } = resolveViewModeFromSession(session, storage, false);
        scheduleSessionExpiryCheck(session);
        let artifacts = [];
        try {
          const data = await listLearnArtifacts();
          artifacts = data.artifacts || [];
        } catch {
          artifacts = [];
        }
        set({
          session,
          isLoading: false,
          artifacts,
          viewModeOverride,
          activeViewMode,
          sessionExpiredNotice: '',
        });
      } else if (session?.authenticated && (session.onboarding_required || !session.profile)) {
        clearStoredViewMode(storage);
        scheduleSessionExpiryCheck(session);
        set({
          session,
          isLoading: false,
          artifacts: [],
          viewModeOverride: null,
          activeViewMode: null,
          sessionExpiredNotice: '',
        });
      } else {
        clearSessionExpiryWatcher();
        clearStoredViewMode(storage);
        set({
          session: null,
          isLoading: false,
          artifacts: [],
          viewModeOverride: null,
          activeViewMode: null,
        });
      }
    } catch {
      clearSessionExpiryWatcher();
      clearStoredViewMode(storage);
      set({
        session: null,
        isLoading: false,
        artifacts: [],
        viewModeOverride: null,
        activeViewMode: null,
      });
    }
  },

  async refreshArtifacts() {
    try {
      const data = await listLearnArtifacts();
      set({ artifacts: data.artifacts || [] });
    } catch {
      /* keep existing artifacts on transient refresh failure */
    }
  },

  setAuthenticated(session, options = {}) {
    const storage = getSafeLocalStorage();
    const isFullProfileSession = Boolean(
      session?.authenticated && session?.profile && !session?.onboarding_required,
    );

    if (isFullProfileSession) {
      hydrateLocalPreferencesFromProfile(session.profile);
    }

    const { viewModeOverride, activeViewMode } = resolveViewModeFromSession(
      session,
      storage,
      Boolean(options.resetViewMode),
    );

    if (session?.authenticated) {
      scheduleSessionExpiryCheck(session);
    } else {
      clearSessionExpiryWatcher();
    }

    set({
      session,
      isLoading: false,
      viewModeOverride,
      activeViewMode,
      sessionExpiredNotice: '',
      ...(isFullProfileSession ? {} : { artifacts: [] }),
    });

    if (isFullProfileSession) {
      listLearnArtifacts()
        .then((data) => set({ artifacts: data.artifacts || [] }))
        .catch(() => set({ artifacts: [] }));
    }
  },

  async updateProfile(payload) {
    const data = await updateLearnProfile(payload);
    const storage = getSafeLocalStorage();
    const nextSession = {
      authenticated: true,
      onboarding_required: false,
      account: data.account,
      profile: data.profile,
      session: data.session,
    };
    if (nextSession.profile) {
      hydrateLocalPreferencesFromProfile(nextSession.profile);
    }
    const { viewModeOverride, activeViewMode } = resolveViewModeFromSession(
      nextSession,
      storage,
      Boolean(payload && 'kind' in payload),
    );
    scheduleSessionExpiryCheck(nextSession);
    set({
      session: nextSession,
      viewModeOverride,
      activeViewMode,
    });
    return data;
  },

  async patchPreferences(patch) {
    const data = await updateLearnPreferences(patch);
    const storage = getSafeLocalStorage();
    const nextSession = {
      authenticated: true,
      onboarding_required: false,
      account: data.account,
      profile: data.profile,
      session: data.session,
    };
    if (nextSession.profile) {
      hydrateLocalPreferencesFromProfile(nextSession.profile);
    }
    const updates = { session: nextSession };
    if (patch && ('workspace_mode' in patch || (patch.preferences && 'workspace_mode' in patch.preferences))) {
      const { viewModeOverride, activeViewMode } = resolveViewModeFromSession(nextSession, storage, true);
      updates.viewModeOverride = viewModeOverride;
      updates.activeViewMode = activeViewMode;
    }
    scheduleSessionExpiryCheck(nextSession);
    set(updates);
    return data;
  },

  updateAccountMeta(accountPatch) {
    set((state) => {
      if (!state.session?.account) return state;
      return {
        session: {
          ...state.session,
          account: {
            ...state.session.account,
            ...accountPatch,
          },
        },
      };
    });
  },

  setViewMode(mode) {
    const nextMode = normalizeViewMode(mode);
    const session = get().session;
    if (!session?.authenticated || !session?.profile || !nextMode) return;
    const storage = getSafeLocalStorage();
    if (nextMode === session.profile.kind) {
      clearStoredViewMode(storage);
      set({ viewModeOverride: null, activeViewMode: nextMode });
    } else {
      writeStoredViewMode(storage, session.account?.id, nextMode);
      set({ viewModeOverride: nextMode, activeViewMode: nextMode });
    }
    updateLearnPreferences({ workspace_mode: nextMode })
      .then((data) => {
        const current = get().session;
        if (!current?.authenticated || current.account?.id !== data?.account?.id) return;
        set({
          session: {
            ...current,
            account: data.account,
            profile: data.profile,
            session: data.session,
          },
        });
      })
      .catch(() => {
        /* local view mode remains active even if offline */
      });
  },

  logout() {
    clearSessionExpiryWatcher();
    clearUserLocalCachesOnLogout();
    set({
      session: null,
      isLoading: false,
      artifacts: [],
      viewModeOverride: null,
      activeViewMode: null,
      sessionExpiredNotice: '',
    });
  },

  logoutAll() {
    clearSessionExpiryWatcher();
    clearUserLocalCachesOnLogout();
    set({
      session: null,
      isLoading: false,
      artifacts: [],
      viewModeOverride: null,
      activeViewMode: null,
      sessionExpiredNotice: '',
    });
  },
}));

registerSessionExpiredHandler((detail) => {
  useLearnAuthStore.getState().triggerSessionExpired(detail);
});

registerPreferenceSyncAdapters({
  isAuthenticated: () => {
    const current = useLearnAuthStore.getState().session;
    return Boolean(current?.authenticated && current?.profile && !current?.onboarding_required);
  },
  updatePreferences: (patch) => useLearnAuthStore.getState().patchPreferences(patch),
  setTheme: (resolvedTheme) => useThemeStore.getState().setTheme(resolvedTheme),
  setSoundMuted,
  setSoundVolume,
  setSoundCategoryEnabled,
});
