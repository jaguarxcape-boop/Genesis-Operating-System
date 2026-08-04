import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../../../store/authStore';
import { apiGet } from '../../../../api/auth/client';
import { PATHS } from '../../../../routes/paths';
import { motion } from 'framer-motion';
import { 
    CheckCircle2, 
    Circle, 
    Building2, 
    Wallet, 
    Receipt, 
    Users,
    ChevronRight,
    Trophy,
    ChevronDown,
    ChevronUp
} from 'lucide-react';

const FinanceSetupWidget = () => {
    const { accessToken: token } = useAuthStore();
    const [status, setStatus] = useState(null);
    const [isCollapsed, setIsCollapsed] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchStatus = async () => {
            try {
                const res = await apiGet('/finance/setup-status/');
                setStatus(res);
                // Auto-collapse if complete
                if (res?.completion_percentage === 100) {
                    setIsCollapsed(true);
                }
            } catch (err) {
                console.error("Failed to load setup status:", err);
            } finally {
                setLoading(false);
            }
        };
        fetchStatus();
    }, [token]);

    if (loading || !status) return null;

    const isComplete = status.completion_percentage === 100;

    let tasks = [
        {
            id: 2,
            title: 'Bank / Mobile Money Account',
            description: 'Add the school\'s bank or mobile money account for receiving fees.',
            completed: status.has_bank_accounts,
            path: PATHS.ADMIN.FINANCE_CASH_ACCOUNTS,
            icon: Wallet
        },
        {
            id: 3,
            title: 'School Fee Structure',
            description: 'Set up the termly school fees and itemized charges.',
            completed: status.has_fee_structure,
            path: PATHS.ADMIN.FINANCE_FEE_STRUCTURES,
            icon: Receipt
        },
        {
            id: 4,
            title: 'Payroll Setup',
            description: 'Configure staff payroll periods and structures.',
            completed: status.has_payroll_periods,
            path: PATHS.ADMIN.FINANCE_PAYROLL_DASHBOARD,
            icon: Users
        }
    ];

    if (status.is_advanced_finance_enabled) {
        tasks.unshift({
            id: 1,
            title: 'Chart of Accounts',
            description: 'Set up your double-entry accounting ledger.',
            completed: status.has_chart_of_accounts,
            path: PATHS.ADMIN.FINANCE_ACCOUNTING_COA,
            icon: Building2
        });
    }

    return (
        <div className="finance-setup-widget">
            {/* Header */}
            <div 
                className="finance-setup-header"
                onClick={() => setIsCollapsed(!isCollapsed)}
            >
                <div className="finance-setup-title-group">
                    <div className={`finance-setup-icon ${isComplete ? 'is-complete' : ''}`}>
                        {isComplete ? <Trophy size={24} /> : <Building2 size={24} />}
                    </div>
                    <div className="finance-setup-title-text">
                        <h2>
                            {isComplete ? 'Finance Setup Complete!' : 'Finance Getting Started'}
                        </h2>
                        <p>
                            {isComplete 
                                ? 'Your core financial architecture is ready.' 
                                : 'Complete these steps to set up your ERP.'}
                        </p>
                    </div>
                </div>
                
                <div className="finance-setup-progress-group">
                    <div className="finance-setup-progress-bar-container">
                        <span className="finance-setup-progress-text">
                            {status.completion_percentage}% Completed
                        </span>
                        <div className="finance-setup-progress-track">
                            <motion.div 
                                initial={{ width: 0 }}
                                animate={{ width: `${status.completion_percentage}%` }}
                                transition={{ duration: 1, ease: "easeOut" }}
                                className={`finance-setup-progress-fill ${isComplete ? 'is-complete' : ''}`}
                            />
                        </div>
                    </div>
                    {isCollapsed ? (
                        <ChevronDown size={20} className="finance-setup-chevron" />
                    ) : (
                        <ChevronUp size={20} className="finance-setup-chevron" />
                    )}
                </div>
            </div>

            {/* Task List (Expandable) */}
            <motion.div 
                initial={false}
                animate={{ height: isCollapsed ? 0 : 'auto', opacity: isCollapsed ? 0 : 1 }}
                className="overflow-hidden"
            >
                <div className="finance-setup-task-list">
                    {tasks.map((task) => (
                        <Link 
                            key={task.id}
                            to={task.path}
                            className={`finance-setup-task-card ${task.completed ? 'is-complete' : ''}`}
                        >
                            {/* Icon & Status */}
                            <div className={`finance-setup-task-icon-status ${task.completed ? 'is-complete' : ''}`}>
                                {task.completed ? (
                                    <motion.div
                                        initial={{ scale: 0 }}
                                        animate={{ scale: 1 }}
                                    >
                                        <CheckCircle2 size={24} />
                                    </motion.div>
                                ) : (
                                    <Circle size={24} />
                                )}
                            </div>

                            {/* Text */}
                            <div className="finance-setup-task-content">
                                <h3>{task.title}</h3>
                                <p>{task.description}</p>
                            </div>

                            {/* Arrow */}
                            <ChevronRight size={20} className={`finance-setup-task-arrow ${task.completed ? 'is-complete' : ''}`} />
                        </Link>
                    ))}
                </div>
            </motion.div>
        </div>
    );
};

export default FinanceSetupWidget;
