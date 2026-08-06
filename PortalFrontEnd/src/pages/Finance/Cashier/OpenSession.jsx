import React, { useState } from 'react';
import useCashierStore from '../../../store/cashierStore';
import { DollarSign, LogIn, AlertCircle } from 'lucide-react';
import './CashierStyles.css';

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
        <div className="cashier-centered animate-fade-in">
            <div className="cashier-centered-content">
                <div className="cashier-card">
                    <div className="cashier-header">
                        <div className="cashier-icon-box-lg icon-box-primary">
                            <DollarSign size={36} />
                        </div>
                        <h2>Open Cashier Session</h2>
                        <p className="cashier-header-title">Start your daily shift to process payments.</p>
                    </div>
                    
                    { (error || localError) && (
                        <div className="cashier-alert-error animate-fade-in">
                            <AlertCircle size={18} />
                            <span>{localError || error}</span>
                        </div>
                    )}
                    
                    <form className="cashier-form" onSubmit={handleOpenSession}>
                        <div className="cashier-form-group">
                            <label>Opening Float (Cash in Drawer)</label>
                            <div className="cashier-input-wrapper">
                                <div className="cashier-currency-symbol">GH₵</div>
                                <input 
                                    type="number" 
                                    min="0" 
                                    step="0.01"
                                    className="genesis-input cashier-money-input" 
                                    value={openingFloat}
                                    onChange={(e) => setOpeningFloat(e.target.value)}
                                    disabled={isLoading}
                                    required
                                />
                            </div>
                            <span className="cashier-help-text">
                                The amount of physical cash you have before taking any payments.
                            </span>
                        </div>
                        
                        <button 
                            type="submit" 
                            className={`cashier-btn-primary ${!isLoading ? 'animate-pulse-glow' : ''}`}
                            disabled={isLoading}
                        >
                            {!isLoading && <LogIn size={20} />}
                            {isLoading ? 'Opening Session...' : 'Start Shift'}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default OpenSession;
