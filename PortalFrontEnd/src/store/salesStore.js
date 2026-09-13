import { create } from 'zustand';
import {
    getSalesLeads,
    getSalesAnalytics,
    getAssignableUsers,
    createSalesLead,
    updateSalesLead,
    assignLead,
} from '../api/sales';

/**
 * Sales pipeline store.
 *
 * Owns server-synced data (leads, analytics, assignees), the active query
 * (serialized straight to querystring by `api/sales.js`) and UI state
 * (view mode, selection). Mutations update optimistically and re-throw so
 * callers can surface a toast via `usePremiumNotification`.
 */

const DEFAULT_QUERY = {
    search: '',
    status: [],
    priority: [],
    lead_source: [],
    institution_level: [],
    assigned_to: '',
    ordering: '-created_at',
    page: 1,
    page_size: 50,
    needs_follow_up: false,
    // The dashboard's "N overdue follow-up(s)" chip toggles this. It must live
    // in the defaults so `clearFilters()` can switch it back off.
    overdue: false,
};

const useSalesStore = create((set, get) => ({
    // --- data ---
    leads: [],
    analytics: null,
    assignees: [],

    // --- query + pagination ---
    query: { ...DEFAULT_QUERY },
    pagination: { count: 0, page: 1, pageSize: 50, totalPages: 1 },

    // --- ui ---
    viewMode: 'kanban', // 'kanban' | 'table'
    selectedLeadId: null,
    selectedIds: [],
    isLoading: false,
    isMutating: false,
    error: null,
    fieldErrors: null,

    setViewMode: (mode) => set({ viewMode: mode }),
    setSelectedLead: (id) => set({ selectedLeadId: id }),

    toggleSelected: (id) =>
        set((state) => ({
            selectedIds: state.selectedIds.includes(id)
                ? state.selectedIds.filter((existing) => existing !== id)
                : [...state.selectedIds, id],
        })),
    selectAll: (ids) => set({ selectedIds: ids }),
    clearSelection: () => set({ selectedIds: [] }),
    clearError: () => set({ error: null, fieldErrors: null }),

    setQuery: (patch = {}, { resetPage = true, refetch = true } = {}) => {
        set((state) => ({
            query: { ...state.query, ...patch, ...(resetPage ? { page: 1 } : {}) },
        }));
        if (refetch) get().fetchLeads();
    },

    setPage: (page) => {
        set((state) => ({ query: { ...state.query, page } }));
        get().fetchLeads();
    },

    clearFilters: () => {
        set((state) => ({
            query: { ...DEFAULT_QUERY, page_size: state.query.page_size },
        }));
        get().fetchLeads();
    },

    fetchLeads: async () => {
        set({ isLoading: true, error: null });
        try {
            const { query } = get();
            const data = await getSalesLeads(query);
            const results = data?.results ?? (Array.isArray(data) ? data : []);
            const count = data?.count ?? results.length;
            const pageSize = query.page_size || results.length || 50;
            set({
                leads: results,
                pagination: {
                    count,
                    page: query.page,
                    pageSize,
                    totalPages: Math.max(1, Math.ceil(count / pageSize)),
                },
                selectedIds: [],
                isLoading: false,
            });
        } catch (error) {
            console.error('Failed to fetch sales leads:', error);
            set({
                error: error.message || 'Failed to fetch leads',
                isLoading: false,
            });
        }
    },

    fetchAnalytics: async () => {
        try {
            set({ analytics: await getSalesAnalytics() });
        } catch (error) {
            console.error('Failed to fetch sales analytics:', error);
        }
    },

    fetchAssignees: async () => {
        try {
            const data = await getAssignableUsers();
            set({ assignees: Array.isArray(data) ? data : data?.results ?? [] });
        } catch (error) {
            console.error('Failed to fetch assignees:', error);
        }
    },

    createLead: async (payload) => {
        set({ isMutating: true, fieldErrors: null });
        try {
            const created = await createSalesLead(payload);
            await Promise.all([get().fetchLeads(), get().fetchAnalytics()]);
            return created;
        } catch (error) {
            set({ fieldErrors: error?.data ?? null });
            throw error;
        } finally {
            set({ isMutating: false });
        }
    },

    /**
     * Optimistically move one lead to `newStatus`.
     *
     * `skipAnalytics` exists for bulk runs: refreshing the funnel once at the end
     * is far cheaper than one analytics GET per lead.
     */
    updateLeadStatus: async (leadId, newStatus, { skipAnalytics = false } = {}) => {
        const snapshot = get().leads;
        set({
            leads: snapshot.map((lead) =>
                lead.uuid === leadId ? { ...lead, status: newStatus } : lead
            ),
        });
        try {
            const updated = await updateSalesLead(leadId, { status: newStatus });
            set((state) => ({
                leads: state.leads.map((lead) =>
                    lead.uuid === leadId ? { ...lead, ...updated } : lead
                ),
            }));
            if (!skipAnalytics) get().fetchAnalytics();
            return updated;
        } catch (error) {
            // Revert ONLY this lead. Restoring the whole snapshot would also
            // roll back the leads that already succeeded in a bulk run.
            const previous = snapshot.find((lead) => lead.uuid === leadId);
            set((state) => ({
                leads: state.leads.map((lead) => (lead.uuid === leadId && previous ? previous : lead)),
                error: error.message || 'Failed to update lead status',
            }));
            throw error;
        }
    },

    bulkUpdateStatus: async (newStatus) => {
        const ids = get().selectedIds;
        if (!ids.length) return { updated: 0, failed: 0, failures: [] };

        const failures = [];
        for (const id of ids) {
            try {
                await get().updateLeadStatus(id, newStatus, { skipAnalytics: true });
            } catch (error) {
                failures.push({ id, message: error.message });
            }
        }
        get().clearSelection();
        // Re-read both payloads so a partially-failing run never leaves rows
        // frozen on the optimistic value (and so the funnel stays accurate).
        await Promise.all([get().fetchLeads(), get().fetchAnalytics()]);
        return {
            updated: ids.length - failures.length,
            failed: failures.length,
            failures,
        };
    },

    /** Admin-only reassignment (dedicated action endpoint). */
    assignLeadTo: async (leadId, userId) => {
        set({ isMutating: true });
        try {
            const updated = await assignLead(leadId, userId);
            set((state) => ({
                leads: state.leads.map((lead) =>
                    lead.uuid === leadId ? { ...lead, ...updated } : lead
                ),
            }));
            get().fetchAnalytics();
            return updated;
        } finally {
            set({ isMutating: false });
        }
    },

    /** Sales-rep self-claim of an unassigned lead (PATCH assigned_to). */
    claimLead: async (leadId, userId) => {
        const updated = await updateSalesLead(leadId, { assigned_to: userId });
        set((state) => ({
            leads: state.leads.map((lead) =>
                lead.uuid === leadId ? { ...lead, ...updated } : lead
            ),
        }));
        get().fetchAnalytics();
        return updated;
    },

    updateLeadDetails: async (leadId, payload) => {
        set({ fieldErrors: null });
        try {
            const updated = await updateSalesLead(leadId, payload);
            set((state) => ({
                leads: state.leads.map((lead) =>
                    lead.uuid === leadId ? { ...lead, ...updated } : lead
                ),
            }));
            return updated;
        } catch (error) {
            set({ fieldErrors: error?.data ?? null });
            throw error;
        }
    },
}));

export default useSalesStore;
