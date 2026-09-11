import { create } from 'zustand';
import { getYears, getTerms } from '../api/admin/academics';

const useAcademicStore = create((set, get) => ({
    // Persistent Focus State
    focusYearId: null,
    focusYearLabel: '...',
    focusTermId: null,
    focusTermLabel: '...',
    
    // School's Source of Truth (Active)
    activeYearId: null,
    activeTermId: null,
    
    // Collections
    availableYears: [],
    availableTerms: [],
    
    isLoading: false,
    isHydrated: false,

    /**
     * Initializes the academic context by fetching all years/terms
     * and setting the initial focus to the "Active" periods.
     */
    hydrateFocus: async () => {
        if (get().isHydrated && !get().error) return;
        
        set({ isLoading: true });
        try {
            const [yData, tData] = await Promise.all([getYears(), getTerms()]);
            const years = yData?.results || yData || [];
            const terms = tData?.results || tData || [];
            
            const activeYear = years.find(y => y.is_active);
            const activeTerm = terms.find(t => t.is_active);
            
            set({
                availableYears: years,
                availableTerms: terms,
                activeYearId: activeYear?.id,
                activeTermId: activeTerm?.id,
                
                // Default focus to active periods
                focusYearId: activeYear?.id,
                focusYearLabel: activeYear?.year || 'N/A',
                focusTermId: activeTerm?.id,
                focusTermLabel: activeTerm?.term_display || activeTerm?.term || 'N/A',
                
                isHydrated: true,
                isLoading: false
            });
        } catch (error) {
            console.error("Academic Context Hydration Failed:", error);
            set({ isLoading: false, isHydrated: false });
        }
    },

    setFocusYear: (yearId) => {
        const { availableYears, availableTerms } = get();
        const year = availableYears.find(y => y.id === yearId);
        if (year) {
            const yearTerms = availableTerms.filter(t => t.year === yearId || t.year_id === yearId || (typeof t.year === 'object' && t.year?.id === yearId));
            const activeOrFirstTerm = yearTerms.find(t => t.is_active) || yearTerms[0];
            set({ 
                focusYearId: yearId, 
                focusYearLabel: year.year,
                focusTermId: activeOrFirstTerm ? activeOrFirstTerm.id : null,
                focusTermLabel: activeOrFirstTerm ? (activeOrFirstTerm.term_display || activeOrFirstTerm.term) : 'N/A'
            });
        }
    },

    setFocusTerm: (termId) => {
        const term = get().availableTerms.find(t => t.id === termId);
        if (term) {
            set({ 
                focusTermId: termId, 
                focusTermLabel: term.term_display || term.term 
            });
        }
    },

    resetToActive: () => {
        const { activeYearId, activeTermId, availableYears, availableTerms } = get();
        const year = availableYears.find(y => y.id === activeYearId);
        const term = availableTerms.find(t => t.id === activeTermId);
        
        set({
            focusYearId: activeYearId,
            focusYearLabel: year?.year || 'N/A',
            focusTermId: activeTermId,
            focusTermLabel: term?.term_display || term?.term || 'N/A'
        });
    }
}));

export default useAcademicStore;
