import { create } from 'zustand';
import { useAuthStore } from './authStore';
import useTenantStore from './tenantStore';
import { API_BASE_URL } from '../api/config';

const useCashierStore = create((set, get) => ({
    activeSession: null,
    sessionSummary: null,
    sessionHistory: [],
    allActiveSessions: [],
    isLoading: false,
    error: null,

    getHeaders: () => {
        const { accessToken } = useAuthStore.getState();
        const { activeTenant } = useTenantStore.getState();
        
        return {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`,
            'X-School-ID': activeTenant?.id || ''
        };
    },

    fetchActiveSession: async () => {
        set({ isLoading: true, error: null });
        try {
            const response = await fetch(`${API_BASE_URL}/finance/cashier-sessions/active/`, {
                headers: get().getHeaders(),
            });
            if (response.ok) {
                const data = await response.json();
                set({ activeSession: data });
                if (data) {
                    await get().fetchSessionSummary(data.id);
                }
            } else if (response.status === 404) {
                set({ activeSession: null, sessionSummary: null });
            } else {
                throw new Error('Failed to fetch active session');
            }
        } catch (error) {
            set({ error: error.message });
        } finally {
            set({ isLoading: false });
        }
    },

    openSession: async (openingFloat) => {
        set({ isLoading: true, error: null });
        try {
            const response = await fetch(`${API_BASE_URL}/finance/cashier-sessions/open/`, {
                method: 'POST',
                headers: get().getHeaders(),
                body: JSON.stringify({ opening_float: openingFloat })
            });
            if (response.ok) {
                const data = await response.json();
                set({ activeSession: data });
                return { success: true };
            } else {
                const errData = await response.json();
                throw new Error(errData.error || 'Failed to open session');
            }
        } catch (error) {
            set({ error: error.message });
            return { success: false, error: error.message };
        } finally {
            set({ isLoading: false });
        }
    },

    closeSession: async (sessionId, actualCash, actualMomo, actualBank, notes) => {
        set({ isLoading: true, error: null });
        try {
            const response = await fetch(`${API_BASE_URL}/finance/cashier-sessions/${sessionId}/close/`, {
                method: 'POST',
                headers: get().getHeaders(),
                body: JSON.stringify({ actual_cash: actualCash, actual_momo: actualMomo, actual_bank: actualBank, notes })
            });
            if (response.ok) {
                const data = await response.json();
                set({ activeSession: null, sessionSummary: null });
                return { success: true, session: data };
            } else {
                const errData = await response.json();
                throw new Error(errData.error || 'Failed to close session');
            }
        } catch (error) {
            set({ error: error.message });
            return { success: false, error: error.message };
        } finally {
            set({ isLoading: false });
        }
    },

    fetchSessionSummary: async (sessionId) => {
        set({ isLoading: true, error: null });
        try {
            const response = await fetch(`${API_BASE_URL}/finance/cashier-sessions/${sessionId}/summary/`, {
                headers: get().getHeaders(),
            });
            if (response.ok) {
                const data = await response.json();
                set({ sessionSummary: data });
            } else {
                throw new Error('Failed to fetch session summary');
            }
        } catch (error) {
            set({ error: error.message });
        } finally {
            set({ isLoading: false });
        }
    },

    fetchSessionHistory: async (params = {}) => {
        set({ isLoading: true, error: null });
        try {
            const queryParams = new URLSearchParams(params).toString();
            const response = await fetch(`${API_BASE_URL}/finance/cashier-sessions/?${queryParams}`, {
                headers: get().getHeaders(),
            });
            if (response.ok) {
                const data = await response.json();
                set({ sessionHistory: data.results || data });
            } else {
                throw new Error('Failed to fetch session history');
            }
        } catch (error) {
            set({ error: error.message });
        } finally {
            set({ isLoading: false });
        }
    },

    fetchAllActiveSessions: async () => {
        set({ isLoading: true, error: null });
        try {
            const response = await fetch(`${API_BASE_URL}/finance/cashier-sessions/?status=OPEN`, {
                headers: get().getHeaders(),
            });
            if (response.ok) {
                const data = await response.json();
                set({ allActiveSessions: data.results || data });
            } else {
                throw new Error('Failed to fetch active sessions');
            }
        } catch (error) {
            set({ error: error.message });
        } finally {
            set({ isLoading: false });
        }
    },

    reviewSession: async (sessionId, resolutionNotes) => {
        set({ isLoading: true, error: null });
        try {
            const response = await fetch(`${API_BASE_URL}/finance/cashier-sessions/${sessionId}/review_session/`, {
                method: 'POST',
                headers: get().getHeaders(),
                body: JSON.stringify({ resolution_notes: resolutionNotes })
            });
            if (response.ok) {
                const data = await response.json();
                // Optionally refresh history or specific session summary
                return { success: true, data };
            } else {
                const errData = await response.json();
                throw new Error(errData.error || 'Failed to review session');
            }
        } catch (error) {
            set({ error: error.message });
            return { success: false, error: error.message };
        } finally {
            set({ isLoading: false });
        }
    },
}));

export default useCashierStore;
