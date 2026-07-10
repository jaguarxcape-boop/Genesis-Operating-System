import { create } from 'zustand';
import { archiveApi } from '../api/admin/archives';
import { getTerms, getForms } from '../api/admin/academics';

export const useArchiveStore = create((set, get) => ({
  archivedYears: [],
  selectedYearId: null,
  selectedTermId: '',
  summaryMetrics: null,
  studentHistory: null,
  comparisonData: null,
  terms: [],
  forms: [],
  isLoading: false,
  error: null,

  // ── Phase 1: Search ───────────────────────────────────────────────────────
  searchQuery: '',
  searchResults: [],
  searchLoading: false,

  // ── Phase 1: Saved Filters ────────────────────────────────────────────────
  // shape: { academic: null, enrollment: null, attendance: null, finance: null }
  savedFilters: { academic: null, enrollment: null, attendance: null, finance: null },

  fetchArchivedYears: async () => {
    set({ isLoading: true, error: null });
    try {
      const data = await archiveApi.getYears();
      const years = Array.isArray(data) ? data : (data.results || []);
      set({ archivedYears: years, isLoading: false });
      if (years.length > 0 && !get().selectedYearId) {
        get().setSelectedYear(years[0].id);
      }
    } catch (error) {
      set({ error: error.message, isLoading: false });
    }
  },

  setSelectedYear: (yearId) => {
    set({ selectedYearId: yearId, selectedTermId: '' });
    if (yearId) {
      get().fetchSummaryMetrics(yearId, '');
    }
  },

  setSelectedTerm: (termId) => {
    set({ selectedTermId: termId });
    const yearId = get().selectedYearId;
    if (yearId) {
      get().fetchSummaryMetrics(yearId, termId);
    }
  },

  fetchSummaryMetrics: async (yearId, termId = null) => {
    set({ isLoading: true, error: null });
    try {
      const data = await archiveApi.getSummaryMetrics(yearId, termId !== null ? termId : get().selectedTermId);
      set({ summaryMetrics: data, isLoading: false });
    } catch (error) {
      set({ error: error.message, isLoading: false });
    }
  },

  fetchTerms: async () => {
    try {
      const data = await getTerms({ include_all: 'true' });
      const termsList = Array.isArray(data) ? data : (data.results || []);
      set({ terms: termsList });
    } catch (e) {
      console.error("Failed to fetch terms for archives:", e);
    }
  },

  fetchForms: async () => {
    try {
      const data = await getForms();
      const formsList = Array.isArray(data) ? data : (data.results || []);
      set({ forms: formsList });
    } catch (e) {
      console.error("Failed to fetch forms for archives:", e);
    }
  },

  fetchStudentHistory: async (studentId) => {
    set({ isLoading: true, error: null });
    try {
      const data = await archiveApi.getStudentHistory(studentId);
      set({ studentHistory: data, isLoading: false });
    } catch (error) {
      set({ error: error.message, isLoading: false });
    }
  },

  clearStudentHistory: () => set({ studentHistory: null }),

  // ── Phase 1: Search actions ───────────────────────────────────────────────
  searchArchives: async (q) => {
    set({ searchQuery: q, searchLoading: true });
    if (!q.trim()) {
      set({ searchResults: [], searchLoading: false });
      return;
    }
    try {
      const data = await archiveApi.searchArchives(q);
      set({ searchResults: data.results || [], searchLoading: false });
    } catch (e) {
      set({ searchResults: [], searchLoading: false });
    }
  },

  clearSearch: () => set({ searchQuery: '', searchResults: [] }),

  // ── Phase 1: Saved filter actions ─────────────────────────────────────────
  loadSavedFilter: async (tab) => {
    try {
      const filters = await archiveApi.getSavedFilters(tab);
      const defaultFilter = (filters || []).find(f => f.is_default) || null;
      set(state => ({
        savedFilters: { ...state.savedFilters, [tab]: defaultFilter }
      }));
      return defaultFilter?.filters || null;
    } catch (e) {
      return null;
    }
  },

  saveFilter: async (tab, name, filters, isDefault = false) => {
    try {
      await archiveApi.saveFilter({ tab, name, filters, is_default: isDefault });
      // Refresh the saved filters for this tab
      get().loadSavedFilter(tab);
    } catch (e) {
      console.error('Failed to save filter:', e);
    }
  },

  deleteSavedFilter: async (id, tab) => {
    try {
      await archiveApi.deleteSavedFilter(id);
      get().loadSavedFilter(tab);
    } catch (e) {
      console.error('Failed to delete filter:', e);
    }
  },
}));

