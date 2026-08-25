import React, { useEffect, useState } from 'react';
import useSalesStore from '../../store/salesStore';
import SalesKanban from './SalesKanban';
import SalesTable from './SalesTable';
import LeadDetailPane from './LeadDetailPane';
import { SalesSkeleton, SalesEmptyState, SalesErrorState } from './SalesStatusStates';
import './Sales.css';

const SalesDashboard = () => {
    const { leads, fetchLeads, isLoading, error, selectedLeadId } = useSalesStore();
    const [viewMode, setViewMode] = useState('kanban'); // 'kanban' | 'table'

    useEffect(() => {
        fetchLeads();
    }, [fetchLeads]);

    // Derived analytics
    const newLeads = leads.filter(l => {
        const age = (new Date() - new Date(l.created_at)) / (1000 * 60 * 60 * 24);
        return age <= 1;
    }).length;
    
    const pendingLeads = leads.filter(l => l.status === 'PENDING').length;
    const contactedLeads = leads.filter(l => l.status === 'CONTACTED').length;
    const conversionRate = leads.length ? ((contactedLeads / leads.length) * 100).toFixed(0) + '%' : '0%';

    const renderMainContent = () => {
        if (isLoading) return <SalesSkeleton />;
        if (error) return <SalesErrorState error={error} onRetry={fetchLeads} />;
        if (leads.length === 0) return <SalesEmptyState />;
        
        return viewMode === 'kanban' ? <SalesKanban /> : <SalesTable />;
    };

    return (
        <div className="sales-dashboard">
            {/* Main Content Area */}
            <div className="sales-main-content">
                {/* Header & Analytics */}
                <header className="glass-panel sales-header">
                    <div className="sales-header-top">
                        <div className="sales-header-title">
                            <h1 className="text-gradient">Sales Pipeline</h1>
                            <p>Manage institutional leads and outreach.</p>
                        </div>
                        <div className="glass-card sales-view-toggle">
                            <button 
                                onClick={() => setViewMode('kanban')}
                                className={viewMode === 'kanban' ? 'active' : ''}
                            >
                                Kanban
                            </button>
                            <button 
                                onClick={() => setViewMode('table')}
                                className={viewMode === 'table' ? 'active' : ''}
                            >
                                List
                            </button>
                        </div>
                    </div>

                    {/* Analytics Bar */}
                    <div className="sales-analytics">
                        <div className="glass-card sales-stat-card">
                            <div className="stat-label">New (24h)</div>
                            <div className="stat-value new">{newLeads}</div>
                        </div>
                        <div className="glass-card sales-stat-card">
                            <div className="stat-label">Pending</div>
                            <div className="stat-value pending">{pendingLeads}</div>
                        </div>
                        <div className="glass-card sales-stat-card">
                            <div className="stat-label">Contacted</div>
                            <div className="stat-value contacted">{contactedLeads}</div>
                        </div>
                        <div className="glass-card sales-stat-card">
                            <div className="stat-label">Engagement</div>
                            <div className="stat-value rate">{conversionRate}</div>
                        </div>
                    </div>
                </header>

                {/* Main View Area */}
                <main className="sales-view-area">
                    {renderMainContent()}
                </main>
            </div>
            
            {/* Right Pane Slide-in */}
            {selectedLeadId && (
                <>
                    <div 
                        className="sales-detail-overlay" 
                        onClick={() => useSalesStore.getState().setSelectedLead(null)}
                    ></div>
                    <LeadDetailPane leadId={selectedLeadId} />
                </>
            )}
        </div>
    );
};

export default SalesDashboard;
