import React, { useState, useEffect } from 'react';
import { FileText, Download } from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { API_BASE_URL } from '../../../api/config';

const MyPayslips = () => {
    const { accessToken: token } = useAuthStore();
    const [payslips, setPayslips] = useState([]);

    useEffect(() => {
        const fetchPayslips = async () => {
            try {
                // The backend PayrollItemViewSet filters this to just the logged-in user's payslips
                const response = await fetch(`${API_BASE_URL}/finance/payroll-items/`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (response.ok) {
                    const data = await response.json();
                    setPayslips(data.results || []);
                }
            } catch (error) {
                console.error("Failed to fetch payslips", error);
            }
        };
        fetchPayslips();
    }, [token]);

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-slate-100 flex items-center">
                    <FileText className="mr-3 text-blue-400" /> My Payslips
                </h1>
            </div>

            <div className="bg-slate-800 border border-slate-700 shadow-xl rounded-xl">
                <div className="border-b border-slate-700/50 bg-slate-800/80 p-6 rounded-t-xl">
                    <h3 className="text-lg font-semibold text-slate-100">Employment Records</h3>
                </div>
                <div>
                    {payslips.length === 0 ? (
                        <div className="text-slate-400 p-12 text-center">
                            <FileText size={48} className="mx-auto mb-4 text-slate-600 opacity-50" />
                            <p>No payslips found for your account.</p>
                            <p className="text-sm mt-2 opacity-75">If you believe this is an error, please contact Human Resources.</p>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-700/50">
                            {payslips.map(payslip => (
                                <div key={payslip.id} className="p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center hover:bg-slate-700/20 transition-colors">
                                    <div className="mb-4 sm:mb-0">
                                        <h3 className="text-lg font-bold text-slate-100">{payslip.period_month} {payslip.period_year}</h3>
                                        <div className="flex items-center gap-4 mt-2 text-sm">
                                            <span className="text-slate-400">Net Pay: <span className="text-emerald-400 font-semibold">₵{payslip.net_salary}</span></span>
                                            <span className="text-slate-400">Gross: ₵{payslip.gross_salary}</span>
                                        </div>
                                    </div>
                                    <button className="bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white px-4 py-2 rounded-lg text-sm flex items-center transition-all border border-blue-500/30">
                                        <Download size={16} className="mr-2" /> Download PDF
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default MyPayslips;
