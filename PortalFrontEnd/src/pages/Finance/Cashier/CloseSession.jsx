import React, { useState, useEffect } from 'react';
import useCashierStore from '../../../store/cashierStore';
import { LogOut, AlertCircle, ArrowLeft, Calculator, CheckCircle2 } from 'lucide-react';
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

        if (Math.abs(variance) > 0.01 && !notes.trim()) {
            setLocalError("A discrepancy note is required because the actual cash does not match the expected cash.");
            return;
        }

        const res = await closeSession(activeSession.id, actualCash, notes);
        if (!res.success) {
            setLocalError(res.error || "An error occurred while closing the session.");
        }
    };

    if (!activeSession) return null;

    const isBalanced = Math.abs(variance) <= 0.01 && actualCash !== '';
    const isShort = variance < -0.01 && actualCash !== '';
    const isOver = variance > 0.01 && actualCash !== '';

    return (
        <div className="cashier-centered animate-fade-in" style={{ padding: '2rem' }}>
            <div className="cashier-card cashier-card-large">
                <div style={{ display: 'flex', alignItems: 'center', marginBottom: '32px' }}>
                    <button 
                        className="cashier-icon-box"
                        style={{ background: 'rgba(30, 41, 59, 0.5)', color: '#cbd5e1', cursor: 'pointer', border: 'none', marginRight: '16px' }}
                        onClick={onNavigateBack}
                        title="Back to Dashboard"
                    >
                        <ArrowLeft size={20} />
                    </button>
                    <div>
                        <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#fff', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <div className="cashier-icon-box" style={{ width: '40px', height: '40px', background: 'rgba(244, 63, 94, 0.1)', color: '#f43f5e' }}>
                                <LogOut size={20} />
                            </div>
                            Till Reconciliation
                        </h2>
                        <p style={{ color: '#94a3b8', fontSize: '0.875rem', margin: 0 }}>Close out Session {activeSession.session_number}</p>
                    </div>
                </div>
                
                { (error || localError) && (
                    <div className="cashier-alert-error animate-fade-in">
                        <AlertCircle size={20} style={{ flexShrink: 0 }} />
                        <span>{localError || error}</span>
                    </div>
                )}
                
                <div className="cashier-panels-grid">
                    {/* Expected Cash Panel */}
                    <div className="cashier-panel">
                        <div className="cashier-panel-header">
                            <Calculator size={18} color="#94a3b8" />
                            <h3 className="cashier-panel-title">System Expected</h3>
                        </div>
                        
                        <div>
                            <div className="cashier-panel-row">
                                <span className="cashier-panel-label">Opening Float</span>
                                <span className="cashier-panel-val">GH₵ {parseFloat(activeSession.opening_float).toFixed(2)}</span>
                            </div>
                            <div className="cashier-panel-row">
                                <span className="cashier-panel-label">Collected</span>
                                <span className="cashier-panel-val cyan">+ GH₵ {parseFloat(sessionSummary?.total_cash_collected || 0).toFixed(2)}</span>
                            </div>
                            <div className="cashier-panel-total">
                                <span className="cashier-panel-total-label">Total Expected</span>
                                <span className="cashier-panel-total-val">GH₵ {expectedCash.toFixed(2)}</span>
                            </div>
                        </div>
                    </div>

                    {/* Variance Panel */}
                    <div className="cashier-panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                                <h3 className="cashier-panel-title">Variance</h3>
                                {isBalanced && (
                                    <span className="cashier-status-badge BALANCED animate-fade-in"><CheckCircle2 size={14}/> BALANCED</span>
                                )}
                                {isShort && (
                                    <span className="cashier-status-badge SHORT animate-fade-in">SHORT</span>
                                )}
                                {isOver && (
                                    <span className="cashier-status-badge OVER animate-fade-in">OVER</span>
                                )}
                            </div>
                            <div className={`cashier-variance-val ${isBalanced ? 'green' : isShort ? 'rose' : isOver ? 'amber' : 'slate'}`}>
                                {actualCash === '' ? '---' : `${variance > 0 ? '+' : ''}GH₵ ${Math.abs(variance).toFixed(2)}`}
                            </div>
                        </div>
                        {actualCash !== '' && !isBalanced && (
                            <p style={{ fontSize: '0.875rem', color: '#94a3b8', margin: '16px 0 0 0' }} className="animate-fade-in">
                                Note required to explain the {Math.abs(variance).toFixed(2)} discrepancy.
                            </p>
                        )}
                    </div>
                </div>

                <form className="cashier-form" onSubmit={handleCloseSession}>
                    <div className="cashier-form-group">
                        <label style={{ color: '#fff', fontSize: '1.125rem' }}>Actual Cash in Drawer</label>
                        <div className="cashier-input-wrapper">
                            <div className="cashier-currency-symbol" style={{ fontSize: '1.25rem' }}>GH₵</div>
                            <input 
                                type="number" 
                                min="0" 
                                step="0.01"
                                className={`genesis-input cashier-money-input ${!isBalanced && actualCash !== '' ? '!border-rose-500/50' : ''}`}
                                style={!isBalanced && actualCash !== '' ? { borderColor: 'rgba(244, 63, 94, 0.5)', boxShadow: '0 0 0 4px rgba(244, 63, 94, 0.1)' } : {}}
                                value={actualCash}
                                onChange={(e) => setActualCash(e.target.value)}
                                disabled={isLoading}
                                placeholder="0.00"
                                required
                            />
                        </div>
                    </div>

                    <div className={`cashier-textarea-wrapper ${!isBalanced && actualCash !== '' ? 'visible' : 'hidden'}`}>
                        <label style={{ display: 'block', color: '#cbd5e1', fontSize: '0.875rem', fontWeight: 500, marginBottom: '8px' }}>Discrepancy Explanation <span style={{ color: '#f43f5e' }}>*</span></label>
                        <textarea 
                            className="cashier-textarea"
                            rows="3"
                            placeholder="Please explain why the drawer is over or short..."
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            disabled={isLoading}
                            required={!isBalanced && actualCash !== ''}
                        ></textarea>
                    </div>

                    <button 
                        type="submit" 
                        className="cashier-btn-danger"
                        disabled={isLoading}
                    >
                        {!isLoading && <LogOut size={20} />}
                        {isLoading ? 'Closing Session...' : 'Finalize & Close Session'}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default CloseSession;
