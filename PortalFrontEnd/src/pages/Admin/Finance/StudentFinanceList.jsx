import React, { useEffect, useState, useCallback } from 'react';
import { 
  Search, 
  Filter, 
  AlertTriangle, 
  User, 
  RefreshCw, 
  Eye, 
  ShieldAlert,
  TrendingDown,
  Wallet
} from 'lucide-react';
import GlassCard from '../../../components/Common/GlassCard';
import PremiumButton from '../../../components/Common/PremiumButton';
import PersonDetailDrawer from '../../../components/Admin/PersonDetailDrawer';
import NeedHelpPanel from './components/NeedHelpPanel';
import { useTitle } from '../../../hooks/useTitle';
import useDragScroll from '../../../hooks/useDragScroll';
import { apiGet } from '../../../api/auth/client';
import '../AdminCommon.css';
import StudentCharges from './StudentCharges';


export default function StudentFinanceList() {
  useTitle('Student Ledgers');

  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [setupStatus, setSetupStatus] = useState(null);
  const [activeTab, setActiveTab] = useState('BALANCES');

  // Filters & Controls
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [holdFilter, setHoldFilter] = useState('ALL');

  // Selected Student for Drawer
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  // Drag-to-scroll hook
  const [scrollRef, isDragging, hadDrag] = useDragScroll();

  const fetchProfiles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let query = '/finance/student-profiles/';
      const params = new URLSearchParams();
      if (searchTerm) params.append('search', searchTerm);
      if (statusFilter !== 'ALL') params.append('account_status', statusFilter);
      if (holdFilter !== 'ALL') params.append('financial_hold', holdFilter === 'HOLD');

      const queryString = params.toString();
      if (queryString) query += `?${queryString}`;

      const [profilesRes, setupRes] = await Promise.all([
          apiGet(query),
          apiGet('/finance/setup-status/').catch(() => null)
      ]);

      const data = profilesRes?.results || (Array.isArray(profilesRes) ? profilesRes : []);
      setProfiles(data);
      if (setupRes) {
          setSetupStatus(setupRes);
      }
    } catch (err) {
      console.error('Failed to fetch student financial profiles:', err);
      setError(err.message || 'Failed to load student financial profiles.');
    } finally {
      setLoading(false);
    }
  }, [searchTerm, statusFilter, holdFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchProfiles();
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchProfiles]);

  const handleViewLedger = async (profile) => {
    setDrawerLoading(true);
    try {
      if (profile.student_uuid) {
        // Fetch full student profile object from admin API for complete drawer hydration
        const studentData = await apiGet(`/admin/students/profiles/${profile.student_uuid}/`);
        setSelectedPerson(studentData);
      } else {
        // Fallback hydration if UUID is missing
        setSelectedPerson({
          id: profile.student_id,
          uuid: profile.student_uuid,
          student_uuid: profile.student_uuid,
          admission_number: profile.admission_number,
          user_full_name: profile.student_name,
          form_name: profile.form_name
        });
      }
    } catch (err) {
      console.warn('Could not fetch full student details, falling back to minimal payload:', err);
      setSelectedPerson({
        id: profile.student_id,
        uuid: profile.student_uuid,
        student_uuid: profile.student_uuid,
        admission_number: profile.admission_number,
        user_full_name: profile.student_name,
        form_name: profile.form_name
      });
    } finally {
      setDrawerLoading(false);
    }
  };

  const formatCurrency = (val) => {
    const num = parseFloat(val || 0);
    return new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS' }).format(num);
  };

  // KPI Computations
  const totalOutstanding = profiles.reduce((acc, p) => acc + parseFloat(p.outstanding_balance || 0), 0);
  const totalCredit = profiles.reduce((acc, p) => acc + parseFloat(p.credit_balance || 0), 0);
  const holdCount = profiles.filter(p => p.financial_hold).length;

  return (
    <div className="container-premium">
      <NeedHelpPanel 
        purpose="Manage student fees and payments."
        commonTasks={[
            'Create bills',
            'Record payments',
            'Print receipts',
            'View balances'
        ]}
        helpfulTip="Always confirm payment details before printing a receipt."
      />

      <div className="admin-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="admin-title">Student Ledgers</h1>
          <p className="admin-subtitle">Monitor institutional account balances, debts, and ledger statements.</p>
        </div>
        <PremiumButton variant="secondary" size="sm" onClick={fetchProfiles} loading={loading}>
          <RefreshCw size={14} style={{ marginRight: '0.4rem' }} />
          Refresh Directory
        </PremiumButton>
      </div>
      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', borderBottom: '1px solid rgba(255, 255, 255, 0.1)', paddingBottom: '0.5rem' }}>
        <button
          onClick={() => setActiveTab('BALANCES')}
          style={{
            background: activeTab === 'BALANCES' ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
            color: activeTab === 'BALANCES' ? '#fff' : 'rgba(255, 255, 255, 0.6)',
            border: 'none',
            padding: '0.5rem 1rem',
            borderRadius: '0.5rem',
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'all 0.2s ease',
            fontSize: '0.85rem'
          }}
        >
          Balances & Accounts
        </button>
        <button
          onClick={() => setActiveTab('CHARGES')}
          style={{
            background: activeTab === 'CHARGES' ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
            color: activeTab === 'CHARGES' ? '#fff' : 'rgba(255, 255, 255, 0.6)',
            border: 'none',
            padding: '0.5rem 1rem',
            borderRadius: '0.5rem',
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'all 0.2s ease',
            fontSize: '0.85rem'
          }}
        >
          Itemized Invoices
        </button>
      </div>


      {activeTab === 'BALANCES' && (
        <>
      {/* Intelligent Assistance Card */}
      {setupStatus && !setupStatus.has_fee_structure && (
        <div style={{
            padding: '1.25rem 1.5rem',
            background: 'linear-gradient(to right, rgba(0, 210, 255, 0.1), rgba(0, 210, 255, 0.02))',
            borderLeft: '4px solid #00d2ff',
            borderRadius: '0.75rem',
            marginBottom: '1.5rem',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '1rem'
        }}>
            <AlertTriangle size={24} style={{ color: '#00d2ff', marginTop: '0.1rem' }} />
            <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#fff', margin: '0 0 0.25rem 0' }}>
                    You have not created any fee structures yet.
                </h3>
                <p style={{ fontSize: '0.85rem', color: '#94a3b8', margin: 0, lineHeight: 1.5 }}>
                    Students cannot be billed until fee structures are created. Head over to the Fee Structures module to set up your termly charges.
                </p>
            </div>
        </div>
      )}

      {/* KPI Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '1rem',
        marginBottom: '1.5rem'
      }}>
        <GlassCard>
          <div style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ width: '2.5rem', height: '2.5rem', borderRadius: '0.5rem', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <TrendingDown size={20} />
            </div>
            <div>
              <span style={{ fontSize: '0.75rem', color: 'rgba(255, 255, 255, 0.6)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Arrears (Debt)</span>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#ef4444', margin: '0.2rem 0 0 0' }}>{formatCurrency(totalOutstanding)}</h3>
            </div>
          </div>
        </GlassCard>

        <GlassCard>
          <div style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ width: '2.5rem', height: '2.5rem', borderRadius: '0.5rem', background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Wallet size={20} />
            </div>
            <div>
              <span style={{ fontSize: '0.75rem', color: 'rgba(255, 255, 255, 0.6)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Overpaid (Credit)</span>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#22c55e', margin: '0.2rem 0 0 0' }}>{formatCurrency(totalCredit)}</h3>
            </div>
          </div>
        </GlassCard>

        <GlassCard>
          <div style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ width: '2.5rem', height: '2.5rem', borderRadius: '0.5rem', background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ShieldAlert size={20} />
            </div>
            <div>
              <span style={{ fontSize: '0.75rem', color: 'rgba(255, 255, 255, 0.6)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Financial Holds</span>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#f59e0b', margin: '0.2rem 0 0 0' }}>{holdCount} Students</h3>
            </div>
          </div>
        </GlassCard>

        <GlassCard>
          <div style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ width: '2.5rem', height: '2.5rem', borderRadius: '0.5rem', background: 'rgba(96, 165, 250, 0.15)', color: '#60a5fa', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <User size={20} />
            </div>
            <div>
              <span style={{ fontSize: '0.75rem', color: 'rgba(255, 255, 255, 0.6)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Active Accounts</span>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#fff', margin: '0.2rem 0 0 0' }}>{profiles.length}</h3>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* Main Table Container */}
      <GlassCard>
        {/* Controls Toolbar */}
        <div style={{
          padding: '1rem 1.25rem',
          display: 'flex',
          justify: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
        }}>
          <div style={{ position: 'relative', minWidth: '260px', flex: '1', maxWidth: '400px' }}>
            <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
            <input
              type="text"
              placeholder="Search by student name or admission #..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="premium-input-sm"
              style={{ paddingLeft: '2.25rem', width: '100%' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Filter size={14} style={{ opacity: 0.5 }} />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="premium-input-sm"
              >
                <option value="ALL">All Account Statuses</option>
                <option value="ACTIVE">Active Standing</option>
                <option value="ON_HOLD">On Hold</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>

            <select
              value={holdFilter}
              onChange={(e) => setHoldFilter(e.target.value)}
              className="premium-input-sm"
            >
              <option value="ALL">All Restrictions</option>
              <option value="HOLD">Has Financial Hold</option>
              <option value="CLEAR">No Financial Hold</option>
            </select>
          </div>
        </div>

        {error && (
          <div style={{ padding: '1rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderBottom: '1px solid rgba(239, 68, 68, 0.2)', fontSize: '0.875rem' }}>
            {error}
          </div>
        )}

        {/* Table View */}
        <div ref={scrollRef} className={`premium-table-scroll${isDragging ? ' is-dragging' : ''}`}>
          <table className="premium-table" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Student</th>
                <th>Account #</th>
                <th>Form / Class</th>
                <th>Outstanding Balance</th>
                <th>Credit Balance</th>
                <th>Standing</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && profiles.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '3rem', opacity: 0.5 }}>
                    Loading financial profiles...
                  </td>
                </tr>
              ) : profiles.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '3rem', opacity: 0.5 }}>
                    No student financial records found.
                  </td>
                </tr>
              ) : (
                profiles.map((p) => {
                  const debt = parseFloat(p.outstanding_balance || 0);
                  const credit = parseFloat(p.credit_balance || 0);
                  return (
                    <tr key={p.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <div style={{
                            width: '2rem',
                            height: '2rem',
                            borderRadius: '50%',
                            background: 'rgba(255, 255, 255, 0.1)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 600,
                            fontSize: '0.85rem'
                          }}>
                            {p.student_name ? p.student_name.charAt(0).toUpperCase() : 'S'}
                          </div>
                          <div>
                            <div style={{ fontWeight: 600, color: '#fff' }}>{p.student_name}</div>
                            <div style={{ fontSize: '0.75rem', opacity: 0.5 }}>Adm: {p.admission_number}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span style={{ fontFamily: 'monospace', fontSize: '0.85rem', opacity: 0.8 }}>{p.account_number}</span>
                      </td>
                      <td style={{ opacity: 0.8 }}>{p.form_name}</td>
                      <td>
                        <span style={{
                          fontWeight: 600,
                          color: debt > 0 ? '#ef4444' : 'rgba(255, 255, 255, 0.7)'
                        }}>
                          {formatCurrency(debt)} {debt > 0 && <span style={{ fontSize: '0.7rem', opacity: 0.7 }}>(Dr)</span>}
                        </span>
                      </td>
                      <td>
                        <span style={{
                          fontWeight: 600,
                          color: credit > 0 ? '#22c55e' : 'rgba(255, 255, 255, 0.7)'
                        }}>
                          {formatCurrency(credit)} {credit > 0 && <span style={{ fontSize: '0.7rem', opacity: 0.7 }}>(Cr)</span>}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{
                            padding: '0.2rem 0.5rem',
                            borderRadius: '999px',
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            background: p.account_status === 'ACTIVE' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                            color: p.account_status === 'ACTIVE' ? '#22c55e' : '#f59e0b',
                            textTransform: 'uppercase'
                          }}>
                            {p.account_status}
                          </span>
                          {p.financial_hold && (
                            <span style={{
                              padding: '0.2rem 0.5rem',
                              borderRadius: '999px',
                              fontSize: '0.7rem',
                              fontWeight: 600,
                              background: 'rgba(239, 68, 68, 0.2)',
                              color: '#ef4444',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.2rem'
                            }}>
                              <ShieldAlert size={10} /> Hold
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <PremiumButton
                          variant="secondary"
                          size="xs"
                          onClick={(e) => {
                            if (hadDrag) {
                                e.preventDefault();
                                e.stopPropagation();
                                return;
                            }
                            handleViewLedger(p);
                          }}
                          loading={drawerLoading}
                        >
                          <Eye size={12} style={{ marginRight: '0.3rem' }} />
                          View Ledger
                        </PremiumButton>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </GlassCard>

      {/* Slide-over PersonDetailDrawer */}
      {selectedPerson && (
        <PersonDetailDrawer
          person={selectedPerson}
          role="STUDENT"
          initialView="finance"
          onClose={() => setSelectedPerson(null)}
          onUpdateSuccess={fetchProfiles}
        />
      )}
      </>
      )}
      
      {activeTab === 'CHARGES' && (
        <StudentCharges isEmbedded={true} />
      )}
    </div>
  );
}
