import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  Search,
  Filter,
  ChevronDown,
  Edit2,
  Trash2,
  CheckCircle,
  Clock,
  AlertCircle,
} from 'lucide-react';
import styles from '../styles/components.module.css';
import { useGetQuestions, useUpdateQuestion, useDeleteQuestion } from '../hooks/useAPI';
import { scrollToElement } from '../utils/scroll';

/**
 * QuestionLibrary - Browse, search, filter, and manage generated questions
 * Features: table/grid view, advanced filters, pagination, bulk actions, inline edit modal
 */
export default function QuestionLibrary({ batchId }) {
  const [viewMode, setViewMode] = useState('table'); // 'table' or 'grid'
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [bloomFilter, setBloomFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [sortField, setSortField] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');
  const resultsRef = useRef(null);
  const previousResultsStateRef = useRef({ page, statusFilter, bloomFilter });

  useEffect(() => {
    const previous = previousResultsStateRef.current;
    if (previous.page !== page || previous.statusFilter !== statusFilter || previous.bloomFilter !== bloomFilter) {
      scrollToElement(resultsRef.current);
    }
    previousResultsStateRef.current = { page, statusFilter, bloomFilter };
  }, [page, statusFilter, bloomFilter]);

  const pageSize = 25;
  const { questions, loading, error, hasMore } = useGetQuestions({
    batchId,
    page,
    pageSize,
    search: searchQuery,
    status: statusFilter === 'all' ? undefined : statusFilter,
    bloom_level: bloomFilter === 'all' ? undefined : parseInt(bloomFilter),
  });

  const { updateQuestion } = useUpdateQuestion();
  const { deleteQuestion } = useDeleteQuestion();

  // Sorting
  const sortedQuestions = useMemo(() => {
    if (!questions) return [];
    const sorted = [...questions].sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      if (sortField === 'created_at') {
        aVal = new Date(aVal).getTime();
        bVal = new Date(bVal).getTime();
      }

      if (sortOrder === 'asc') {
        return aVal > bVal ? 1 : -1;
      } else {
        return aVal < bVal ? 1 : -1;
      }
    });
    return sorted;
  }, [questions, sortField, sortOrder]);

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
    if (selectedIds.size === sortedQuestions.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(sortedQuestions.map(q => q.id)));
    }
  };

  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const statusBadgeColor = (status) => {
    switch (status) {
      case 'pending': return '#f59e0b';
      case 'approved': return '#10b981';
      case 'rejected': return '#ef4444';
      default: return '#6b7280';
    }
  };

  const bloomLevelName = (level) => {
    const names = { 3: 'Apply', 4: 'Analyze', 5: 'Evaluate', 6: 'Create' };
    return names[level] || level;
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  return (
    <div className={styles.container}>
      <div className={styles.section}>
        {/* Header */}
        <div style={{ marginBottom: '32px' }}>
          <h1 style={{ margin: '0 0 8px 0', fontSize: 'var(--text-2xl)', fontWeight: '700' }}>
            Question Library
          </h1>
          <p style={{ margin: 0, color: 'var(--learn-muted)', fontSize: 'var(--text-sm)' }}>
            {questions?.length || 0} question{questions?.length !== 1 ? 's' : ''} generated
          </p>
        </div>

        {/* Toolbar */}
        <div
          style={{
            display: 'flex',
            gap: '12px',
            flexWrap: 'wrap',
            marginBottom: '24px',
            alignItems: 'center',
          }}
        >
          {/* Search Input */}
          <div style={{ flex: 1, minWidth: '250px', position: 'relative' }}>
            <Search
              size={18}
              style={{
                position: 'absolute',
                left: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--learn-muted)',
                pointerEvents: 'none',
              }}
            />
            <input
              type="text"
              className={styles.input}
              placeholder="Search questions..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              style={{
                paddingLeft: '40px',
              }}
              aria-label="Search questions"
            />
          </div>

          {/* View Mode Toggle */}
          <div style={{ display: 'flex', gap: '8px', background: 'var(--learn-surface-raised)', borderRadius: '6px', padding: '4px' }}>
            {['table', 'grid'].map((mode) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                style={{
                  padding: '8px 12px',
                  background: viewMode === mode ? 'var(--learn-accent)' : 'transparent',
                  color: viewMode === mode ? 'white' : 'var(--learn-text)',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: 'var(--text-xs)',
                  fontWeight: '600',
                  textTransform: 'capitalize',
                  transition: 'all var(--duration-base) var(--ease-out)',
                }}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Filters Row */}
        <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', flexWrap: 'wrap' }}>
          {/* Status Filter */}
          <select
            className={styles.input}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            style={{ padding: '10px 12px', fontSize: 'var(--text-sm)' }}
            aria-label="Filter by status"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>

          {/* Bloom Level Filter */}
          <select
            className={styles.input}
            value={bloomFilter}
            onChange={(e) => {
              setBloomFilter(e.target.value);
              setPage(1);
            }}
            style={{ padding: '10px 12px', fontSize: 'var(--text-sm)' }}
            aria-label="Filter by Bloom level"
          >
            <option value="all">All Bloom Levels</option>
            <option value="3">Level 3 (Apply)</option>
            <option value="4">Level 4 (Analyze)</option>
            <option value="5">Level 5 (Evaluate)</option>
            <option value="6">Level 6 (Create)</option>
          </select>
        </div>

        {/* Error Alert */}
        {error && (
          <div className={`${styles.alert} ${styles.alert_error}`} style={{ marginBottom: '24px' }}>
            <AlertCircle size={20} />
            <div>
              <strong>Error:</strong> {error}
            </div>
          </div>
        )}

        {/* Table View */}
        {viewMode === 'table' && (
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
                      checked={selectedIds.size === sortedQuestions.length && sortedQuestions.length > 0}
                      onChange={toggleSelectAll}
                      aria-label="Select all questions"
                    />
                  </th>
                  <th
                    style={{
                      padding: '12px',
                      textAlign: 'left',
                      fontWeight: '600',
                      cursor: 'pointer',
                      color: sortField === 'stem' ? 'var(--learn-accent)' : 'var(--learn-text)',
                    }}
                    onClick={() => handleSort('stem')}
                  >
                    Question {sortField === 'stem' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </th>
                  <th
                    style={{
                      padding: '12px',
                      textAlign: 'left',
                      fontWeight: '600',
                      cursor: 'pointer',
                      color: sortField === 'status' ? 'var(--learn-accent)' : 'var(--learn-text)',
                      minWidth: '120px',
                    }}
                    onClick={() => handleSort('status')}
                  >
                    Status {sortField === 'status' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </th>
                  <th
                    style={{
                      padding: '12px',
                      textAlign: 'left',
                      fontWeight: '600',
                      cursor: 'pointer',
                      color: sortField === 'bloom_level' ? 'var(--learn-accent)' : 'var(--learn-text)',
                      minWidth: '100px',
                    }}
                    onClick={() => handleSort('bloom_level')}
                  >
                    Bloom {sortField === 'bloom_level' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </th>
                  <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', minWidth: '100px' }}>
                    Quality Score
                  </th>
                  <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', minWidth: '80px' }}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="6" style={{ padding: '24px', textAlign: 'center', color: 'var(--learn-muted)' }}>
                      Loading questions...
                    </td>
                  </tr>
                ) : sortedQuestions.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ padding: '24px', textAlign: 'center', color: 'var(--learn-muted)' }}>
                      No questions found
                    </td>
                  </tr>
                ) : (
                  sortedQuestions.map((question) => (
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
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '4px 8px',
                            background: statusBadgeColor(question.status) + '20',
                            color: statusBadgeColor(question.status),
                            borderRadius: '4px',
                            fontSize: 'var(--text-xs)',
                            fontWeight: '600',
                            textTransform: 'capitalize',
                          }}
                        >
                          {question.status === 'pending' && <Clock size={14} />}
                          {question.status === 'approved' && <CheckCircle size={14} />}
                          {question.status}
                        </span>
                      </td>
                      <td style={{ padding: '12px', textAlign: 'left' }}>
                        Level {question.bloom_level} ({bloomLevelName(question.bloom_level)})
                      </td>
                      <td style={{ padding: '12px', textAlign: 'left' }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                          }}
                        >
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
                                background: 'linear-gradient(90deg, var(--learn-accent), #0284c7)',
                              }}
                            />
                          </div>
                          <span style={{ fontSize: 'var(--text-xs)', fontWeight: '600', minWidth: '30px' }}>
                            {Math.round(question.quality_score || 0)}%
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '12px', textAlign: 'left' }}>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            onClick={() => setEditingQuestion(question)}
                            style={{
                              padding: '6px',
                              background: 'transparent',
                              border: 'none',
                              cursor: 'pointer',
                              color: 'var(--learn-accent)',
                              transition: 'all var(--duration-base) var(--ease-out)',
                            }}
                            aria-label="Edit question"
                          >
                            <Edit2 size={16} />
                          </button>
                          <button
                            onClick={() => deleteQuestion(question.id)}
                            style={{
                              padding: '6px',
                              background: 'transparent',
                              border: 'none',
                              cursor: 'pointer',
                              color: '#ef4444',
                              transition: 'all var(--duration-base) var(--ease-out)',
                            }}
                            aria-label="Delete question"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Grid View */}
        {viewMode === 'grid' && (
          <div
            ref={resultsRef}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
              gap: '16px',
              marginBottom: '24px',
            }}
          >
            {loading ? (
              <div style={{ gridColumn: '1 / -1', padding: '24px', textAlign: 'center', color: 'var(--learn-muted)' }}>
                Loading questions...
              </div>
            ) : sortedQuestions.length === 0 ? (
              <div style={{ gridColumn: '1 / -1', padding: '24px', textAlign: 'center', color: 'var(--learn-muted)' }}>
                No questions found
              </div>
            ) : (
              sortedQuestions.map((question) => (
                <div
                  key={question.id}
                  onClick={() => toggleSelect(question.id)}
                  style={{
                    padding: '16px',
                    background: selectedIds.has(question.id) ? 'var(--learn-accent-soft)' : 'var(--learn-surface-raised)',
                    borderRadius: '8px',
                    border: selectedIds.has(question.id) ? '2px solid var(--learn-accent)' : '1px solid var(--learn-border)',
                    cursor: 'pointer',
                    transition: 'all var(--duration-base) var(--ease-out)',
                  }}
                >
                  <p style={{ margin: '0 0 12px 0', fontSize: 'var(--text-sm)', fontWeight: '500' }}>
                    {question.stem}
                  </p>
                  <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        padding: '4px 8px',
                        background: statusBadgeColor(question.status) + '20',
                        color: statusBadgeColor(question.status),
                        borderRadius: '4px',
                        fontSize: 'var(--text-xs)',
                        fontWeight: '600',
                        textTransform: 'capitalize',
                      }}
                    >
                      {question.status}
                    </span>
                    <span
                      style={{
                        padding: '4px 8px',
                        background: 'var(--learn-accent-soft)',
                        color: 'var(--learn-accent)',
                        borderRadius: '4px',
                        fontSize: 'var(--text-xs)',
                        fontWeight: '600',
                      }}
                    >
                      Level {question.bloom_level}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--learn-muted)', marginBottom: '4px' }}>
                        Quality Score
                      </div>
                      <div style={{ fontSize: 'var(--text-base)', fontWeight: '700', color: 'var(--learn-accent)' }}>
                        {Math.round(question.quality_score || 0)}%
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingQuestion(question);
                        }}
                        style={{
                          padding: '6px',
                          background: 'transparent',
                          border: 'none',
                          cursor: 'pointer',
                          color: 'var(--learn-accent)',
                        }}
                      >
                        <Edit2 size={16} />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteQuestion(question.id);
                        }}
                        style={{
                          padding: '6px',
                          background: 'transparent',
                          border: 'none',
                          cursor: 'pointer',
                          color: '#ef4444',
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Pagination */}
        {!loading && hasMore && (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '24px' }}>
            <button
              onClick={() => setPage(page + 1)}
              className={styles.button}
              style={{
                background: 'var(--learn-accent)',
                color: 'white',
              }}
            >
              Load More
            </button>
          </div>
        )}

        {/* Bulk Actions */}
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
            }}
          >
            <span style={{ fontSize: 'var(--text-sm)', fontWeight: '600' }}>
              {selectedIds.size} selected
            </span>
            <button
              className={styles.button}
              style={{
                background: 'var(--status-success)',
                color: 'white',
                fontSize: 'var(--text-sm)',
                padding: '8px 16px',
              }}
            >
              Approve
            </button>
            <button
              className={styles.button}
              style={{
                background: '#ef4444',
                color: 'white',
                fontSize: 'var(--text-sm)',
                padding: '8px 16px',
              }}
            >
              Reject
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
      </div>
    </div>
  );
}
