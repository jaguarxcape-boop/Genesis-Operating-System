import React, { useEffect, useState } from 'react';
import useSalesStore from '../../store/salesStore';
import { useTitle } from '../../hooks/useTitle';
import SalesKanban from './SalesKanban';
import SalesTable from './SalesTable';
import LeadDetailPane from './LeadDetailPane';
import SalesFilters from './SalesFilters';
import SalesPagination from './SalesPagination';
import BulkActionsBar from './BulkActionsBar';
import LeadCreateModal from './LeadCreateModal';
import { SalesSkeleton, SalesEmptyState, SalesNoResultsState, SalesErrorState } from './SalesStatusStates';
import { hasActiveFilters } from './salesConstants';
import './Sales.css';
import './SalesEnhancements.css';

const StatCard = ({ label, value, tone }) => (
    <div className="glass-card sales-stat-card">
        <div className="stat-label">{label}</div>
        <div className={`stat-value ${tone}`}>{value}</div>
    </div>
);

/**
 * Sales pipeline dashboard. All metrics come from the server analytics
 * endpoint (scoped to the current user), not client-side counting.
 */
const SalesDashboard = () => {
    useTitle('Sales Pipeline');

    const leads = useSalesStore((state) => state.leads);
    const analytics = useSalesStore((state) => state.analytics);
    const isLoading = useSalesStore((state) => state.isLoading);
    const error = useSalesStore((state) => state.error);
    const viewMode = useSalesStore((state) => state.viewMode);
    const setViewMode = useSalesStore((state) => state.setViewMode);
    const selectedLeadId = useSalesStore((state) => state.selectedLeadId);
    const setSelectedLead = useSalesStore((state) => state.setSelectedLead);
    const fetchLeads = useSalesStore((state) => state.fetchLeads);
    const fetchAnalytics = useSalesStore((state) => state.fetchAnalytics);
    const fetchAssignees = useSalesStore((state) => state.fetchAssignees);
    const query = useSalesStore((state) => state.query);
    const clearFilters = useSalesStore((state) => state.clearFilters);

    const [showCreate, setShowCreate] = useState(false);

    useEffect(() => {
        fetchLeads();
        fetchAnalytics();
        fetchAssignees();
    }, [fetchLeads, fetchAnalytics, fetchAssignees]);

    const totals = analytics?.totals;
    const rate = analytics ? `${analytics.conversion_rate}%` : '—';

    const renderMainContent = () => {
        if (isLoading && leads.length === 0) return <SalesSkeleton />;
        if (error && leads.length === 0) {
            return <SalesErrorState error={error} onRetry={fetchLeads} />;
        }
        if (leads.length === 0) {
            // Distinguish "the pipeline is empty" from "the filters exclude
            // everything" — the onboarding copy is wrong in the second case.
            return hasActiveFilters(query) ? (
                <SalesNoResultsState onClearFilters={clearFilters} />
            ) : (
                <SalesEmptyState />
            );
        }
        return viewMode === 'kanban' ? <SalesKanban /> : <SalesTable />;
    };

    return (
        <div className="sales-dashboard">
            <div className="sales-main-content">
                <header className="glass-panel sales-header">
                    <div className="sales-header-top">
                        <div className="sales-header-title">
                            <h1 className="text-gradient">Sales Pipeline</h1>
                            <p>Manage institutional leads and outreach.</p>
                        </div>

                        <div className="sales-header-actions">
                            <button
                                type="button"
                                className="sales-btn-primary sales-btn-inline"
                                onClick={() => setShowCreate(true)}
                            >
                                + Add lead
                            </button>

                            <div className="glass-card sales-view-toggle" role="group" aria-label="View mode">
                                <button
                                    type="button"
                                    onClick={() => setViewMode('kanban')}
                                    className={viewMode === 'kanban' ? 'active' : ''}
                                    aria-pressed={viewMode === 'kanban'}
                                >
                                    Kanban
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewMode('table')}
                                    className={viewMode === 'table' ? 'active' : ''}
                                    aria-pressed={viewMode === 'table'}
                                >
                                    List
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="sales-analytics">
                        <StatCard label="New (7d)" value={analytics?.new_last_7_days ?? '—'} tone="new" />
                        <StatCard label="Open" value={totals?.open ?? '—'} tone="pending" />
                        <StatCard label="Won" value={totals?.won ?? '—'} tone="contacted" />
                        <StatCard label="Conversion" value={rate} tone="rate" />
                    </div>
                    {/* The old "needs attention" chips now live in the filter bar's
                        Focus facet, so this state has exactly one control. */}
                </header>

                <SalesFilters />
                <BulkActionsBar />

                <main className="sales-view-area">
                    {renderMainContent()}
                </main>

                <SalesPagination />
            </div>

            {selectedLeadId && (
                <>
                    <div
                        className="sales-detail-overlay"
                        onClick={() => setSelectedLead(null)}
                        aria-hidden="true"
                    ></div>
                    <LeadDetailPane leadId={selectedLeadId} />
                </>
            )}

            <LeadCreateModal isOpen={showCreate} onClose={() => setShowCreate(false)} />
        </div>
    );
};

export default SalesDashboard;
