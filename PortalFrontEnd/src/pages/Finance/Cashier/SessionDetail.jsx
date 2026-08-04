import React, { useEffect, useState } from 'react';
import useCashierStore from '../../../store/cashierStore';
import { ArrowLeft, User, Calendar, Coins, CheckCircle, ShieldAlert, Check } from 'lucide-react';
import { API_BASE_URL } from '../../../api/config';
import './CashierStyles.css';

const SessionDetail = ({ session, onNavigateBack }) => {
    const { fetchSessionSummary } = useCashierStore();
    const [details, setDetails] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const loadSummary = async () => {
            setIsLoading(true);
            try {
                // Manually fetch and set local state to avoid mutating global activeSessionSummary
                const response = await fetch(`${API_BASE_URL}/finance/cashier-sessions/${session.id}/summary/`, {
                    headers: useCashierStore.getState().getHeaders()
                });
                
                if (response.ok) {
                    const data = await response.json();
                    setDetails(data);
                }
            } catch (err) {
                console.error("Failed to load session details", err);
            } finally {
                setIsLoading(false);
            }
        };

        if (session) {
            loadSummary();
        }
    }, [session]);

    if (!session) return null;

    return (
        <div className="u-p-6">
            <div className="u-flex u-items-center u-mb-8">
                <button 
                    className="genesis-btn-icon u-mr-4"
                    onClick={onNavigateBack}
                    title="Back to History"
                >
                    <ArrowLeft size={20} />
                </button>
                <div>
                    <h2 className="u-text-2xl u-font-bold u-text-white u-flex u-items-center u-gap-3">
                        Session Details: {session.session_number}
                    </h2>
                    <div className="u-flex u-items-center u-gap-3 u-mt-2">
                        <span className={`cashier-status-badge ${session.status}`}>
                            {session.status}
                        </span>
                        <span className="u-text-slate-400 u-flex u-items-center u-gap-1 u-text-sm">
                            <Calendar size={14} /> 
                            {new Date(session.opened_at).toLocaleDateString()}
                        </span>
                    </div>
                </div>
            </div>

            <div className="u-grid md:u-grid-cols-3 u-gap-6 u-mb-8">
                <div className="genesis-card u-p-5">
                    <h3 className="u-text-slate-400 u-text-sm u-uppercase u-tracking-wider u-mb-4 u-flex u-items-center u-gap-2">
                        <User size={16} /> Operator Info
                    </h3>
                    <p className="u-text-lg u-font-medium u-text-white">{session.cashier_name || 'System User'}</p>
                    <div className="u-mt-4 u-space-y-2 u-text-sm">
                        <div className="u-flex u-justify-between">
                            <span className="u-text-slate-500">Opened:</span>
                            <span className="u-text-slate-300">{new Date(session.opened_at).toLocaleTimeString()}</span>
                        </div>
                        <div className="u-flex u-justify-between">
                            <span className="u-text-slate-500">Closed:</span>
                            <span className="u-text-slate-300">{session.closed_at ? new Date(session.closed_at).toLocaleTimeString() : 'N/A'}</span>
                        </div>
                    </div>
                </div>

                <div className="genesis-card u-p-5 md:u-col-span-2">
                    <h3 className="u-text-slate-400 u-text-sm u-uppercase u-tracking-wider u-mb-4 u-flex u-items-center u-gap-2">
                        <Coins size={16} /> Financial Summary
                    </h3>
                    {isLoading ? (
                        <div className="u-animate-pulse u-flex u-space-x-4">
                            <div className="u-flex-1 u-space-y-4 u-py-1">
                                <div className="u-h-2 u-bg-slate-700 u-rounded"></div>
                                <div className="u-space-y-3">
                                    <div className="u-grid u-grid-cols-3 u-gap-4">
                                        <div className="u-h-2 u-bg-slate-700 u-rounded u-col-span-2"></div>
                                        <div className="u-h-2 u-bg-slate-700 u-rounded u-col-span-1"></div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="u-grid sm:u-grid-cols-2 u-gap-6">
                            <div className="u-space-y-3">
                                <div className="u-flex u-justify-between">
                                    <span className="u-text-slate-400">Opening Float:</span>
                                    <span className="u-font-mono u-text-white">GH₵ {parseFloat(session.opening_float).toFixed(2)}</span>
                                </div>
                                <div className="u-flex u-justify-between">
                                    <span className="u-text-slate-400">Total Collected:</span>
                                    <span className="u-font-mono u-text-cyan-400">GH₵ {parseFloat(details?.total_cash_collected || 0).toFixed(2)}</span>
                                </div>
                                <div className="u-flex u-justify-between u-pt-2 u-border-t u-border-slate-700">
                                    <span className="u-text-slate-300 u-font-medium">Expected Cash:</span>
                                    <span className="u-font-mono u-text-green-400 u-font-bold">GH₵ {parseFloat(details?.expected_cash || 0).toFixed(2)}</span>
                                </div>
                            </div>
                            
                            <div className="u-space-y-3 u-border-l sm:u-border-slate-700 sm:u-pl-6">
                                <div className="u-flex u-justify-between">
                                    <span className="u-text-slate-400">Actual Cash:</span>
                                    <span className="u-font-mono u-text-white">GH₵ {parseFloat(session.actual_cash || 0).toFixed(2)}</span>
                                </div>
                                <div className="u-flex u-justify-between">
                                    <span className="u-text-slate-400">Variance:</span>
                                    <span className={`u-font-mono u-font-bold ${
                                        parseFloat(session.variance) === 0 ? 'u-text-emerald-400' : 'u-text-rose-400'
                                    }`}>
                                        GH₵ {parseFloat(session.variance || 0).toFixed(2)}
                                    </span>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {session.notes && (
                <div className="genesis-card u-p-5 u-mb-8 u-border-l-4 u-border-l-rose-500">
                    <h3 className="u-text-slate-400 u-text-sm u-uppercase u-tracking-wider u-mb-2 u-flex u-items-center u-gap-2">
                        <ShieldAlert size={16} /> Discrepancy Notes
                    </h3>
                    <p className="u-text-slate-300 u-bg-slate-900 u-p-4 u-rounded-lg u-whitespace-pre-wrap">
                        {session.notes}
                    </p>
                </div>
            )}

            {session.status === 'DISCREPANCY' && (
                <ReviewDiscrepancyBlock session={session} onReviewed={() => onNavigateBack()} />
            )}
        </div>
    );
};

const ReviewDiscrepancyBlock = ({ session, onReviewed }) => {
    const { reviewSession } = useCashierStore();
    const [resolutionNotes, setResolutionNotes] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState(null);

    const handleSubmit = async () => {
        if (!resolutionNotes.trim()) {
            setError("Resolution notes are required.");
            return;
        }

        setIsSubmitting(true);
        setError(null);
        
        const { success, error: submitError } = await reviewSession(session.id, resolutionNotes);
        
        setIsSubmitting(false);
        if (success) {
            onReviewed();
        } else {
            setError(submitError || "Failed to submit review.");
        }
    };

    return (
        <div className="genesis-card u-p-6 u-border-t-4 u-border-t-orange-500 u-bg-slate-800/80">
            <h3 className="u-text-orange-400 u-text-lg u-font-bold u-mb-2 u-flex u-items-center u-gap-2">
                <ShieldAlert size={20} /> Review & Resolve Discrepancy
            </h3>
            <p className="u-text-slate-400 u-text-sm u-mb-4">
                This session was closed with a cash variance. Please investigate the discrepancy and provide resolution notes to mark it as reviewed.
            </p>

            {error && (
                <div className="u-bg-rose-500/10 u-border u-border-rose-500/30 u-text-rose-400 u-p-3 u-rounded-md u-mb-4 u-text-sm">
                    {error}
                </div>
            )}

            <div className="u-mb-4">
                <label className="genesis-label">Resolution Notes</label>
                <textarea 
                    className="genesis-input u-min-h-[100px]" 
                    placeholder="E.g., Found 50 GHS under the cash drawer..."
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                />
            </div>

            <div className="u-flex u-justify-end">
                <button 
                    className="genesis-btn genesis-btn-primary" 
                    onClick={handleSubmit}
                    disabled={isSubmitting}
                >
                    {isSubmitting ? 'Submitting...' : (
                        <>
                            <Check size={18} /> Mark as Reviewed
                        </>
                    )}
                </button>
            </div>
        </div>
    );
};

export default SessionDetail;
