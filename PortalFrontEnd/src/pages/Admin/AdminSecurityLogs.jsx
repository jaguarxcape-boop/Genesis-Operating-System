import React, { useState, useEffect } from 'react';
import { adminGetSecurityLogs } from '../../api/admin/system';
import { Shield, Search, Loader2, AlertCircle } from 'lucide-react';
import './AdminSecurityLogs.css';

export default function AdminSecurityLogs() {
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [eventType, setEventType] = useState('');
    const [pagination, setPagination] = useState({
        count: 0,
        next: null,
        previous: null,
        currentPage: 1,
    });

    const fetchLogs = async (page = 1) => {
        setLoading(true);
        setError(null);
        try {
            const params = { page };
            if (searchTerm) params.search = searchTerm;
            if (eventType) params.event_type = eventType;

            const data = await adminGetSecurityLogs(params);
            setLogs(data.results || data); // handle paginated vs unpaginated if needed
            setPagination({
                count: data.count || 0,
                next: data.next,
                previous: data.previous,
                currentPage: page,
            });
        } catch (err) {
            console.error('Failed to fetch security logs:', err);
            setError('Failed to load security logs. You may not have the required permissions.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        // Debounce search slightly
        const timeoutId = setTimeout(() => {
            fetchLogs(1);
        }, 500);
        return () => clearTimeout(timeoutId);
    }, [searchTerm, eventType]);

    const handleNextPage = () => {
        if (pagination.next) fetchLogs(pagination.currentPage + 1);
    };

    const handlePrevPage = () => {
        if (pagination.previous) fetchLogs(pagination.currentPage - 1);
    };

    const formatDate = (dateStr) => {
        return new Date(dateStr).toLocaleString('en-GB', {
            day: '2-digit', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit', second: '2-digit'
        });
    };

    return (
        <div className="admin-security-logs-container">
            <div className="security-logs-header">
                <h1><Shield size={28} /> System Security Logs</h1>
                <p>Immutable audit trail of authentication and security events across the tenant.</p>
            </div>

            <div className="security-logs-controls">
                <div className="security-logs-search">
                    <Search size={18} color="var(--text-secondary)" />
                    <input
                        type="text"
                        placeholder="Search by username, email, or description..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
                <div className="security-logs-filters">
                    <select value={eventType} onChange={(e) => setEventType(e.target.value)}>
                        <option value="">All Event Types</option>
                        <option value="LOGIN">Login</option>
                        <option value="LOGOUT">Logout</option>
                        <option value="LOCKOUT">Lockout</option>
                        <option value="PASSWORD_CHANGE">Password Change</option>
                        <option value="PASSWORD_RESET">Password Reset</option>
                        <option value="IDENTITY_CHANGE">Identity Change</option>
                        <option value="FAILURE">Failure</option>
                    </select>
                </div>
            </div>

            {error ? (
                <div className="empty-state">
                    <AlertCircle size={48} color="var(--error-color)" />
                    <p>{error}</p>
                </div>
            ) : loading && logs.length === 0 ? (
                <div className="loading-state">
                    <Loader2 size={48} className="animate-spin" />
                    <p>Loading security logs...</p>
                </div>
            ) : (
                <>
                    <div className="logs-table-wrapper">
                        <table className="security-logs-table">
                            <thead>
                                <tr>
                                    <th>Timestamp</th>
                                    <th>Event Type</th>
                                    <th>Outcome</th>
                                    <th>User / Identifier</th>
                                    <th>IP Address</th>
                                    <th>Description</th>
                                </tr>
                            </thead>
                            <tbody>
                                {logs.length > 0 ? (
                                    logs.map((log) => (
                                        <tr key={log.id}>
                                            <td>{formatDate(log.created_at)}</td>
                                            <td>
                                                <span className="event-type-badge">{log.event_type}</span>
                                            </td>
                                            <td>
                                                <span className={`outcome-badge outcome-${log.outcome.toLowerCase()}`}>
                                                    {log.outcome}
                                                </span>
                                            </td>
                                            <td>
                                                {log.user_name ? (
                                                    <div>
                                                        <strong>{log.user_name}</strong>
                                                        <div style={{ fontSize: '0.8em', color: 'var(--text-secondary)' }}>
                                                            {log.identifier}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    log.identifier
                                                )}
                                            </td>
                                            <td>{log.ip_address || 'N/A'}</td>
                                            <td>{log.description}</td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan="6" style={{ textAlign: 'center', padding: '2rem' }}>
                                            No security logs found matching your criteria.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="pagination-controls">
                        <div>
                            Showing page {pagination.currentPage} (Total records: {pagination.count})
                        </div>
                        <div style={{ display: 'flex', gap: '1rem' }}>
                            <button 
                                onClick={handlePrevPage} 
                                disabled={!pagination.previous || loading}
                            >
                                Previous
                            </button>
                            <button 
                                onClick={handleNextPage} 
                                disabled={!pagination.next || loading}
                            >
                                Next
                            </button>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
