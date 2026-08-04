import React, { useState, useEffect } from 'react';
import { FileText, Play, CheckCircle } from 'lucide-react';
import { useAuthStore } from '../../../../store/authStore';
import { API_BASE_URL } from '../../../../api/config';

const PayrollRuns = () => {
    const { accessToken: token } = useAuthStore();
    const [runs, setRuns] = useState([]);

    useEffect(() => {
        const fetchRuns = async () => {
            try {
                const response = await fetch(`${API_BASE_URL}/finance/payroll-periods/`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (response.ok) {
                    const data = await response.json();
                    setRuns(data.results || []);
                }
            } catch (error) {
                console.error("Failed to fetch payroll runs", error);
            }
        };
        fetchRuns();
    }, [token]);

    const handleGenerate = async (id) => {
        try {
            await fetch(`${API_BASE_URL}/finance/payroll-periods/${id}/generate/`, {
                method: 'POST',
                headers: { 
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json' 
                }
            });
            window.location.reload();
        } catch (error) {
            console.error("Failed to generate payroll", error);
        }
    };

    const handleApprove = async (id) => {
        try {
            await fetch(`${API_BASE_URL}/finance/payroll-periods/${id}/approve/`, {
                method: 'POST',
                headers: { 
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json' 
                }
            });
            window.location.reload();
        } catch (error) {
            console.error("Failed to approve payroll", error);
        }
    };

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-slate-100 flex items-center">
                    <FileText className="mr-3" /> Payroll Runs
                </h1>
                <button className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded flex items-center transition-colors">
                    <Play size={16} className="mr-2" /> Start New Run
                </button>
            </div>

            <div className="bg-slate-800 border border-slate-700 rounded-xl">
                <div className="p-6 border-b border-slate-700">
                    <h3 className="text-lg font-semibold text-slate-100">Payroll Periods</h3>
                </div>
                <div className="p-6">
                    {runs.length === 0 ? (
                        <div className="text-slate-400 p-8 text-center border-2 border-dashed border-slate-700 rounded-lg">
                            No payroll runs found.
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {runs.map(run => (
                                <div key={run.id} className="p-4 bg-slate-900 rounded-lg border border-slate-700 flex justify-between items-center hover:border-slate-500 transition-colors">
                                    <div>
                                        <h3 className="font-semibold text-slate-100">{run.month_name} {run.year}</h3>
                                        <p className="text-sm text-slate-400 flex items-center gap-4">
                                            <span>Status: <span className="text-slate-200 font-medium">{run.status}</span></span>
                                            <span>Net: ₵{run.total_net}</span>
                                        </p>
                                    </div>
                                    <div className="flex items-center space-x-2">
                                        {run.status === 'DRAFT' && (
                                            <button onClick={() => handleGenerate(run.id)} className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded text-sm flex items-center">
                                                <Play size={14} className="mr-1" /> Generate
                                            </button>
                                        )}
                                        {run.status === 'VALIDATED' && (
                                            <button onClick={() => handleApprove(run.id)} className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1 rounded text-sm flex items-center">
                                                <CheckCircle size={14} className="mr-1" /> Approve & Post
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default PayrollRuns;
