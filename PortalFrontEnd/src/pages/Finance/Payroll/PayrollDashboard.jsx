import React, { useEffect, useState } from 'react';
import { useAuthStore } from '../../../store/authStore';
import { apiGet } from '../../../api/api';
import '../../../pages/Admin/AdminArchives.css'; // Reusing premium styles

const PayrollDashboard = () => {
    const { token } = useAuthStore();
    const [periods, setPeriods] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchDashboardData = async () => {
            try {
                const res = await apiGet('/finance/payroll-periods/', token);
                setPeriods(res || []);
            } catch (err) {
                alert("Failed to load payroll periods");
            } finally {
                setLoading(false);
            }
        };
        fetchDashboardData();
    }, [token]);

    const activePeriod = periods.find(p => p.status === 'VALIDATED' || p.status === 'APPROVED' || p.status === 'DRAFT') || periods[0];

    return (
        <div className="archives-container">
            <header className="archives-header">
                <div>
                    <h1 className="archives-title">Payroll Dashboard</h1>
                    <p className="archives-subtitle">Enterprise Human Resource & Finance Integration</p>
                </div>
            </header>
            
            {loading ? (
                <div className="archives-loading">
                    <div className="spinner"></div>
                    <p>Loading Payroll Data...</p>
                </div>
            ) : (
                <div className="archives-grid">
                    <div className="archive-card">
                        <h2 className="card-title">Total Payroll Expense</h2>
                        <div className="stat-value">GHS {activePeriod ? parseFloat(activePeriod.total_gross).toFixed(2) : '0.00'}</div>
                        <p className="card-meta">For {activePeriod ? `${activePeriod.month_name} ${activePeriod.year}` : 'Current Period'}</p>
                    </div>
                    <div className="archive-card">
                        <h2 className="card-title">Net Pay Distributed</h2>
                        <div className="stat-value">GHS {activePeriod ? parseFloat(activePeriod.total_net).toFixed(2) : '0.00'}</div>
                        <p className="card-meta">After Deductions</p>
                    </div>
                    <div className="archive-card">
                        <h2 className="card-title">Employer Liabilities</h2>
                        <div className="stat-value">GHS {activePeriod ? parseFloat(activePeriod.total_employer_liabilities).toFixed(2) : '0.00'}</div>
                        <p className="card-meta">SSNIT Tier 1 & 2</p>
                    </div>
                    
                    <div className="archive-card archive-card-wide" style={{marginTop: '20px'}}>
                        <h2 className="card-title">Recent Payroll Runs</h2>
                        <div className="table-responsive">
                            <table className="archive-table">
                                <thead>
                                    <tr>
                                        <th>Period</th>
                                        <th>Status</th>
                                        <th>Total Gross</th>
                                        <th>Total Net</th>
                                        <th>Deductions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {periods.slice(0, 5).map(p => (
                                        <tr key={p.id}>
                                            <td>{p.month_name} {p.year}</td>
                                            <td><span className={`status-badge ${p.status.toLowerCase()}`}>{p.status}</span></td>
                                            <td>GHS {parseFloat(p.total_gross).toFixed(2)}</td>
                                            <td>GHS {parseFloat(p.total_net).toFixed(2)}</td>
                                            <td>GHS {parseFloat(p.total_deductions).toFixed(2)}</td>
                                        </tr>
                                    ))}
                                    {periods.length === 0 && (
                                        <tr><td colSpan="5" style={{textAlign: 'center'}}>No payroll history found</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PayrollDashboard;
