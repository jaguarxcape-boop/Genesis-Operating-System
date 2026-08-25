import React, { useState, useEffect } from 'react';
import { Briefcase, Building, Layers, ShieldCheck, Clock, Users, ShieldAlert, Search, Filter } from 'lucide-react';
import './Ambassador.css';

const AmbassadorLeads = () => {
    const [leads, setLeads] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Filter & Sort State
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [sortOption, setSortOption] = useState('NAME_ASC');

    useEffect(() => {
        const fetchLeads = async () => {
            try {
                const token = sessionStorage.getItem('accessToken');
                const res = await fetch('/api/ambassadors/leads/', {
                    headers: {
                        'Authorization': `Bearer ${token}`
                    }
                });
                if (!res.ok) throw new Error('Failed to fetch leads');
                const data = await res.json();
                
                if (data.results) {
                    setLeads(data.results);
                } else if (Array.isArray(data)) {
                    setLeads(data);
                }
            } catch (err) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        };

        fetchLeads();
    }, []);

    const getStatusDetails = (status) => {
        switch (status) {
            case 'PENDING':
                return { label: 'Pending Review', class: 'amber-pill', icon: <Clock size={14} /> };
            case 'CONTACTED':
                return { label: 'Contacted', class: 'blue-pill', icon: <Briefcase size={14} /> };
            case 'READY_FOR_APPROVAL':
                return { label: 'Ready for Approval', class: 'indigo-pill', icon: <ShieldCheck size={14} /> };
            case 'APPROVED':
                return { label: 'Won', class: 'emerald-pill', icon: <ShieldCheck size={14} /> };
            case 'REJECTED':
                return { label: 'Lost', class: 'red-pill', icon: <ShieldAlert size={14} /> };
            default:
                return { label: status, class: 'slate-pill', icon: null };
        }
    };

    const getLevelDisplay = (level) => {
        const levels = {
            'early_childhood': 'Pre-School',
            'primary': 'Primary Only',
            'jhs': 'Junior High Only',
            'basic': 'Basic School'
        };
        return levels[level] || level;
    };

    if (loading) return (
        <div className="ambassador-loading-container">
            <div className="ambassador-spinner-large"></div>
        </div>
    );
    
    if (error) return <div className="ambassador-error-msg">Error: {error}</div>;

    // Derived Analytics
    const totalLeads = leads.length;
    const pendingLeads = leads.filter(l => l.status === 'PENDING').length;
    const wonLeads = leads.filter(l => l.status === 'APPROVED').length;
    const lostLeads = leads.filter(l => l.status === 'REJECTED').length;

    // Filter and Sort Logic
    const filteredAndSortedLeads = leads.filter(lead => {
        const matchesSearch = lead.school_name.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesStatus = statusFilter === 'ALL' || lead.status === statusFilter;
        return matchesSearch && matchesStatus;
    }).sort((a, b) => {
        if (sortOption === 'NAME_ASC') {
            return a.school_name.localeCompare(b.school_name);
        } else if (sortOption === 'NAME_DESC') {
            return b.school_name.localeCompare(a.school_name);
        } else if (sortOption === 'STATUS') {
            return a.status.localeCompare(b.status);
        }
        return 0;
    });

    return (
        <div className="ambassador-page-container">
            <div className="ambassador-page-header">
                <div>
                    <h1 className="ambassador-page-title">My Referred Leads</h1>
                    <p className="ambassador-page-subtitle">Track the status of schools that signed up using your link.</p>
                </div>
            </div>

            {/* Analytics Overview */}
            <div className="ambassador-leads-analytics">
                <div className="analytics-chip chip-all">
                    <span className="chip-value">{totalLeads}</span>
                    <span className="chip-label">Total Leads</span>
                </div>
                <div className="analytics-chip chip-pending">
                    <span className="chip-value">{pendingLeads}</span>
                    <span className="chip-label">Pending</span>
                </div>
                <div className="analytics-chip chip-won">
                    <span className="chip-value">{wonLeads}</span>
                    <span className="chip-label">Won</span>
                </div>
                <div className="analytics-chip chip-lost">
                    <span className="chip-value">{lostLeads}</span>
                    <span className="chip-label">Lost</span>
                </div>
            </div>

            {/* Controls Row */}
            <div className="ambassador-leads-controls">
                <div className="ambassador-search-wrapper">
                    <Search size={18} className="ambassador-search-icon" />
                    <input 
                        type="text" 
                        placeholder="Search schools..." 
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="ambassador-search-input"
                    />
                </div>
                <div className="ambassador-filters">
                    <div className="ambassador-filter-item">
                        <Filter size={16} className="text-slate-400" />
                        <select 
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="ambassador-select-input"
                        >
                            <option value="ALL">All Statuses</option>
                            <option value="PENDING">Pending Review</option>
                            <option value="CONTACTED">Contacted</option>
                            <option value="READY_FOR_APPROVAL">Ready for Approval</option>
                            <option value="APPROVED">Won</option>
                            <option value="REJECTED">Lost</option>
                        </select>
                    </div>
                    <div className="ambassador-filter-item">
                        <span className="text-slate-400" style={{ fontSize: '0.875rem' }}>Sort:</span>
                        <select 
                            value={sortOption}
                            onChange={(e) => setSortOption(e.target.value)}
                            className="ambassador-select-input"
                        >
                            <option value="NAME_ASC">Name (A-Z)</option>
                            <option value="NAME_DESC">Name (Z-A)</option>
                            <option value="STATUS">Status</option>
                        </select>
                    </div>
                </div>
            </div>

            <div className="ambassador-table-wrapper">
                {filteredAndSortedLeads.length === 0 ? (
                    <div className="ambassador-empty-state">
                        <div className="ambassador-empty-icon-wrapper">
                            <Users size={48} className="text-slate-400" />
                        </div>
                        <h3 className="ambassador-empty-title">No leads found</h3>
                        <p className="ambassador-empty-desc">
                            {leads.length === 0 
                                ? "Share your referral link from the dashboard to start earning commissions when schools sign up."
                                : "Try adjusting your search or filter criteria."}
                        </p>
                    </div>
                ) : (
                    <>
                        {/* Desktop Table View */}
                        <table className="ambassador-table">
                            <thead>
                                <tr>
                                    <th>School Information</th>
                                    <th>Institution Level</th>
                                    <th>Current Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredAndSortedLeads.map((lead) => {
                                    const statusDetails = getStatusDetails(lead.status);
                                    return (
                                        <tr key={lead.uuid}>
                                            <td>
                                                <div className="ambassador-td-primary">
                                                    <div className="ambassador-td-icon">
                                                        <Building size={16} />
                                                    </div>
                                                    <span className="u-font-semibold">{lead.school_name}</span>
                                                </div>
                                            </td>
                                            <td>
                                                <div className="ambassador-td-secondary">
                                                    <Layers size={14} className="u-mr-1" style={{ opacity: 0.6 }} />
                                                    {getLevelDisplay(lead.institution_level)}
                                                </div>
                                            </td>
                                            <td>
                                                <span className={`ambassador-status-pill ${statusDetails.class}`}>
                                                    {statusDetails.icon}
                                                    <span style={{ marginLeft: '4px' }}>{statusDetails.label}</span>
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>

                        {/* Mobile List View */}
                        <div className="ambassador-mobile-list">
                            {filteredAndSortedLeads.map((lead) => {
                                const statusDetails = getStatusDetails(lead.status);
                                return (
                                    <div key={lead.uuid} className="ambassador-mobile-item">
                                        <div className="item-row">
                                            <div className="ambassador-td-primary">
                                                <div className="ambassador-td-icon">
                                                    <Building size={16} />
                                                </div>
                                                <span className="item-title">{lead.school_name}</span>
                                            </div>
                                        </div>
                                        <div className="item-row">
                                            <div className="ambassador-td-secondary">
                                                <Layers size={14} className="u-mr-1" style={{ opacity: 0.6 }} />
                                                {getLevelDisplay(lead.institution_level)}
                                            </div>
                                        </div>
                                        <div className="item-footer">
                                            <span className={`ambassador-status-pill ${statusDetails.class}`}>
                                                {statusDetails.icon}
                                                <span style={{ marginLeft: '4px' }}>{statusDetails.label}</span>
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default AmbassadorLeads;
