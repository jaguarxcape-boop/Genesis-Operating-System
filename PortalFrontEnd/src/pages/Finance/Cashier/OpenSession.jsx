import React, { useState } from 'react';
import useCashierStore from '../../../store/cashierStore';
import { DollarSign, LogIn, AlertCircle } from 'lucide-react';
import './CashierStyles.css';

import GlassCard from '../../../components/Common/GlassCard';
import PremiumButton from '../../../components/Common/PremiumButton';

const OpenSession = () => {
    const { openSession, isLoading, error } = useCashierStore();
    const [openingFloat, setOpeningFloat] = useState(0);
    const [localError, setLocalError] = useState('');

    const handleOpenSession = async (e) => {
        e.preventDefault();
        setLocalError('');
        
        if (openingFloat < 0) {
            setLocalError("Opening float cannot be negative.");
            return;
        }

        const res = await openSession(openingFloat);
        if (!res.success) {
            setLocalError(res.error || "An error occurred while opening the session.");
        }
    };

    return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', padding: '2rem' }}>
            <div style={{ width: '100%', maxWidth: '450px' }}>
                <GlassCard>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: '1.5rem' }}>
                        <div style={{ background: 'rgba(6, 182, 212, 0.1)', padding: '1rem', borderRadius: '50%', marginBottom: '1rem' }}>
                            <DollarSign size={32} style={{ color: '#06b6d4' }} />
                        </div>
                        <h2 style={{ color: '#f8fafc', fontSize: '1.5rem', fontWeight: 600, margin: '0 0 0.5rem 0' }}>Open Cashier Session</h2>
                        <p style={{ color: '#94a3b8', fontSize: '0.875rem', margin: 0 }}>Start your daily shift to process payments.</p>
                    </div>
                    
                    { (error || localError) && (
                        <div style={{ padding: '0.75rem 1rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '0.5rem', color: '#ef4444', display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.5rem' }}>
                            <AlertCircle size={18} />
                            <span style={{ fontSize: '0.875rem' }}>{localError || error}</span>
                        </div>
                    )}
                    
                    <form onSubmit={handleOpenSession}>
                        <div style={{ marginBottom: '1.5rem' }}>
                            <label style={{ display: 'block', color: '#cbd5e1', fontSize: '0.875rem', fontWeight: 500, marginBottom: '0.5rem' }}>Opening Float (Cash in Drawer)</label>
                            <div style={{ position: 'relative' }}>
                                <div style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#64748b', fontWeight: 600 }}>GH₵</div>
                                <input 
                                    type="number" 
                                    min="0" 
                                    step="0.01"
                                    className="premium-input" 
                                    style={{ width: '100%', paddingLeft: '3.5rem', fontSize: '1.25rem', fontFamily: 'monospace', fontWeight: 600, color: '#f8fafc', background: 'rgba(15, 23, 42, 0.5)', border: '1px solid rgba(255, 255, 255, 0.1)', borderRadius: '0.5rem', height: '3.5rem' }}
                                    value={openingFloat}
                                    onChange={(e) => setOpeningFloat(e.target.value)}
                                    disabled={isLoading}
                                    required
                                />
                            </div>
                            <span style={{ color: '#64748b', fontSize: '0.75rem', marginTop: '0.5rem', display: 'block' }}>The amount of cash you have before taking any payments.</span>
                        </div>
                        
                        <PremiumButton 
                            type="submit" 
                            variant="primary"
                            style={{ width: '100%', justifyContent: 'center', padding: '0.875rem' }}
                            disabled={isLoading}
                            loading={isLoading}
                        >
                            {!isLoading && <LogIn size={18} style={{ marginRight: '0.5rem' }} />}
                            {isLoading ? 'Opening Session...' : 'Start Shift'}
                        </PremiumButton>
                    </form>
                </GlassCard>
            </div>
        </div>
    );
};

export default OpenSession;
