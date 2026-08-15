import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Users, BookOpen, FileText, CreditCard, Clock, AlertTriangle, 
  PieChart, ArrowRight, DollarSign, Settings, Bell, Search, History,
  Home, Activity, User, PlusCircle, MoreHorizontal
} from 'lucide-react';
import { useAuth } from '../../../../hooks/useAuth';
import { hasRoutePermission } from '../../../../routes/routeManifest';
import { PATHS } from '../../../../routes/paths';
import './MobileFinanceDashboard.css';

// Duplicate definition for mobile to keep components decoupled for now
const ALL_DASHBOARD_ITEMS = [
  { title: 'Finance Settings', path: PATHS.ADMIN.FINANCE_SETTINGS, icon: Settings, permission: 'finance.manage_finance_settings', phase: 'setup' },
  { title: 'Fee Categories', path: PATHS.ADMIN.FINANCE_FEE_CATEGORIES, icon: BookOpen, permission: 'finance.manage_billing', phase: 'setup' },
  { title: 'Fee Structures', path: PATHS.ADMIN.FINANCE_FEE_STRUCTURES, icon: FileText, permission: 'finance.manage_billing', phase: 'billing' },
  { title: 'Student Charges', path: PATHS.ADMIN.FINANCE_CHARGES, icon: CreditCard, permission: 'finance.manage_billing', phase: 'billing' },
  { title: 'Adjustments', path: PATHS.ADMIN.FINANCE_ADJUSTMENTS, icon: AlertTriangle, permission: 'finance.manage_student_accounts', phase: 'billing' },
  { title: 'Cashier Sessions', path: PATHS.ADMIN.FINANCE_CASHIER, icon: Clock, permission: 'finance.manage_collections', phase: 'daily' },
  { title: 'Payment Ledger', path: PATHS.ADMIN.FINANCE_PAYMENTS, icon: DollarSign, permission: 'finance.manage_collections', phase: 'daily' },
  { title: 'Receipts', path: PATHS.ADMIN.FINANCE_RECEIPTS, icon: FileText, permission: 'finance.view_student_accounts', phase: 'daily' },
  { title: 'Student Accounts', path: PATHS.ADMIN.FINANCE_STUDENT, icon: Users, permission: 'finance.view_student_accounts', phase: 'monitoring' },
  { title: 'Settle Disputes', path: PATHS.ADMIN.DISPUTES, icon: History, permission: 'finance.manage_disputes', phase: 'monitoring' },
  { title: 'Finance Reports', path: PATHS.ADMIN.FINANCE_REPORTS, icon: PieChart, permission: 'finance.view_reports', phase: 'monitoring' },
];

export default function MobileFinanceDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('home');

  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser;

  const hasPerm = (perm) => {
    if (isSuperOrAdmin) return true;
    if (Array.isArray(perm)) return perm.some(p => hasRoutePermission(user, p));
    return hasRoutePermission(user, perm);
  };

  const permittedItems = ALL_DASHBOARD_ITEMS.filter(item => hasPerm(item.permission));

  // Categorize for UI
  const quickActions = permittedItems.filter(i => ['daily', 'billing'].includes(i.phase)).slice(0, 4);
  const allServices = permittedItems;

  return (
    <div className="mobile-finance-container">
      {/* BANKING APP HEADER */}
      <div className="mobile-finance-header">
        <div className="header-top">
          <div className="profile-badge">
            <div className="avatar">
              <User size={18} />
            </div>
            <span>Hi, {user?.first_name || 'Admin'}</span>
          </div>
          <div className="header-actions">
            <button className="icon-btn"><Search size={20} /></button>
            <button className="icon-btn"><Bell size={20} /></button>
          </div>
        </div>

        <div className="balance-section">
          <p className="balance-label">Total Collections (Today)</p>
          <div className="balance-amount">
            <span className="currency">GH₵</span>
            <h2>0.00</h2>
          </div>
          <div className="balance-status">
            <span className="status-pill open">Till Open</span>
          </div>
        </div>
      </div>

      {/* QUICK ACTIONS ROW */}
      <div className="quick-actions-scroll">
        <div className="quick-actions-row">
          {quickActions.map((item, idx) => (
            <div key={idx} className="quick-action-item" onClick={() => navigate(item.path)}>
              <div className="action-circle">
                <item.icon size={22} />
              </div>
              <span className="action-label">{item.title}</span>
            </div>
          ))}
          <div className="quick-action-item" onClick={() => setActiveTab('services')}>
            <div className="action-circle more-circle">
              <MoreHorizontal size={22} />
            </div>
            <span className="action-label">More</span>
          </div>
        </div>
      </div>

      {/* MAIN CONTENT AREA */}
      <div className="mobile-finance-body">
        {activeTab === 'home' ? (
          <>
            <div className="section-title">
              <h3>Recent Activity</h3>
              <Link to={PATHS.ADMIN.FINANCE_PAYMENTS} className="see-all">See All</Link>
            </div>
            
            <div className="activity-list">
              <div className="empty-activity">
                <History size={32} />
                <p>No recent transactions today.</p>
                <button className="primary-btn-sm" onClick={() => navigate(PATHS.ADMIN.FINANCE_CASHIER)}>
                  Open Cashier
                </button>
              </div>
            </div>

            <div className="section-title mt-4">
              <h3>Financial Alerts</h3>
            </div>
            <div className="alerts-card">
              <div className="alert-item">
                <div className="alert-icon"><AlertTriangle size={16} /></div>
                <div className="alert-text">
                  <h4>Pending Adjustments</h4>
                  <p>2 scholarship applications require review</p>
                </div>
                <ChevronRight size={16} className="chevron" />
              </div>
            </div>
          </>
        ) : (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="services-view"
          >
            <div className="section-title">
              <h3>All Finance Modules</h3>
            </div>
            
            <div className="services-grid">
              {allServices.map((item, idx) => (
                <div key={idx} className="service-card" onClick={() => navigate(item.path)}>
                  <div className="service-icon"><item.icon size={20} /></div>
                  <div className="service-info">
                    <h4>{item.title}</h4>
                    <span className="phase-badge">{item.phase}</span>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
