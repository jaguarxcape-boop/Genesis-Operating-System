import React, { useEffect, useState } from 'react';
import GlassCard from '../../../components/Common/GlassCard';
import PremiumButton from '../../../components/Common/PremiumButton';
import GenesisLoader from '../../../components/Common/GenesisLoader';
import { useTitle } from '../../../hooks/useTitle';
import useDragScroll from '../../../hooks/useDragScroll';
import { apiGet } from '../../../api/auth/client';
import { 
  AlertCircle, 
  Search, 
  Filter, 
  RefreshCw, 
  DollarSign, 
  CheckCircle2, 
  Clock, 
  UserCircle,
  FileText
} from 'lucide-react';
import '../AdminCommon.css';

export default function StudentCharges({ isEmbedded = false }) {
  useTitle('Student Charges');

  const [charges, setCharges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('ALL');

  // Drag-to-scroll hook
  const [scrollRef, isDragging] = useDragScroll();

  const fetchCharges = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);

    try {
      let url = '/finance/student-charges/';
      const params = new URLSearchParams();
      if (selectedStatus !== 'ALL') {
        params.append('status', selectedStatus);
      }
      if (searchQuery.trim()) {
        params.append('search', searchQuery.trim());
      }
      if (params.toString()) {
        url += `?${params.toString()}`;
      }

      const res = await apiGet(url);
      setCharges(Array.isArray(res) ? res : res.results || []);
    } catch (err) {
      console.error('Error loading student charges:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCharges();
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, selectedStatus]);

  const formatCurrency = (val) => {
    const num = parseFloat(val || 0);
    return new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS' }).format(num);
  };

  // Metrics
  const totalChargeCount = charges.length;
  const totalBilledAmount = charges.reduce((acc, c) => acc + parseFloat(c.amount || 0), 0);
  const totalPaidAmount = charges.reduce((acc, c) => acc + parseFloat(c.paid_amount || 0), 0);
  const pendingCount = charges.filter(c => c.status === 'PENDING' || c.status === 'PARTIALLY_PAID').length;

  const getStatusBadge = (status) => {
    switch (status) {
      case 'PAID':
        return <span style={{ background: 'rgba(52, 211, 153, 0.1)', color: '#34d399', border: '1px solid rgba(52, 211, 153, 0.2)', padding: '0.25rem 0.6rem', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}><CheckCircle2 size={12} /> Paid</span>;
      case 'PARTIALLY_PAID':
        return <span style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#fbbf24', border: '1px solid rgba(245, 158, 11, 0.2)', padding: '0.25rem 0.6rem', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}><Clock size={12} /> Partial</span>;
      case 'CANCELLED':
        return <span style={{ background: 'transparent', color: 'rgba(255, 255, 255, 0.5)', border: '1px solid rgba(255, 255, 255, 0.15)', padding: '0.25rem 0.6rem', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>Cancelled</span>;
      default:
        return <span style={{ background: 'transparent', color: '#f87171', border: '1px solid rgba(239, 68, 68, 0.25)', padding: '0.25rem 0.6rem', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}><AlertCircle size={12} /> Pending</span>;
    }
  };

  return (
    <div className={isEmbedded ? "" : "admin-container"}>
      {/* Header */}
      {!isEmbedded && (
        <div className="admin-header">
          <div>
            <h1 className="admin-title">Student Charges</h1>
            <p className="admin-subtitle">Inspect individual student billing records, status standing, and balances due.</p>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <PremiumButton
              variant="secondary"
              onClick={() => fetchCharges(true)}
              loading={refreshing}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
            >
              <RefreshCw size={16} className={refreshing ? 'spin-animation' : ''} /> Refresh Ledger
            </PremiumButton>
          </div>
        </div>
      )}
      
      {isEmbedded && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1.25rem' }}>
          <PremiumButton
            variant="secondary"
            size="sm"
            onClick={() => fetchCharges(true)}
            loading={refreshing}
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <RefreshCw size={14} className={refreshing ? 'spin-animation' : ''} /> Refresh Ledger
          </PremiumButton>
        </div>
      )}

      {/* Metrics Summary Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
        <div className="finance-minimalist-card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'rgba(255, 255, 255, 0.6)' }}>Total Charges</div>
              <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#e0e0e0', marginTop: '0.2rem' }}>{totalChargeCount}</div>
            </div>
            <div style={{ width: '42px', height: '42px', borderRadius: '0.75rem', background: 'rgba(255, 255, 255, 0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8' }}>
              <FileText size={22} />
            </div>
          </div>
        </div>

        <div className="finance-minimalist-card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'rgba(255, 255, 255, 0.6)' }}>Total Billed</div>
              <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#e0e0e0', marginTop: '0.2rem' }}>{formatCurrency(totalBilledAmount)}</div>
            </div>
            <div style={{ width: '42px', height: '42px', borderRadius: '0.75rem', background: 'rgba(255, 255, 255, 0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#34d399' }}>
              <DollarSign size={22} />
            </div>
          </div>
        </div>

        <div className="finance-minimalist-card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'rgba(255, 255, 255, 0.6)' }}>Total Collected</div>
              <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#e0e0e0', marginTop: '0.2rem' }}>{formatCurrency(totalPaidAmount)}</div>
            </div>
            <div style={{ width: '42px', height: '42px', borderRadius: '0.75rem', background: 'rgba(255, 255, 255, 0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fbbf24' }}>
              <CheckCircle2 size={22} />
            </div>
          </div>
        </div>

        <div className="finance-minimalist-card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'rgba(255, 255, 255, 0.6)' }}>Unsettled Items</div>
              <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#e0e0e0', marginTop: '0.2rem' }}>{pendingCount}</div>
            </div>
            <div style={{ width: '42px', height: '42px', borderRadius: '0.75rem', background: 'rgba(255, 255, 255, 0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f87171' }}>
              <AlertCircle size={22} />
            </div>
          </div>
        </div>
      </div>

      {/* Toolbar: Search and Filter Pills */}
      <div className="finance-minimalist-card" style={{ padding: '1rem 1.25rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ flex: '1 1 300px', position: 'relative' }}>
            <Search size={18} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'rgba(255, 255, 255, 0.4)' }} />
            <input
              type="text"
              placeholder="Search by student name, admission #, or category..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="finance-minimalist-input"
              style={{ paddingLeft: '2.5rem', width: '100%' }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.8rem', color: 'rgba(255, 255, 255, 0.5)', display: 'flex', alignItems: 'center', gap: '0.3rem', marginRight: '0.25rem' }}>
              <Filter size={14} /> Status:
            </span>
            {['ALL', 'PENDING', 'PARTIALLY_PAID', 'PAID', 'CANCELLED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setSelectedStatus(st)}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '2rem',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: '1px solid',
                  transition: 'all 0.2s ease',
                  background: selectedStatus === st ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                  color: selectedStatus === st ? '#fff' : 'rgba(255, 255, 255, 0.5)',
                  borderColor: selectedStatus === st ? 'rgba(255, 255, 255, 0.2)' : 'transparent'
                }}
              >
                {st === 'ALL' ? 'All' : st.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Data Table */}
      <div className="finance-minimalist-card">
        {loading ? (
          <div style={{ padding: '4rem 1rem', textAlign: 'center' }}>
            <GenesisLoader message="Loading student charges..." />
          </div>
        ) : charges.length === 0 ? (
          <div style={{ padding: '4rem 2rem', textAlign: 'center', color: 'rgba(255, 255, 255, 0.5)' }}>
            <AlertCircle size={48} style={{ opacity: 0.3, marginBottom: '1rem', color: '#00d2ff' }} />
            <h3 style={{ fontSize: '1.1rem', color: '#fff', marginBottom: '0.3rem' }}>No Charges Found</h3>
            <p style={{ fontSize: '0.875rem' }}>
              {searchQuery || selectedStatus !== 'ALL'
                ? 'No student charges matched your search or status filter.'
                : 'No student charges have been generated yet. Use Fee Structures to generate student billing.'}
            </p>
          </div>
        ) : (
          <div ref={scrollRef} className={`premium-table-scroll${isDragging ? ' is-dragging' : ''}`}>
            <table className="premium-table">
              <thead>
                <tr>
                  <th>Student & Admission #</th>
                  <th>Class / Form</th>
                  <th>Fee Category</th>
                  <th>Academic Period</th>
                  <th style={{ textAlign: 'right' }}>Total Charge</th>
                  <th style={{ textAlign: 'right' }}>Paid Amount</th>
                  <th style={{ textAlign: 'right' }}>Balance Due</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {charges.map((c) => {
                  const amount = parseFloat(c.amount || 0);
                  const paid = parseFloat(c.paid_amount || 0);
                  const balance = Math.max(0, amount - paid);

                  return (
                    <tr key={c.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'rgba(255, 255, 255, 0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#a1a1aa' }}>
                            <UserCircle size={18} />
                          </div>
                          <div>
                            <div style={{ fontWeight: 600, color: '#fff' }}>{c.student_name}</div>
                            <div style={{ fontSize: '0.75rem', color: 'rgba(255, 255, 255, 0.5)' }}>{c.admission_number || 'N/A'}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span style={{ fontSize: '0.85rem', color: 'rgba(255, 255, 255, 0.8)' }}>
                          {c.class_name || 'General'}
                        </span>
                      </td>
                      <td>
                        <strong style={{ color: '#e0e0e0', fontSize: '0.875rem' }}>{c.fee_category_name}</strong>
                      </td>
                      <td>
                        <span style={{ fontSize: '0.8rem', color: 'rgba(255, 255, 255, 0.7)' }}>{c.academic_period}</span>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600, color: '#fff' }}>
                        {formatCurrency(amount)}
                      </td>
                      <td style={{ textAlign: 'right', color: '#34d399' }}>
                        {formatCurrency(paid)}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: balance > 0 ? '#f87171' : '#34d399' }}>
                        {formatCurrency(balance)}
                      </td>
                      <td>{getStatusBadge(c.status)}</td>
                      <td style={{ fontSize: '0.8rem', color: 'rgba(255, 255, 255, 0.5)' }}>
                        {c.charge_date || 'N/A'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
