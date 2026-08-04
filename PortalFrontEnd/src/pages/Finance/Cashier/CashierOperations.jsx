import React, { useEffect, useState } from 'react';
import useCashierStore from '../../../store/cashierStore';
import OpenSession from './OpenSession';
import ActiveSessionDashboard from './ActiveSessionDashboard';
import CloseSession from './CloseSession';
import AllActiveSessions from './AllActiveSessions';
import SessionHistory from './SessionHistory';
import { Wallet, Users, History } from 'lucide-react';

const CashierOperations = () => {
    const { fetchActiveSession, isLoading, activeSession } = useCashierStore();
    const [activeTab, setActiveTab] = useState('my-shift'); // 'my-shift', 'all-active', 'history'
    const [view, setView] = useState('default'); // 'default', 'close'

    useEffect(() => {
        fetchActiveSession();
    }, [fetchActiveSession]);

    // Handle initial loading state
    if (isLoading && !activeSession && view === 'default') {
        return (
            <div className="u-flex u-h-full u-items-center u-justify-center">
                <div className="u-animate-spin u-rounded-full u-h-12 u-w-12 u-border-b-2 u-border-cyan-500"></div>
            </div>
        );
    }

    const renderTabContent = () => {
        if (activeTab === 'all-active') {
            return <AllActiveSessions />;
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
        <div className="u-flex u-flex-col u-h-full u-bg-slate-900">
            {/* Header / Tabs Navigation */}
            <div className="u-bg-slate-800 u-border-b u-border-slate-700 u-px-6 u-pt-4">
                <div className="u-flex u-gap-6">
                    <button 
                        className={`u-pb-3 u-flex u-items-center u-gap-2 u-text-sm u-font-medium u-transition-colors u-border-b-2 ${
                            activeTab === 'my-shift' 
                            ? 'u-border-cyan-400 u-text-cyan-400' 
                            : 'u-border-transparent u-text-slate-400 hover:u-text-slate-200'
                        }`}
                        onClick={() => setActiveTab('my-shift')}
                    >
                        <Wallet size={18} /> My Shift
                    </button>
                    <button 
                        className={`u-pb-3 u-flex u-items-center u-gap-2 u-text-sm u-font-medium u-transition-colors u-border-b-2 ${
                            activeTab === 'all-active' 
                            ? 'u-border-cyan-400 u-text-cyan-400' 
                            : 'u-border-transparent u-text-slate-400 hover:u-text-slate-200'
                        }`}
                        onClick={() => setActiveTab('all-active')}
                    >
                        <Users size={18} /> All Active Sessions
                    </button>
                    <button 
                        className={`u-pb-3 u-flex u-items-center u-gap-2 u-text-sm u-font-medium u-transition-colors u-border-b-2 ${
                            activeTab === 'history' 
                            ? 'u-border-cyan-400 u-text-cyan-400' 
                            : 'u-border-transparent u-text-slate-400 hover:u-text-slate-200'
                        }`}
                        onClick={() => setActiveTab('history')}
                    >
                        <History size={18} /> History
                    </button>
                </div>
            </div>

            {/* Tab Content */}
            <div className="u-flex-1 u-overflow-y-auto">
                {renderTabContent()}
            </div>
        </div>
    );
};

export default CashierOperations;
