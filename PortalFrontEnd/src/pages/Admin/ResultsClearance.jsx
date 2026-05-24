import React, { useState, useEffect, useMemo } from 'react';
import { apiGet, apiPost } from '../../api/auth/client';
import { 
  ShieldCheck, 
  Search, 
  AlertCircle, 
  CheckCircle2, 
  Loader2,
  Lock,
  Unlock,
  MessageSquare,
  CreditCard,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import PremiumButton from '../../components/Common/PremiumButton';
import useTenantStore from '../../store/tenantStore';
import './AdminCommon.css';
import './ResultsClearance.css';

// Sub-component to prevent parent re-renders on every keystroke
const MessageInput = ({ initialValue, onUpdate }) => {
  const [localValue, setLocalValue] = useState(initialValue || '');

  // Keep in sync if parent value changes externally
  useEffect(() => {
    setLocalValue(initialValue || '');
  }, [initialValue]);

  return (
    <div className="message-input">
      <MessageSquare size={14} />
      <input 
        type="text" 
        placeholder="Add reason/message..."
        value={localValue}
        onChange={(e) => setLocalValue(e.target.value)}
        onBlur={() => {
          if (localValue !== initialValue) {
            onUpdate(localValue);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.target.blur();
          }
        }}
      />
    </div>
  );
};

export default function ResultsClearance() {
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL'); // ALL, BLOCKED, CLEARED
  const [notification, setNotification] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [expandedStudentIds, setExpandedStudentIds] = useState(() => new Set());
  
  // Sorting State
  const [sortKey, setSortKey] = useState('name');
  const [sortOrder, setSortOrder] = useState('asc'); // asc, desc

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  
  const { resultsWithholdingThreshold } = useTenantStore();

  useEffect(() => {
    loadStudents();
  }, []);

  const loadStudents = async () => {
    try {
      setLoading(true);
      const res = await apiGet('/admin/clearance/');
      if (res.students) {
        setStudents(res.students);
      }
    } catch (err) {
      setNotification({ type: 'error', message: 'Failed to load student clearance data.' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleBlock = async (student, newStatus) => {
    setUpdatingId(student.id);
    try {
      const res = await apiPost('/admin/clearance/toggle/', {
        student_id: student.id,
        manual_block: newStatus,
        message: student.withholding_message || ''
      });
      if (res.success) {
        setStudents(prev => prev.map(s => 
          s.id === student.id ? { ...s, manual_block: newStatus } : s
        ));
        setNotification({ 
          type: 'success', 
          message: `Student results ${newStatus ? 'manually withheld' : 'manually released'}.` 
        });
      }
    } catch (err) {
      setNotification({ type: 'error', message: 'Failed to update block status.' });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleUpdateMessage = async (studentId, message) => {
    const student = students.find(s => s.id === studentId);
    try {
      await apiPost('/admin/clearance/toggle/', {
        student_id: studentId,
        manual_block: student.manual_block,
        message: message
      });
      setStudents(prev => prev.map(s => 
        s.id === studentId ? { ...s, withholding_message: message } : s
      ));
    } catch (err) {
      console.error("Failed to update message");
    }
  };

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortOrder('asc');
    }
  };

  const toggleStudentCard = (studentId) => {
    setExpandedStudentIds(prev => {
      const next = new Set(prev);
      if (next.has(studentId)) {
        next.delete(studentId);
      } else {
        next.add(studentId);
      }
      return next;
    });
  };

  const sortedAndFilteredStudents = useMemo(() => {
    let result = students.filter(s => {
      const matchesSearch = s.name.toLowerCase().includes(search.toLowerCase()) || 
                            s.admission_number.toLowerCase().includes(search.toLowerCase());
      
      const isAutoBlocked = s.balance < -resultsWithholdingThreshold;
      const isBlocked = s.manual_block || isAutoBlocked;

      if (filter === 'BLOCKED') return matchesSearch && isBlocked;
      if (filter === 'CLEARED') return matchesSearch && !isBlocked;
      return matchesSearch;
    });

    result.sort((a, b) => {
      let valA = a[sortKey];
      let valB = b[sortKey];

      // Handle specific logic for status-based sorting if needed
      if (sortKey === 'status') {
        const getStatusVal = (s) => (s.manual_block || s.balance < -resultsWithholdingThreshold) ? 1 : 0;
        valA = getStatusVal(a);
        valB = getStatusVal(b);
      }

      if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
      if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [students, search, filter, sortKey, sortOrder, resultsWithholdingThreshold]);

  const paginatedStudents = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedAndFilteredStudents.slice(start, start + pageSize);
  }, [sortedAndFilteredStudents, currentPage]);

  const totalPages = Math.ceil(sortedAndFilteredStudents.length / pageSize);

  useEffect(() => {
    setCurrentPage(1);
    setExpandedStudentIds(new Set());
  }, [search, filter]);

  if (loading) {
    return (
      <div className="admin-loading">
        <Loader2 className="spinner" size={48} />
        <p>Analyzing institutional clearance status...</p>
      </div>
    );
  }

  const SortIcon = ({ column }) => {
    if (sortKey !== column) return <ArrowUpDown size={14} className="sort-icon inactive" />;
    return sortOrder === 'asc' ? <ArrowUp size={14} className="sort-icon active" /> : <ArrowDown size={14} className="sort-icon active" />;
  };

  return (
    <div className="clearance-container">
      {notification && (
        <div className={`notification ${notification.type}`}>
          {notification.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          {notification.message}
        </div>
      )}

      <header className="admin-header-premium">
        <div className="header-info">
          <div className="icon-wrapper">
            <ShieldCheck size={28} />
          </div>
          <div className="text-wrapper">
            <h1>Results Access & Clearance</h1>
            <p>Manage individual results availability based on debt or administrative holds.</p>
          </div>
        </div>
        <div className="header-stats">
          <div className="stat-pill">
            <span className="label">Threshold:</span>
            <span className="value">GH₵{resultsWithholdingThreshold.toFixed(2)}</span>
          </div>
        </div>
      </header>

      <div className="clearance-controls glass">
        <div className="search-box">
          <Search size={20} />
          <input 
            type="text" 
            placeholder="Search name or admission number..." 
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-group">
          <button 
            className={`filter-btn ${filter === 'ALL' ? 'active' : ''}`}
            onClick={() => setFilter('ALL')}
          >
            All Students
          </button>
          <button 
            className={`filter-btn ${filter === 'BLOCKED' ? 'active' : ''}`}
            onClick={() => setFilter('BLOCKED')}
          >
            <Lock size={14} /> Blocked
          </button>
          <button 
            className={`filter-btn ${filter === 'CLEARED' ? 'active' : ''}`}
            onClick={() => setFilter('CLEARED')}
          >
            <Unlock size={14} /> Cleared
          </button>
        </div>
      </div>

      <div className="clearance-table-wrapper glass">
        <table className="clearance-table">
          <thead>
            <tr>
              <th onClick={() => handleSort('name')} className="sortable">
                Student Details <SortIcon column="name" />
              </th>
              <th onClick={() => handleSort('form')} className="sortable">
                Academic Info <SortIcon column="form" />
              </th>
              <th onClick={() => handleSort('balance')} className="sortable">
                Financial Status <SortIcon column="balance" />
              </th>
              <th onClick={() => handleSort('status')} className="sortable">
                Block Logic <SortIcon column="status" />
              </th>
              <th>Administrative Control</th>
            </tr>
          </thead>
          <tbody>
            {paginatedStudents.map(s => {
              const isAutoBlocked = s.balance < -resultsWithholdingThreshold;
              const isBlocked = s.manual_block || isAutoBlocked;
              const isExpanded = expandedStudentIds.has(s.id);

              return (
                <tr
                  key={s.id}
                  className={`${isBlocked ? 'row-blocked' : ''} ${isExpanded ? 'mobile-card-expanded' : 'mobile-card-collapsed'}`}
                >
                  <td>
                    <div className="mobile-card-summary">
                      <div className="student-cell">
                        <div className="avatar-placeholder">{s.name.charAt(0)}</div>
                        <div className="info">
                          <span className="name">{s.name}</span>
                          <span className="id">{s.admission_number}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="mobile-card-toggle"
                        aria-label={`${isExpanded ? 'Collapse' : 'Expand'} clearance details for ${s.name}`}
                        aria-expanded={isExpanded}
                        onClick={() => toggleStudentCard(s.id)}
                      >
                        <ChevronDown size={18} />
                      </button>
                    </div>
                  </td>
                  <td>
                    <span className="form-badge">{s.form}</span>
                  </td>
                  <td>
                    <div className={`balance-cell ${s.balance < 0 ? 'debt' : 'credit'}`}>
                      <CreditCard size={14} />
                      <span>GH₵{Math.abs(s.balance).toFixed(2)}</span>
                      <small>{s.balance < 0 ? 'Arrears' : 'Credit'}</small>
                    </div>
                  </td>
                  <td>
                    <div className="logic-cell">
                      <div className={`status-tag ${isAutoBlocked ? 'danger' : 'success'}`}>
                        {isAutoBlocked ? 'Debt Threshold' : 'Financial Clear'}
                      </div>
                      {s.manual_block && (
                        <div className="status-tag warning">Manual Hold</div>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="actions-cell">
                      <div className="toggle-wrapper">
                        <PremiumButton
                          variant={s.manual_block ? 'danger' : 'ghost'}
                          size="sm"
                          onClick={() => handleToggleBlock(s, !s.manual_block)}
                          loading={updatingId === s.id}
                        >
                          {s.manual_block ? <Lock size={16} /> : <Unlock size={16} />}
                          <span>{s.manual_block ? 'Release' : 'Block'}</span>
                        </PremiumButton>
                      </div>
                      {s.manual_block && (
                        <MessageInput 
                          initialValue={s.withholding_message} 
                          onUpdate={(val) => handleUpdateMessage(s.id, val)} 
                        />
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {paginatedStudents.length === 0 && (
              <tr>
                <td colSpan="5" className="empty-row">
                  <div className="empty-content">
                    <Search size={40} />
                    <p>No students found matching your search or filter criteria.</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {totalPages > 1 && (
          <div className="pagination-footer">
            <div className="pagination-info">
              Showing {(currentPage - 1) * pageSize + 1} to {Math.min(currentPage * pageSize, sortedAndFilteredStudents.length)} of {sortedAndFilteredStudents.length} students
            </div>
            <div className="pagination-controls">
              <button 
                className="page-btn" 
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(prev => prev - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              
              {(() => {
                const delta = 2;
                const range = [];
                const rangeWithDots = [];
                let l;

                for (let i = 1; i <= totalPages; i++) {
                    if (i === 1 || i === totalPages || (i >= currentPage - delta && i <= currentPage + delta)) {
                        range.push(i);
                    }
                }

                for (let i of range) {
                    if (l) {
                        if (i - l === 2) {
                            rangeWithDots.push(l + 1);
                        } else if (i - l !== 1) {
                            rangeWithDots.push('...');
                        }
                    }
                    rangeWithDots.push(i);
                    l = i;
                }

                return rangeWithDots.map((p, i) => (
                  p === '...' ? (
                    <span key={`dots-${i}`} className="pagination-dots">...</span>
                  ) : (
                    <button 
                      key={p}
                      className={`page-btn ${currentPage === p ? 'active' : ''}`}
                      onClick={() => setCurrentPage(p)}
                    >
                      {p}
                    </button>
                  )
                ));
              })()}

              <button 
                className="page-btn" 
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(prev => prev + 1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
