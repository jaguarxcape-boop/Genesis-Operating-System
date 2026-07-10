import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useArchiveStore } from '../../../store/archiveStore';
import { archiveApi } from '../../../api/admin/archives';
import ArchiveStudentHistoryDrawer from './ArchiveStudentHistoryDrawer';
import MarkSheetTable from './MarkSheetTable';

const AcademicArchiveTab = () => {
  const { selectedYearId, selectedTermId, setSelectedTerm, terms, forms, fetchTerms, fetchForms, loadSavedFilter, saveFilter } = useArchiveStore();
  const [data, setData] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const [formId, setFormId] = useState('');

  const [academicViewMode, setAcademicViewMode] = useState('marksheet'); // 'marksheet' | 'ledger'

  const [sortKey, setSortKey] = useState('total_score');
  const [sortDir, setSortDir] = useState('desc');

  const [selectedStudentId, setSelectedStudentId] = useState(null);

  // sticky strip (ledger only)
  const [currentStudentName, setCurrentStudentName] = useState(null);
  const tableContainerRef = useRef(null);

  const orderingParam = useMemo(() => sortKey, [sortKey]);

  const [savingFilter, setSavingFilter] = useState(false);

  useEffect(() => {
    if (terms.length === 0) fetchTerms();
    if (forms.length === 0) fetchForms();
    // Load default saved filter for this tab on mount
    loadSavedFilter('academic').then(saved => {
      if (saved) {
        if (saved.term_id) setSelectedTerm(String(saved.term_id));
        if (saved.form_id) setFormId(String(saved.form_id));
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredTerms = useMemo(() => {
    return terms.filter((t) => String(t.year) === String(selectedYearId));
  }, [terms, selectedYearId]);

  useEffect(() => {
    if (selectedYearId) {
      loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedYearId, selectedTermId, formId, sortKey, sortDir]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const response = await archiveApi.getGrades(selectedYearId, {
        term_id: selectedTermId ? selectedTermId : undefined,
        form_id: formId ? formId : undefined,
        ordering: orderingParam,
        direction: sortDir,
      });
      setData(response.results || response || []);
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRowClick = (studentId) => {
    if (studentId) setSelectedStudentId(studentId);
  };

  const toggleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const SortHeader = ({ label, sortKeyForHeader }) => {
    const isActive = sortKey === sortKeyForHeader;
    return (
      <th
        className={`archive-sort-th ${isActive ? 'active' : ''}`}
        onClick={() => toggleSort(sortKeyForHeader)}
        role="button"
      >
        <span>{label}</span>
        {isActive && (
          <span className="archive-sort-indicator">{sortDir === 'asc' ? '▲' : '▼'}</span>
        )}
      </th>
    );
  };

  const ledgerRows = useMemo(() => {
    // ditto-grouping requires identical student rows to be contiguous
    return [...data].sort((a, b) => {
      const sidA = a?.student_id ?? -1;
      const sidB = b?.student_id ?? -1;
      if (sidA !== sidB) return sidA - sidB;
      return String(a?.subject_name || '').localeCompare(String(b?.subject_name || ''));
    });
  }, [data]);

  useEffect(() => {
    if (academicViewMode !== 'ledger') return;

    if (!tableContainerRef.current) return;

    const groupRows = Array.from(
      tableContainerRef.current.querySelectorAll('tr.archive-row-group-start')
    );

    if (ledgerRows.length <= 20) {
      setCurrentStudentName(null);
      return;
    }

    if (groupRows.length === 0) {
      setCurrentStudentName(null);
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        // find the group-start row closest to the top among intersecting ones
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => (a.boundingClientRect.top ?? 0) - (b.boundingClientRect.top ?? 0));

        if (visible.length === 0) return;

        const rowEl = visible[0].target;
        const name = rowEl?.dataset?.studentName || null;

        // hide if the topmost visible group start is already the one at the top
        setCurrentStudentName(name);
      },
      { root: tableContainerRef.current, threshold: [0, 0.01, 0.1] }
    );

    groupRows.forEach((el) => io.observe(el));

    return () => io.disconnect();
  }, [academicViewMode, ledgerRows.length, ledgerRows]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="archive-filter-bar" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: 'var(--spacing-md)', alignItems: 'center' }}>
          <select
            className="archive-filter-select"
            value={selectedTermId || ''}
            onChange={(e) => setSelectedTerm(e.target.value)}
          >
            <option value="">All Terms</option>
            {filteredTerms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name || t.term_display || t.term}
              </option>
            ))}
          </select>

          <select
            className="archive-filter-select"
            value={formId}
            onChange={(e) => setFormId(e.target.value)}
          >
            <option value="">All Forms</option>
            {forms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>

        <div className="archive-view-toggle" role="tablist" aria-label="Academic table view mode">
          <button
            type="button"
            role="tab"
            aria-selected={academicViewMode === 'marksheet'}
            className={academicViewMode === 'marksheet' ? 'active' : ''}
            onClick={() => setAcademicViewMode('marksheet')}
          >
            Mark Sheet
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={academicViewMode === 'ledger'}
            className={academicViewMode === 'ledger' ? 'active' : ''}
            onClick={() => setAcademicViewMode('ledger')}
          >
            Ledger
          </button>
        </div>
      </div>

      <div className="genesis-table-wrapper" style={{ flex: 1, overflow: 'auto' }} ref={tableContainerRef}>
        {academicViewMode === 'marksheet' && !formId ? (
          <div className="empty-state">Select a specific form to view as a Mark Sheet</div>
        ) : academicViewMode === 'marksheet' ? (
          <MarkSheetTable yearId={selectedYearId} termId={selectedTermId} formId={formId} />
        ) : isLoading ? (
          <div>
            <div className="skeleton-box skeleton-table-row"></div>
            <div className="skeleton-box skeleton-table-row"></div>
            <div className="skeleton-box skeleton-table-row"></div>
          </div>
        ) : ledgerRows.length === 0 ? (
          <div className="empty-state">No academic records found for this year.</div>
        ) : (
          <>
            {ledgerRows.length > 20 && currentStudentName && (
              <div className="archive-current-student-strip">{currentStudentName}</div>
            )}

            <table className="genesis-table genesis-illuminated" style={{ width: '100%' }}>
              <thead>
                <tr>
                  <SortHeader label="Student Name" sortKeyForHeader="student_name" />
                  <SortHeader label="Admission #" sortKeyForHeader="admission_number" />
                  <th>Form</th>
                  <th>Term</th>
                  <th>Subject</th>
                  <SortHeader label="Score" sortKeyForHeader="total_score" />
                  <SortHeader label="Grade" sortKeyForHeader="grade_letter" />
                </tr>
              </thead>

              <tbody>
                {ledgerRows.map((row, idx) => {
                  const prev = ledgerRows[idx - 1];
                  const isGroupStart = !prev || prev.student_id !== row.student_id;
                  return (
                    <tr
                      key={row.id}
                      className={isGroupStart ? 'archive-row-group-start' : ''}
                      data-student-name={row.student_name || ''}
                      onClick={() => handleRowClick(row.student_id)}
                      style={{ cursor: row.student_id ? 'pointer' : 'default' }}
                      title={row.student_id ? 'Click to view full history' : ''}
                    >
                      <td style={{ fontWeight: '500' }}>{isGroupStart ? row.student_name : <span className="archive-ditto">"</span>}</td>
                      <td>{isGroupStart ? row.admission_number : <span className="archive-ditto">"</span>}</td>
                      <td>{row.form_name}</td>
                      <td>{row.term_name}</td>
                      <td>{row.subject_name}</td>
                      <td style={{ fontWeight: 'bold' }}>{row.total_score}</td>
                      <td style={{ color: 'var(--genesis-gold)' }}>{row.grade_letter}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
      </div>

      <ArchiveStudentHistoryDrawer studentId={selectedStudentId} onClose={() => setSelectedStudentId(null)} />
    </div>
  );
};

export default AcademicArchiveTab;

