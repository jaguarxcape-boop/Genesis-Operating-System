import React, { useEffect, useState } from 'react';
import { useAuthStore } from '../../../store/authStore';
import { apiGet } from '../../../api/api';
import '../../../pages/Admin/AdminArchives.css'; 

const Payslips = () => {
    const { token } = useAuthStore();
    const [payslips, setPayslips] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchPayslips = async () => {
            try {
                const res = await apiGet('/finance/payroll-items/', token);
                setPayslips(res || []);
            } catch (err) {
                alert("Failed to load payslips");
            } finally {
                setLoading(false);
            }
        };
        fetchPayslips();
    }, [token]);

    return (
        <div className="archives-container">
            <header className="archives-header">
                <div>
                    <h1 className="archives-title">My Payslips</h1>
                    <p className="archives-subtitle">Download your monthly salary statements</p>
                </div>
            </header>
            
            {loading ? (
                <div className="archives-loading">
                    <div className="spinner"></div>
                    <p>Loading Payslips...</p>
                </div>
            ) : (
                <div className="archive-card archive-card-wide">
                    <div className="table-responsive">
                        <table className="archive-table">
                            <thead>
                                <tr>
                                    <th>Period</th>
                                    <th>Gross Pay</th>
                                    <th>Deductions</th>
                                    <th>Net Pay</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {payslips.map(slip => (
                                    <tr key={slip.id}>
                                        <td>{slip.period_month} {slip.period_year}</td>
                                        <td>GHS {parseFloat(slip.gross_salary).toFixed(2)}</td>
                                        <td>GHS {parseFloat(slip.total_deductions).toFixed(2)}</td>
                                        <td style={{fontWeight: 'bold', color: 'var(--archive-accent)'}}>GHS {parseFloat(slip.net_salary).toFixed(2)}</td>
                                        <td>
                                            <button className="pdd-role-remove-btn" style={{backgroundColor: 'var(--archive-accent)'}} onClick={() => window.print()}>
                                                Print PDF
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                                {payslips.length === 0 && (
                                    <tr><td colSpan="5" style={{textAlign: 'center'}}>No payslips available</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Payslips;
