import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle, XCircle, Trash2, AlertCircle } from 'lucide-react';
import styles from '../styles/components.module.css';
import { useGetQuestions, useBulkActions } from '../hooks/useAPI';
import { scrollContainerToTop, scrollToElement } from '../utils/scroll';

/**
 * ApprovalDashboard - Bulk approve/reject/delete questions
 * Supports multi-select, batch operations, and confirmation modals
 */
export default function ApprovalDashboard() {
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [actionType, setActionType] = useState(null); // 'approve', 'reject', 'delete'
  const [rejectionReason, setRejectionReason] = useState('');
  const [notes, setNotes] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [page, setPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState('pending');
  const resultsRef = useRef(null);
  const confirmationRef = useRef(null);
  const previousResultsStateRef = useRef({ page, filterStatus });

  useEffect(() => {
    const previous = previousResultsStateRef.current;
    if (previous.page !== page || previous.filterStatus !== filterStatus) {
      scrollToElement(resultsRef.current);
    }
    previousResultsStateRef.current = { page, filterStatus };
  }, [page, filterStatus]);

  useEffect(() => {
    if (actionType) scrollContainerToTop(confirmationRef.current);
  }, [actionType]);

  const { questions, loading, error } = useGetQuestions({
    page,
    pageSize: 50,
    status: filterStatus,
  });

  const { bulkApprove, bulkReject, bulkDelete } = useBulkActions();

  const toggleSelect = (id) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === questions.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(questions.map(q => q.id)));
    }
  };

  const handleActionClick = (action) => {
    setActionType(action);
    setRejectionReason('');
    setNotes('');
  };

  const handleConfirmAction = async () => {
    setIsProcessing(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const ids = Array.from(selectedIds);

      if (actionType === 'approve') {
        await bulkApprove({ ids });
        setSuccessMessage(`${ids.length} question${ids.length !== 1 ? 's' : ''} approved successfully`);
      } else if (actionType === 'reject') {
        await bulkReject({ ids, reason: rejectionReason, notes });
        setSuccessMessage(`${ids.length} question${ids.length !== 1 ? 's' : ''} rejected successfully`);
      } else if (actionType === 'delete') {
        await bulkDelete({ ids });
        setSuccessMessage(`${ids.length} question${ids.length !== 1 ? 's' : ''} deleted successfully`);
      }

      setSelectedIds(new Set());
      setActionType(null);
      setPage(1); // Refresh list
    } catch (err) {
      setErrorMessage(err.message || 'Action failed');
    } finally {
      setIsProcessing(false);
    }
  };

  const rejectionReasons = [
    'Ambiguous wording',
    'Options not plausible',
    'Incorrect answer key',
    'Not testing learning objective',
    'Grammatical errors',
    'Other (please specify in notes)',
  ];

  return (
    <div className={styles.container}>
      <div className={styles.section}>
        {/* Header */}
        <div style={{ marginBottom: '32px' }}>
          <h1 style={{ margin: '0 0 8px 0', fontSize: 'var(--text-2xl)', fontWeight: '700' }}>
            Question Approval Dashboard
          </h1>
          <p style={{ margin: 0, color: 'var(--learn-muted)', fontSize: 'var(--text-sm)' }}>
            Review and approve questions before making them available
          </p>
        </div>

        {/* Status Filter */}
        <div style={{ marginBottom: '24px', display: 'flex', gap: '12px' }}>
          {['pending', 'approved', 'rejected'].map((status) => (
            <button
              key={status}
              onClick={() => {
                setFilterStatus(status);
                setPage(1);
              }}
              style={{
                padding: '10px 16px',
                background: filterStatus === status ? 'var(--learn-accent)' : 'var(--learn-surface-raised)',
                color: filterStatus === status ? 'white' : 'var(--learn-text)',
                border: filterStatus === status ? 'none' : '1px solid var(--learn-border)',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: 'var(--text-sm)',
                fontWeight: '600',
                textTransform: 'capitalize',
                transition: 'all var(--duration-base) var(--ease-out)',
              }}
              onMouseEnter={(e) => {
                if (filterStatus !== status) {
                  e.currentTarget.style.background = 'var(--learn-surface)';
                }
              }}
              onMouseLeave={(e) => {
                if (filterStatus !== status) {
                  e.currentTarget.style.background = 'var(--learn-surface-raised)';
                }
              }}
            >
              {status}
            </button>
          ))}
        </div>

        {/* Success/Error Messages */}
        {successMessage && (
          <div className={`${styles.alert} ${styles.alert_success}`} style={{ marginBottom: '24px' }}>
            <CheckCircle size={20} />
            <div>{successMessage}</div>
          </div>
        )}

        {errorMessage && (
          <div className={`${styles.alert} ${styles.alert_error}`} style={{ marginBottom: '24px' }}>
            <AlertCircle size={20} />
            <div>{errorMessage}</div>
          </div>
        )}

        {error && (
          <div className={`${styles.alert} ${styles.alert_error}`} style={{ marginBottom: '24px' }}>
            <AlertCircle size={20} />
            <div>Error loading questions: {error}</div>
          </div>
        )}

        {/* Table */}
        <div
          ref={resultsRef}
          style={{
            overflowX: 'auto',
            borderRadius: '8px',
            border: '1px solid var(--learn-border)',
            marginBottom: '24px',
          }}
        >
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: 'var(--text-sm)',
            }}
          >
            <thead>
              <tr style={{ background: 'var(--learn-surface-raised)', borderBottom: '1px solid var(--learn-border)' }}>
                <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', width: '40px' }}>
                  <input
                    type="checkbox"
                    checked={selectedIds.size === questions.length && questions.length > 0}
                    onChange={toggleSelectAll}
                    aria-label="Select all questions"
                  />
                </th>
                <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600' }}>Question</th>
                <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', minWidth: '100px' }}>Quality</th>
                <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', minWidth: '120px' }}>Status</th>
                <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', minWidth: '80px' }}>Bloom Level</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5" style={{ padding: '24px', textAlign: 'center', color: 'var(--learn-muted)' }}>
                    Loading questions...
                  </td>
                </tr>
              ) : questions.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ padding: '24px', textAlign: 'center', color: 'var(--learn-muted)' }}>
                    No questions found in this status
                  </td>
                </tr>
              ) : (
                questions.map((question) => (
                  <tr
                    key={question.id}
                    style={{
                      borderBottom: '1px solid var(--learn-border)',
                      background: selectedIds.has(question.id) ? 'var(--learn-accent-soft)' : 'transparent',
                      transition: 'background var(--duration-base) var(--ease-out)',
                    }}
                  >
                    <td style={{ padding: '12px', textAlign: 'left' }}>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(question.id)}
                        onChange={() => toggleSelect(question.id)}
                        aria-label={`Select question ${question.id}`}
                      />
                    </td>
                    <td style={{ padding: '12px', textAlign: 'left', maxWidth: '400px' }}>
                      <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {question.stem}
                      </div>
                    </td>
                    <td style={{ padding: '12px', textAlign: 'left' }}>
                      <div
                        style={{
                          width: '60px',
                          height: '6px',
                          background: 'var(--learn-surface-raised)',
                          borderRadius: '3px',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            height: '100%',
                            width: `${question.quality_score || 0}%`,
                            background: question.quality_score >= 80
                              ? 'linear-gradient(90deg, #10b981, #6ee7b7)'
                              : question.quality_score >= 60
                              ? 'linear-gradient(90deg, #f59e0b, #fbbf24)'
                              : 'linear-gradient(90deg, #ef4444, #f87171)',
                          }}
                        />
                      </div>
                      <div style={{ fontSize: 'var(--text-xs)', fontWeight: '600', marginTop: '4px' }}>
                        {Math.round(question.quality_score || 0)}%
                      </div>
                    </td>
                    <td style={{ padding: '12px', textAlign: 'left' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '4px 8px',
                          background:
                            question.status === 'pending'
                              ? 'rgba(96, 165, 250, 0.2)'
                              : question.status === 'approved'
                              ? 'rgba(16, 185, 129, 0.2)'
                              : 'rgba(239, 68, 68, 0.2)',
                          color:
                            question.status === 'pending'
                              ? '#0284c7'
                              : question.status === 'approved'
                              ? '#10b981'
                              : '#ef4444',
                          borderRadius: '4px',
                          fontSize: 'var(--text-xs)',
                          fontWeight: '600',
                          textTransform: 'capitalize',
                        }}
                      >
                        {question.status === 'approved' && <CheckCircle size={14} />}
                        {question.status === 'rejected' && <XCircle size={14} />}
                        {question.status}
                      </span>
                    </td>
                    <td style={{ padding: '12px', textAlign: 'left' }}>
                      Level {question.bloom_level}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {questions.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', marginBottom: '32px' }}>
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page === 1}
              className={styles.button}
              style={{
                background: page === 1 ? 'var(--learn-surface-raised)' : 'var(--learn-surface)',
                opacity: page === 1 ? 0.5 : 1,
              }}
            >
              Previous
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: 'var(--text-sm)' }}>Page {page}</span>
            </div>
            <button
              onClick={() => setPage(page + 1)}
              disabled={questions.length < 50}
              className={styles.button}
              style={{
                background: questions.length < 50 ? 'var(--learn-surface-raised)' : 'var(--learn-surface)',
                opacity: questions.length < 50 ? 0.5 : 1,
              }}
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* Bulk Action Toolbar */}
      {selectedIds.size > 0 && (
        <div
          style={{
            position: 'fixed',
            bottom: '32px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'var(--learn-surface-raised)',
            borderRadius: '12px',
            padding: '16px 24px',
            border: '1px solid var(--learn-border)',
            display: 'flex',
            gap: '12px',
            alignItems: 'center',
            boxShadow: '0 8px 24px -6px rgba(0, 0, 0, 0.1)',
            zIndex: 100,
          }}
        >
          <span style={{ fontSize: 'var(--text-sm)', fontWeight: '600' }}>
            {selectedIds.size} selected
          </span>
          <button
            onClick={() => handleActionClick('approve')}
            className={styles.button}
            style={{
              background: '#10b981',
              color: 'white',
              fontSize: 'var(--text-sm)',
              padding: '8px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <CheckCircle size={16} />
            Approve
          </button>
          <button
            onClick={() => handleActionClick('reject')}
            className={styles.button}
            style={{
              background: '#f59e0b',
              color: 'white',
              fontSize: 'var(--text-sm)',
              padding: '8px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <XCircle size={16} />
            Reject
          </button>
          <button
            onClick={() => handleActionClick('delete')}
            className={styles.button}
            style={{
              background: '#ef4444',
              color: 'white',
              fontSize: 'var(--text-sm)',
              padding: '8px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Trash2 size={16} />
            Delete
          </button>
          <button
            onClick={() => setSelectedIds(new Set())}
            className={styles.button}
            style={{
              background: 'transparent',
              border: '1px solid var(--learn-border)',
              fontSize: 'var(--text-sm)',
              padding: '8px 16px',
            }}
          >
            Clear
          </button>
        </div>
      )}

      {/* Confirmation Modal */}
      {actionType && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
        >
          <div
            ref={confirmationRef}
            className={styles.scrollRegion}
            style={{
              background: 'var(--learn-bg)',
              borderRadius: '12px',
              padding: '32px',
              maxWidth: '500px',
              width: '90%',
              maxHeight: 'calc(100dvh - 32px)',
              overflowY: 'auto',
              boxShadow: '0 20px 60px -6px rgba(0, 0, 0, 0.2)',
            }}
          >
            <h2 style={{ margin: '0 0 12px 0', fontSize: 'var(--text-xl)', fontWeight: '700' }}>
              {actionType === 'approve' && 'Approve Questions?'}
              {actionType === 'reject' && 'Reject Questions?'}
              {actionType === 'delete' && 'Delete Questions?'}
            </h2>

            <p style={{ margin: '0 0 24px 0', color: 'var(--learn-muted)' }}>
              {actionType === 'approve' && `You are about to approve ${selectedIds.size} question${selectedIds.size !== 1 ? 's' : ''}. This action cannot be undone.`}
              {actionType === 'reject' && `You are about to reject ${selectedIds.size} question${selectedIds.size !== 1 ? 's' : ''}. Rejected questions will be marked for review.`}
              {actionType === 'delete' && `You are about to delete ${selectedIds.size} question${selectedIds.size !== 1 ? 's' : ''}. This action is permanent.`}
            </p>

            {actionType === 'reject' && (
              <div className={styles.formGroup} style={{ marginBottom: '16px' }}>
                <label className={styles.label}>Rejection Reason</label>
                <select
                  className={styles.input}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  aria-label="Rejection reason"
                >
                  <option value="">Select a reason...</option>
                  {rejectionReasons.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>

                <label className={styles.label} style={{ marginTop: '12px' }}>
                  Additional Notes
                </label>
                <textarea
                  className={styles.input}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Add any additional feedback for the question author..."
                  style={{ minHeight: '80px' }}
                  aria-label="Additional notes"
                />
              </div>
            )}

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setActionType(null)}
                className={`${styles.button} ${styles.button_secondary}`}
                disabled={isProcessing}
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmAction}
                className={styles.button}
                style={{
                  background:
                    actionType === 'approve'
                      ? '#10b981'
                      : actionType === 'reject'
                      ? '#f59e0b'
                      : '#ef4444',
                  color: 'white',
                }}
                disabled={isProcessing || (actionType === 'reject' && !rejectionReason)}
              >
                {isProcessing ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
