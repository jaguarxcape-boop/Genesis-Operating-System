import { create } from 'zustand';
import { getSalesLeads, updateSalesLead } from '../api/sales';

const useSalesStore = create((set, get) => ({
    leads: [],
    isLoading: false,
    error: null,
    
    // View State
    viewMode: 'kanban', // kanban or table
    setViewMode: (mode) => set({ viewMode: mode }),

    // Active Selection
    selectedLeadId: null,
    setSelectedLead: (id) => set({ selectedLeadId: id }),

    fetchLeads: async () => {
        set({ isLoading: true, error: null });
        try {
            const data = await getSalesLeads();
            set({ leads: data?.results || data || [], isLoading: false });
        } catch (error) {
            console.error("Failed to fetch sales leads:", error);
            set({ error: error.message || "Failed to fetch leads", isLoading: false });
        }
    },

    updateLeadStatus: async (leadId, newStatus) => {
        // Optimistic update
        const originalLeads = get().leads;
        set({
            leads: originalLeads.map(lead => 
                lead.uuid === leadId ? { ...lead, status: newStatus } : lead
            )
        });

        try {
            await updateSalesLead(leadId, { status: newStatus });
        } catch (error) {
            console.error("Failed to update lead status:", error);
            // Revert optimistic update
            set({ leads: originalLeads, error: "Failed to update lead status" });
        }
    },
    
    updateLeadDetails: async (leadId, payload) => {
        try {
            const updated = await updateSalesLead(leadId, payload);
            set({
                leads: get().leads.map(lead => 
                    lead.uuid === leadId ? { ...lead, ...updated } : lead
                )
            });
            return updated;
        } catch (error) {
            console.error("Failed to update lead details:", error);
            throw error;
        }
    }
}));

export default useSalesStore;
