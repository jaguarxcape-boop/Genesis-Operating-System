import { create } from 'zustand';
import { getLearnSession, listLearnArtifacts } from './learnAuthApi';
import {
  clearStoredViewMode,
  normalizeViewMode,
  readStoredViewMode,
  resolveActiveViewMode,
  writeStoredViewMode,
} from './learnProfileMode';

function getSafeLocalStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export const useLearnAuthStore = create((set, get) => ({
  session: null,
  isLoading: true,
  artifacts: [],
  viewModeOverride: null,
  activeViewMode: null,
  async bootstrap() {
    const storage = getSafeLocalStorage();
    try {
      const session = await getLearnSession();
      if (session?.authenticated && session.profile && !session.onboarding_required) {
        const storedOverride = readStoredViewMode(storage, session.account?.id);
        const activeViewMode = resolveActiveViewMode(session, storedOverride);
        const data = await listLearnArtifacts();
        set({
          session,
          isLoading: false,
          artifacts: data.artifacts || [],
          viewModeOverride: storedOverride,
          activeViewMode,
        });
      } else if (session?.authenticated && (session.onboarding_required || !session.profile)) {
        clearStoredViewMode(storage);
        set({
          session,
          isLoading: false,
          artifacts: [],
          viewModeOverride: null,
          activeViewMode: null,
        });
      } else {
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
    const shouldReset = Boolean(options.resetViewMode) || !session?.authenticated || !session?.profile || Boolean(session?.onboarding_required);
    let nextOverride = null;
    if (shouldReset) {
      clearStoredViewMode(storage);
    } else {
      nextOverride = readStoredViewMode(storage, session.account?.id);
    }
    const activeViewMode = resolveActiveViewMode(session, nextOverride);
    set({
      session,
      isLoading: false,
      viewModeOverride: nextOverride,
      activeViewMode,
      ...(session?.authenticated && session.profile ? {} : { artifacts: [] }),
    });
    if (session?.authenticated && session.profile) {
      listLearnArtifacts()
        .then((data) => set({ artifacts: data.artifacts || [] }))
        .catch(() => set({ artifacts: [] }));
    }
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
  },
  logout() {
    clearStoredViewMode(getSafeLocalStorage());
    set({
      session: null,
      isLoading: false,
      artifacts: [],
      viewModeOverride: null,
      activeViewMode: null,
    });
  },
}));
