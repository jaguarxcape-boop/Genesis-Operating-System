import React, { useState, useEffect } from 'react';
import { CheckCircle, XCircle, Clock } from 'lucide-react';
import { useAuthStore } from '../../../../store/authStore';
import { API_BASE_URL } from '../../../../api/config';

const PayrollApprovals = () => {
    const { accessToken: token } = useAuthStore();
    const [approvals, setApprovals] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchApprovals = async () => {
            try {
                // For simplicity, we just fetch the periods that are validated or approved,
                // and then we could view the approval status.
                // Assuming we use payroll-periods and they include approval_workflow nested data
                const response = await fetch('/api/finance/payroll-periods/', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (response.ok) {
                    const data = await response.json();
                    // Filter periods that are VALIDATED (needs approval) or APPROVED (historical)
                    const relevant = (data.results || []).filter(p => p.status === 'VALIDATED' || p.status === 'APPROVED');
                    setApprovals(relevant);
                }
            } catch (error) {
                console.error("Failed to fetch approvals", error);
            } finally {
                setLoading(false);
            }
        };
        fetchApprovals();
    }, [token]);

    const handleApprove = async (periodId) => {
        try {
            await fetch(`${API_BASE_URL}/finance/payroll-periods/${periodId}/approve/`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ comments: 'Approved via dashboard' })
            });
            alert("Payroll Approved & Posted");
            setApprovals(prev => prev.map(p => p.id === periodId ? { ...p, status: 'APPROVED' } : p));
        } catch (error) {
            alert(error.message || "Failed to approve payroll");
        }
    };

    const handleReject = async (periodId) => {
        try {
            await fetch(`${API_BASE_URL}/finance/payroll-periods/${periodId}/reject/`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ comments: 'Rejected via dashboard' })
            });
            alert("Payroll Rejected back to Draft");
            setApprovals(prev => prev.filter(p => p.id !== periodId)); // Remove from this view
        } catch (error) {
            alert(error.message || "Failed to reject payroll");
        }
    };

    return (
        <div className="p-6 space-y-6 max-w-7xl mx-auto">
            <h1 className="text-2xl font-bold text-slate-100 flex items-center">
                <CheckCircle className="mr-3 text-emerald-400" /> Payroll Approvals
            </h1>
            
            <div className="bg-slate-800 border border-slate-700 shadow-xl rounded-xl">
                <div className="border-b border-slate-700/50 bg-slate-800/80 p-6 rounded-t-xl">
                    <h3 className="text-lg font-semibold text-slate-100">Pending & Recent Approvals</h3>
                </div>
                <div>
                    {loading ? (
                        <div className="text-center p-12 text-slate-400">Loading approvals...</div>
                    ) : approvals.length === 0 ? (
                        <div className="text-center p-12 text-slate-400">
                            <CheckCircle size={48} className="mx-auto mb-4 text-emerald-600/30" />
                            No pending payrolls require your approval.
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-700/50">
                            {approvals.map(period => (
                                <div key={period.id} className="p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center hover:bg-slate-700/20 transition-colors">
                                    <div className="mb-4 sm:mb-0">
                                        <h3 className="text-lg font-bold text-slate-100">{period.month_name} {period.year}</h3>
                                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6 mt-2 text-sm text-slate-400">
                                            <span>Gross: ₵{parseFloat(period.total_gross).toFixed(2)}</span>
                                            <span>Net: ₵{parseFloat(period.total_net).toFixed(2)}</span>
                                            <span className={`px-2 py-1 rounded text-xs font-semibold ${
                                                period.status === 'VALIDATED' ? 'bg-amber-500/20 text-amber-400' : 'bg-emerald-500/20 text-emerald-400'
                                            }`}>
                                                {period.status}
                                            </span>
                                        </div>
                                    </div>
                                    {period.status === 'VALIDATED' && (
                                        <div className="flex gap-2">
                                            <button 
                                                onClick={() => handleReject(period.id)}
                                                className="bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white px-4 py-2 rounded-lg text-sm flex items-center transition-all border border-red-500/30">
                                                <XCircle size={16} className="mr-2" /> Reject
                                            </button>
                                            <button 
                                                onClick={() => handleApprove(period.id)}
                                                className="bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white px-4 py-2 rounded-lg text-sm flex items-center transition-all border border-emerald-500/30">
                                                <CheckCircle size={16} className="mr-2" /> Approve
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default PayrollApprovals;
