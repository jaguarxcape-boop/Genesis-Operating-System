import React, { useEffect, useState } from 'react';
import useCashierStore from '../../../store/cashierStore';
import OpenSession from './OpenSession';
import ActiveSessionDashboard from './ActiveSessionDashboard';
import CloseSession from './CloseSession';
import AllActiveSessions from './AllActiveSessions';
import SessionHistory from './SessionHistory';
import { Wallet, Users, History, Activity } from 'lucide-react';
import './CashierStyles.css';

const CashierOperations = () => {
    const { fetchActiveSession, isLoading, activeSession } = useCashierStore();
    const [activeTab, setActiveTab] = useState('my-shift'); // 'my-shift', 'all-active', 'history'
    const [view, setView] = useState('default'); // 'default', 'close'
    const [isInitializing, setIsInitializing] = useState(true);

    useEffect(() => {
        fetchActiveSession().finally(() => {
            setIsInitializing(false);
        });
    }, []);

    // Handle initial loading state
    if (isInitializing) {
        return (
            <div className="cashier-centered" style={{ background: '#0f172a' }}>
                <div className="cashier-icon-box-lg icon-box-primary animate-pulse-glow" style={{ borderRadius: '50%' }}>
                    <Activity size={32} />
                </div>
            </div>
        );
    }

    const renderTabContent = () => {
        if (activeTab === 'all-active') {
            return <AllActiveSessions onNavigateToClose={() => { setActiveTab('my-shift'); setView('close'); }} />;
        }
        if (activeTab === 'history') {
            return <SessionHistory />;
        }
        
        // 'my-shift' tab content
        if (view === 'close' && activeSession) {
            return <CloseSession onNavigateBack={() => setView('default')} />;
        }

        if (activeSession) {
            return <ActiveSessionDashboard onNavigateToClose={() => setView('close')} />;
        }

        return <OpenSession />;
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: '#0f172a' }}>
            {/* Header / Tabs Navigation */}
            <div className="cashier-nav-header">
                <div className="cashier-nav-title-box">
                    <div className="cashier-icon-box" style={{ width: '40px', height: '40px', background: 'rgba(6, 182, 212, 0.1)', color: '#06b6d4' }}>
                        <Activity size={20} />
                    </div>
                    <h1 className="cashier-nav-title">Cashier Hub</h1>
                </div>
                
                <div className="cashier-segmented-control">
                    <button 
                        className={`cashier-tab-btn ${activeTab === 'my-shift' ? 'active' : ''}`}
                        onClick={() => setActiveTab('my-shift')}
                    >
                        <Wallet size={16} /> My Shift
                    </button>
                    <button 
                        className={`cashier-tab-btn ${activeTab === 'all-active' ? 'active' : ''}`}
                        onClick={() => setActiveTab('all-active')}
                    >
                        <Users size={16} /> All Active
                    </button>
                    <button 
                        className={`cashier-tab-btn ${activeTab === 'history' ? 'active' : ''}`}
                        onClick={() => setActiveTab('history')}
                    >
                        <History size={16} /> History
                    </button>
                </div>
            </div>

            {/* Tab Content */}
            <div style={{ flex: 1, overflowY: 'auto' }}>
                {renderTabContent()}
            </div>
        </div>
    );
};

export default CashierOperations;
