import React, { useState, useEffect } from 'react';
import useCashierStore from '../../../store/cashierStore';
import { LogOut, AlertTriangle, AlertCircle, ArrowLeft, DollarSign } from 'lucide-react';
import './CashierStyles.css';

const CloseSession = ({ onNavigateBack }) => {
    const { activeSession, sessionSummary, fetchSessionSummary, closeSession, isLoading, error } = useCashierStore();
    const [actualCash, setActualCash] = useState('');
    const [notes, setNotes] = useState('');
    const [localError, setLocalError] = useState('');
    const [variance, setVariance] = useState(0);

    useEffect(() => {
        if (activeSession && !sessionSummary) {
            fetchSessionSummary(activeSession.id);
        }
    }, [activeSession, sessionSummary, fetchSessionSummary]);

    const expectedCash = sessionSummary ? (parseFloat(sessionSummary.expected_cash) || 0) : 0;

    useEffect(() => {
        const actual = parseFloat(actualCash) || 0;
        setVariance(actual - expectedCash);
    }, [actualCash, expectedCash]);

    const handleCloseSession = async (e) => {
        e.preventDefault();
        setLocalError('');
        
        if (actualCash === '' || parseFloat(actualCash) < 0) {
            setLocalError("Please enter a valid actual cash amount.");
            return;
        }

        if (variance !== 0 && !notes.trim()) {
            setLocalError("A discrepancy note is required because the actual cash does not match the expected cash.");
            return;
        }

        const res = await closeSession(activeSession.id, actualCash, notes);
        if (!res.success) {
            setLocalError(res.error || "An error occurred while closing the session.");
        }
    };

    if (!activeSession) return null;

    return (
        <div className="cashier-container u-flex u-items-center u-justify-center">
            <div className="genesis-card cashier-card u-w-full u-max-w-2xl">
                <div className="u-flex u-items-center u-mb-6">
                    <button 
                        className="genesis-btn-icon u-mr-4"
                        onClick={onNavigateBack}
                        title="Back to Dashboard"
                    >
                        <ArrowLeft size={20} />
                    </button>
                    <div>
                        <h2 className="u-text-2xl u-font-bold u-text-white u-flex u-items-center u-gap-2">
                            <LogOut className="u-text-rose-400" />
                            Close Cashier Session
                        </h2>
                        <p className="u-text-slate-400">Session {activeSession.session_number}</p>
                    </div>
                </div>
                
                { (error || localError) && (
                    <div className="genesis-alert genesis-alert-error u-mt-4 u-flex u-items-center u-gap-2">
                        <AlertCircle size={20} />
                        <span>{localError || error}</span>
                    </div>
                )}
                
                <div className="u-bg-slate-900 u-p-6 u-rounded-xl u-border u-border-slate-700 u-mb-6">
                    <h3 className="u-text-slate-300 u-text-sm u-uppercase u-tracking-wider u-mb-4">System Calculation</h3>
                    <div className="u-flex u-justify-between u-items-center u-mb-2">
                        <span className="u-text-slate-400">Opening Float:</span>
                        <span className="u-font-mono u-text-white">GH₵ {parseFloat(activeSession.opening_float).toFixed(2)}</span>
                    </div>
                    <div className="u-flex u-justify-between u-items-center u-mb-4">
                        <span className="u-text-slate-400">Total Cash Collected:</span>
                        <span className="u-font-mono u-text-cyan-400">GH₵ {parseFloat(sessionSummary?.total_cash_collected || 0).toFixed(2)}</span>
                    </div>
                    <div className="u-flex u-justify-between u-items-center u-pt-4 u-border-t u-border-slate-700">
                        <span className="u-text-lg u-font-semibold u-text-white">Expected Cash in Drawer:</span>
                        <span className="u-text-xl u-font-mono u-font-bold u-text-green-400">GH₵ {expectedCash.toFixed(2)}</span>
                    </div>
                </div>

                <form className="cashier-form" onSubmit={handleCloseSession}>
                    <div className="genesis-form-group">
                        <label>Actual Cash Counted</label>
                        <div className="u-relative">
                            <div className="cashier-currency-symbol">GH₵</div>
                            <input 
                                type="number" 
                                min="0" 
                                step="0.01"
                                className={`genesis-input cashier-money-input ${variance !== 0 && actualCash !== '' ? 'u-border-rose-500' : ''}`}
                                value={actualCash}
                                onChange={(e) => setActualCash(e.target.value)}
                                disabled={isLoading}
                                placeholder="0.00"
                                required
                            />
                        </div>
                    </div>

                    {actualCash !== '' && (
                        <div className={`u-p-4 u-rounded-lg u-mb-6 u-flex u-items-center u-justify-between ${
                            variance === 0 
                                ? 'u-bg-emerald-900/30 u-border u-border-emerald-500/50' 
                                : 'u-bg-rose-900/30 u-border u-border-rose-500/50'
                        }`}>
                            <span className="u-font-medium u-text-slate-300">Variance (Short/Over):</span>
                            <span className={`u-text-xl u-font-mono u-font-bold ${variance === 0 ? 'u-text-emerald-400' : 'u-text-rose-400'}`}>
                                GH₵ {variance.toFixed(2)}
                            </span>
                        </div>
                    )}

                    {variance !== 0 && actualCash !== '' && (
                        <div className="genesis-form-group">
                            <label className="u-flex u-items-center u-gap-2">
                                <AlertTriangle size={16} className="u-text-warning" />
                                Discrepancy Note (Required)
                            </label>
                            <textarea 
                                className="genesis-input"
                                rows="3"
                                placeholder="Explain the reason for the cash discrepancy..."
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                disabled={isLoading}
                                required
                            />
                        </div>
                    )}

                    <button 
                        type="submit" 
                        className={`genesis-btn u-w-full u-mt-4 ${variance !== 0 ? 'genesis-btn-danger' : 'genesis-btn-primary'}`}
                        disabled={isLoading}
                    >
                        {isLoading ? (
                            <span className="u-animate-pulse">Processing...</span>
                        ) : (
                            <>
                                <LogOut size={18} />
                                {variance !== 0 ? 'Close Session with Discrepancy' : 'Close Balanced Session'}
                            </>
                        )}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default CloseSession;
