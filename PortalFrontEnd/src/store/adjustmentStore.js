import { create } from 'zustand';
import { useAuthStore } from './authStore';
import useTenantStore from './tenantStore';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export const useAdjustmentStore = create((set, get) => ({
    adjustments: [],
    loading: false,
    error: null,

    fetchAdjustments: async (status = null) => {
        set({ loading: true, error: null });
        try {
            const token = useAuthStore.getState().accessToken;
            const schoolId = useTenantStore.getState().schoolId || '';
            let url = `${BASE_URL}/api/finance/adjustments/`;
            if (status) {
                url += `?status=${status}`;
            }
            const response = await fetch(url, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'X-School-ID': schoolId
                }
            });
            if (!response.ok) throw new Error('Failed to fetch adjustments');
            const data = await response.json();
            // Normalize response into a clean array of adjustment objects
            const rawItems = Array.isArray(data) ? data : (data.results || []);
            const cleanItems = Array.isArray(rawItems) ? rawItems.filter(item => item && typeof item === 'object') : [];
            set({ adjustments: cleanItems, loading: false });
        } catch (err) {
            set({ error: err.message, loading: false });
        }
    },

    requestAdjustment: async (payload) => {
        set({ loading: true, error: null });
        try {
            const token = useAuthStore.getState().accessToken;
            const schoolId = useTenantStore.getState().schoolId || '';
            const response = await fetch(`${BASE_URL}/api/finance/adjustments/`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'X-School-ID': schoolId,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                let errorMsg = 'Failed to request adjustment';
                try {
                    const errData = await response.json();
                    if (errData.error) {
                        errorMsg = errData.error;
                    } else if (errData.detail) {
                        errorMsg = errData.detail;
                    } else if (typeof errData === 'object') {
                        const messages = Object.entries(errData).map(([k, v]) => {
                            const val = Array.isArray(v) ? v.join(' ') : v;
                            return `${k}: ${val}`;
                        });
                        if (messages.length > 0) errorMsg = messages.join(' | ');
                    }
                } catch (_) {}
                throw new Error(errorMsg);
            }
            const newAdjustment = await response.json();

            set(state => ({
                adjustments: [newAdjustment, ...state.adjustments],
                loading: false
            }));

            return { success: true, data: newAdjustment };
        } catch (err) {
            set({ error: err.message, loading: false });
            return { success: false, error: err.message };
        }
    },

    approveAdjustment: async (id) => {
        set({ loading: true, error: null });
        try {
            const token = useAuthStore.getState().accessToken;
            const schoolId = useTenantStore.getState().schoolId || '';
            const response = await fetch(`${BASE_URL}/api/finance/adjustments/${id}/approve/`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'X-School-ID': schoolId
                }
            });
            if (!response.ok) throw new Error('Failed to approve adjustment');
            const data = await response.json();

            set(state => ({
                adjustments: state.adjustments.map(a => a.id === id ? data.adjustment : a),
                loading: false
            }));

            return { success: true, data: data.adjustment };
        } catch (err) {
            set({ error: err.message, loading: false });
            return { success: false, error: err.message };
        }
    },

    rejectAdjustment: async (id, notes) => {
        set({ loading: true, error: null });
        try {
            const token = useAuthStore.getState().accessToken;
            const schoolId = useTenantStore.getState().schoolId || '';
            const response = await fetch(`${BASE_URL}/api/finance/adjustments/${id}/reject/`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'X-School-ID': schoolId,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ notes })
            });
            if (!response.ok) throw new Error('Failed to reject adjustment');
            const data = await response.json();

            set(state => ({
                adjustments: state.adjustments.map(a => a.id === id ? data.adjustment : a),
                loading: false
            }));

            return { success: true, data: data.adjustment };
        } catch (err) {
            set({ error: err.message, loading: false });
            return { success: false, error: err.message };
        }
    }
}));
