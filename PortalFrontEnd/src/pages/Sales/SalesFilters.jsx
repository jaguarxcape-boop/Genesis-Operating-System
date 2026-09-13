import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import PremiumModal from '../../components/Common/PremiumModal';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import useSalesStore from '../../store/salesStore';
import SalesFilterPanel, {
    ALL_FILTER_SECTION_IDS,
    FILTER_SECTIONS,
} from './SalesFilterPanel';
import {
    FOCUS_FACETS,
    buildFacetCounts,
    buildFilterTokens,
    clearFacet,
    countActiveFacets,
} from './salesConstants';

const ORDERING_OPTIONS = [
    { value: '-created_at', label: 'Newest first' },
    { value: 'created_at', label: 'Oldest first' },
    { value: 'next_follow_up_date', label: 'Follow-up date' },
    { value: '-priority', label: 'Priority' },
    { value: 'school_name', label: 'School name (A-Z)' },
];

/** How many values are selected inside each facet group (drives the rail). */
const SECTION_ACTIVE_COUNT = {
    focus: (query) => FOCUS_FACETS.filter((facet) => facet.isActive(query)).length,
    stage: (query) => (query.status || []).length,
    qualify: (query) =>
        (query.priority || []).length +
        (query.lead_source || []).length +
        (query.institution_level || []).length,
};

/**
 * Pipeline filter bar.
 *
 * Layout follows Pinterest's model: one command row, one scrolling facet rail,
 * an applied-filter rail that only appears when something is filtered, and the
 * facet options behind a disclosure (desktop) or bottom sheet (mobile).
 *
 * The `salesStore` query shape is unchanged — every interaction still writes
 * through the existing `setQuery`, so the querystring contract and the backend
 * filter are untouched.
 */
const SalesFilters = () => {
    const query = useSalesStore((state) => state.query);
    const analytics = useSalesStore((state) => state.analytics);
    const assignees = useSalesStore((state) => state.assignees);
    const setQuery = useSalesStore((state) => state.setQuery);
    const clearFilters = useSalesStore((state) => state.clearFilters);

    const isCompact = useMediaQuery('(max-width: 768px)');

    const [searchDraft, setSearchDraft] = useState(query.search);
    const [panelOpen, setPanelOpen] = useState(false);
    const [activeSection, setActiveSection] = useState('stage');

    const debounceRef = useRef(null);
    const searchRef = useRef(null);

    const counts = useMemo(() => buildFacetCounts(analytics), [analytics]);
    const tokens = useMemo(
        () => buildFilterTokens(query, { assignees }),
        [query, assignees]
    );
    // Facets (controls touched), not values — see the note in salesConstants.
    const facetCount = countActiveFacets(query);

    // Keep the input in sync when the query is reset elsewhere (Clear all, or
    // removing the search token). A no-op while the user is mid-debounce.
    useEffect(() => {
        setSearchDraft(query.search);
    }, [query.search]);

    useEffect(
        () => () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        },
        []
    );

    // "/" focuses search, unless the user is already typing somewhere.
    useEffect(() => {
        const onKeyDown = (event) => {
            if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
            const active = document.activeElement;
            const tag = active?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || active?.isContentEditable) return;
            event.preventDefault();
            searchRef.current?.focus();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    // Escape dismisses the panel / sheet (PremiumModal has no Esc handling).
    useEffect(() => {
        if (!panelOpen) return undefined;
        const onKeyDown = (event) => {
            if (event.key === 'Escape') setPanelOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [panelOpen]);

    // Switching between disclosure and sheet must not leave a stale panel open.
    useEffect(() => {
        setPanelOpen(false);
    }, [isCompact]);

    const onSearchChange = (event) => {
        const value = event.target.value;
        setSearchDraft(value);
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => setQuery({ search: value }), 350);
    };

    const clearSearch = () => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        setSearchDraft('');
        setQuery({ search: '' });
    };

    const handleClearAll = () => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        setSearchDraft('');
        clearFilters();
    };

    /** Remove exactly one applied value, keeping its facet siblings. */
    const removeToken = (token) => {
        if (token.facet === 'search') {
            if (debounceRef.current) clearTimeout(debounceRef.current);
            setSearchDraft('');
        }
        setQuery(clearFacet(query, token.facet, token.value));
    };

    const openSection = (sectionId) => {
        setActiveSection(sectionId);
        if (isCompact) {
            setPanelOpen(true);
            return;
        }
        setPanelOpen((open) => (open && activeSection === sectionId ? false : true));
    };

    const rail = FILTER_SECTIONS.map((section) => ({
        ...section,
        activeCount: SECTION_ACTIVE_COUNT[section.id]?.(query) || 0,
    }));

    const panel = (
        <SalesFilterPanel
            query={query}
            counts={counts}
            onChange={setQuery}
            sections={isCompact ? ALL_FILTER_SECTION_IDS : [activeSection]}
        />
    );

    return (
        <>
            <section
                className={`sales-filters ${panelOpen && !isCompact ? 'is-expanded' : ''}`}
                aria-label="Lead filters"
            >
                {/* Command bar — the only always-on row */}
                <div className="sales-command-bar">
                    <div className="sales-search">
                        <Search size={15} aria-hidden="true" className="sales-search-icon" />
                        <input
                            ref={searchRef}
                            type="search"
                            className="sales-input sales-search-input"
                            placeholder={isCompact ? 'Search leads' : 'Search school, email, phone or location'}
                            value={searchDraft}
                            onChange={onSearchChange}
                            aria-label="Search leads"
                        />
                        {searchDraft ? (
                            <button
                                type="button"
                                className="sales-search-clear"
                                onClick={clearSearch}
                                aria-label="Clear search"
                            >
                                <X size={14} aria-hidden="true" />
                            </button>
                        ) : (
                            <span className="sales-search-hint" aria-hidden="true">/</span>
                        )}
                    </div>

                    <select
                        className="sales-input sales-sort"
                        value={query.ordering}
                        onChange={(event) => setQuery({ ordering: event.target.value })}
                        aria-label="Sort leads"
                    >
                        {ORDERING_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </select>

                    <select
                        className="sales-input sales-assignee"
                        value={query.assigned_to}
                        onChange={(event) => setQuery({ assigned_to: event.target.value })}
                        aria-label="Filter by assignee"
                    >
                        <option value="">All assignees</option>
                        <option value="unassigned">Unassigned</option>
                        <option value="me">Assigned to me</option>
                        {assignees.map((user) => (
                            <option key={user.id} value={user.id}>
                                {user.full_name}
                            </option>
                        ))}
                    </select>

                    <button
                        type="button"
                        className="sales-btn-secondary sales-filters-toggle-btn"
                        onClick={() =>
                            isCompact ? setPanelOpen(true) : setPanelOpen((open) => !open)
                        }
                        aria-expanded={panelOpen}
                        aria-controls={isCompact ? undefined : 'sales-filter-disclosure'}
                    >
                        <SlidersHorizontal size={15} aria-hidden="true" />
                        <span>Filters</span>
                        {facetCount > 0 && (
                            <span className="sales-filters-badge">{facetCount}</span>
                        )}
                    </button>
                </div>

                {/* Facet rail — one scrolling row of facet groups */}
                <div className="sales-facet-rail" role="group" aria-label="Filter groups">
                    {rail.map((section) => (
                        <button
                            key={section.id}
                            type="button"
                            className={`sales-chip sales-facet-rail-chip ${
                                section.activeCount > 0 ? 'active' : ''
                            } ${panelOpen && activeSection === section.id ? 'open' : ''}`}
                            onClick={() => openSection(section.id)}
                            aria-label={`${section.label} filters${
                                section.activeCount > 0
                                    ? `, ${section.activeCount} active`
                                    : ''
                            }`}
                        >
                            <span>{section.label}</span>
                            {section.activeCount > 0 && (
                                <span className="sales-facet-count">
                                    {section.activeCount}
                                </span>
                            )}
                        </button>
                    ))}
                </div>

                {/* Applied filters — only rendered when something is filtered */}
                {tokens.length > 0 && (
                    <div className="sales-token-rail" role="group" aria-label="Applied filters">
                        {tokens.map((token) => (
                            <span key={token.id} className="sales-token">
                                <span className="sales-token-label" title={token.label}>
                                    {token.shortLabel}
                                </span>
                                <button
                                    type="button"
                                    className="sales-token-remove"
                                    onClick={() => removeToken(token)}
                                    aria-label={`Remove ${token.label} filter`}
                                >
                                    <X size={12} aria-hidden="true" />
                                </button>
                            </span>
                        ))}
                        <button
                            type="button"
                            className="sales-btn-link sales-token-clear"
                            onClick={handleClearAll}
                        >
                            Clear all
                        </button>
                    </div>
                )}

                {/* Desktop: inline disclosure below the bar (pushes content down) */}
                {!isCompact && panelOpen && (
                    <div className="sales-filter-disclosure" id="sales-filter-disclosure">
                        {panel}
                    </div>
                )}
            </section>

            {/* Mobile: the same panel hosted in a sheet */}
            {isCompact && (
                <PremiumModal
                    isOpen={panelOpen}
                    onClose={() => setPanelOpen(false)}
                    title="Filter leads"
                    maxWidth="520px"
                    footer={
                        <div className="sales-sheet-footer">
                            <button
                                type="button"
                                className="sales-btn-secondary"
                                onClick={handleClearAll}
                                disabled={facetCount === 0}
                            >
                                Clear all
                            </button>
                            <button
                                type="button"
                                className="sales-btn-primary sales-btn-inline"
                                onClick={() => setPanelOpen(false)}
                            >
                                Show results
                            </button>
                        </div>
                    }
                >
                    {panel}
                </PremiumModal>
            )}
        </>
    );
};

export default SalesFilters;
