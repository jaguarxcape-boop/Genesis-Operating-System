import React, { useEffect, useMemo, useState } from 'react';
import { Clipboard, Check, Download } from 'lucide-react';
import { archiveApi } from '../../../api/admin/archives';
import { getGradeColor } from '../../../utils/gradeColors';

const MarkSheetTable = ({ yearId, termId, formId }) => {
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [copiedStudentId, setCopiedStudentId] = useState(null);

  const subjectColumns = useMemo(() => data?.subject_columns || [], [data]);

  const handleDownloadCsv = () => {
    if (!data || !data.rows) return;
    
    // Header row
    const headers = ['Student Name', 'Admission #', 'Class/Form'];
    subjectColumns.forEach(s => headers.push(s.subject_name));
    headers.push('Average', 'Position');
    
    const csvRows = [headers.join(',')];
    
    data.rows.forEach(row => {
      const subjectValues = subjectColumns.map(s => {
        const cell = (row.subjects || []).find(x => x.subject_id === s.subject_id);
        const score = cell?.score ?? '-';
        const grade = cell?.grade_letter ?? '';
        return grade ? `"${score} (${grade})"` : `"${score}"`;
      });
      
      const rowData = [
        `"${row.student_name || ''}"`,
        `"${row.admission_number || ''}"`,
        `"${row.form_name || ''}"`,
        ...subjectValues,
        row.average !== undefined && row.average !== null ? row.average : '',
        row.position !== undefined && row.position !== null ? row.position : ''
      ];
      
      csvRows.push(rowData.join(','));
    });
    
    const csvContent = csvRows.join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Mark_Sheet_${data.rows[0]?.form_name || 'Class'}_Term_${termId || 'Term'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const hasRequiredParams = Boolean(yearId && termId && formId);

  useEffect(() => {
    if (!hasRequiredParams) {
      setData(null);
      return;
    }

    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      setCopiedStudentId(null);
      try {
        const resp = await archiveApi.getPivotGrades(yearId, {
          term_id: termId,
          form_id: formId,
        });

        if (!cancelled) setData(resp);
      } catch (e) {
        console.error(e);
        if (!cancelled) setData(null);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [yearId, termId, formId, hasRequiredParams]);

  const buildTsvRow = (row) => {
    const subjectValues = (row.subjects || []).map((s) => {
      const score = s?.score ?? '';
      const grade = s?.grade_letter ?? '';
      if (score === '' || grade === '') return `${score}`;
      return `${score} (${grade})`;
    });

    const tsvParts = [
      row.student_name || '',
      row.admission_number || '',
      row.form_name || '',
      ...subjectValues,
      row.average !== undefined && row.average !== null ? String(row.average) : '',
      row.position !== undefined && row.position !== null ? String(row.position) : '',
    ];

    return tsvParts.join('\t');
  };

  const handleCopy = async (row) => {
    const studentId = row?.student_id;
    const tsv = buildTsvRow(row);

    try {
      await navigator.clipboard.writeText(tsv);
      setCopiedStudentId(studentId);
      window.setTimeout(() => setCopiedStudentId(null), 1500);
    } catch (e) {
      console.error('Copy failed', e);
    }
  };

  if (isLoading) {
    const subjectCount = columns.subjectColumns.length || 5; // fallback while loading
    const totalCols = 3 + subjectCount + 2 + 1; // +1 for copy icon column
    const skeletonRow = (
      <tr>
        {Array.from({ length: totalCols }).map((_, idx) => (
          <td key={idx}>
            <div className="skeleton-box skeleton-table-row" style={{ height: '1.6rem' }} />
          </td>
        ))}
      </tr>
    );

    return (
      <div>
        {skeletonRow}
        {skeletonRow}
      </div>
    );
  }

  if (!data || !data.rows || data.rows.length === 0) {
    return <div className="empty-state">No results recorded for this form and term.</div>;
  }

  
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-md)' }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', paddingBottom: 'var(--spacing-xs)' }}>
        <button
          type="button"
          onClick={handleDownloadCsv}
          className="genesis-btn-primary archive-csv-btn"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '8px 16px', fontSize: '0.875rem' }}
        >
          <Download size={16} /> Download Mark Sheet (CSV)
        </button>
      </div>

      <div className="genesis-table-wrapper" style={{ overflow: 'auto' }}>
        <table className="genesis-table genesis-illuminated archive-marksheet-table" style={{ width: '100%' }}>
          <thead>
            <tr>
              <th className="marksheet-sticky-col" style={{ minWidth: 240 }}>
                Student
              </th>
              <th className="marksheet-sticky-col" style={{ minWidth: 220, left: 240 + 1 }}>
                Adm #
              </th>
              <th className="marksheet-sticky-col" style={{ minWidth: 180, left: 240 + 220 + 2 }}>
                Form
              </th>

              {subjectColumns.map((s) => (
                <th key={s.subject_id} style={{ minWidth: 140 }}>
                  {s.subject_name}
                </th>
              ))}

              <th className="marksheet-summary-col" style={{ minWidth: 120 }}>
                Average
              </th>
              <th className="marksheet-summary-col" style={{ minWidth: 120 }}>
                Position
              </th>

              <th style={{ minWidth: 48, textAlign: 'center' }} aria-label="Copy">
                {/* copy icon header */}
              </th>
            </tr>
          </thead>

          <tbody>
            {data.rows.map((row) => (
              <tr key={row.student_id}>
                <td className="marksheet-sticky-col" style={{ minWidth: 240, fontWeight: 500 }}>
                  {row.student_name}
                </td>

                <td className="marksheet-sticky-col" style={{ minWidth: 220, left: 240 + 1 }}>
                  {row.admission_number}
                </td>

                <td className="marksheet-sticky-col" style={{ minWidth: 180, left: 240 + 220 + 2 }}>
                  {row.form_name}
                </td>

                {subjectColumns.map((s) => {
                  const cell = (row.subjects || []).find((x) => x.subject_id === s.subject_id);
                  const score = cell?.score;
                  const grade = cell?.grade_letter;

                  return (
                    <td key={s.subject_id}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <span>{score ?? '-'}</span>
                        {grade ? (
                          <span
                            className="grade-chip"
                            style={{
                              background: getGradeColor(grade),
                              color: 'var(--text-primary)',
                            }}
                          >
                            {grade}
                          </span>
                        ) : null}
                      </span>
                    </td>
                  );
                })}

                <td className="marksheet-summary-col" style={{ minWidth: 120, fontWeight: 600 }}>
                  {row.average}
                </td>

                <td className="marksheet-summary-col" style={{ minWidth: 120, fontWeight: 600, color: 'var(--genesis-gold)' }}>
                  {row.position}
                </td>

                <td style={{ textAlign: 'center' }}>
                  <button
                    type="button"
                    onClick={() => handleCopy(row)}
                    className="archive-copy-btn"
                    aria-label="Copy row"
                    style={{
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      color: 'var(--text-secondary)',
                      padding: 0,
                    }}
                  >
                    {copiedStudentId === row.student_id ? <Check size={16} /> : <Clipboard size={16} />}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default MarkSheetTable;
