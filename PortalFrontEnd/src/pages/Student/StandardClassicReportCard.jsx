import React from 'react';
import GenesisLogo from '../../components/GenesisLogo';
import './StandardClassicReportCard.css';

const StandardClassicReportCard = ({ data, logoUrl, schoolName, motto, address, phone, email }) => {
  if (!data) return null;

  const {
    student,
    enrollment,
    term,
    grade_rows,
    total_aggregate,
    class_enrolment,
    attendance_count,
    conduct,
    interest,
    class_teacher_remark,
    class_teacher_name,
    promoted_to,
    use_standards,
    finance,
    total_score_sum
  } = data;

  return (
    <div className="report-sheet-classic">
      {/* ── Header ── */}
      <header className="classic-header">
        <div className="classic-header-content">
          <div className="classic-logo-container">
            {logoUrl ? <img src={logoUrl} alt="School Logo" className="classic-school-logo" /> : <GenesisLogo height="48px" className="classic-school-logo" />}
          </div>
          <div className="classic-school-details">
            <h1 className="classic-school-name">{schoolName}</h1>
            <p className="classic-school-motto">{motto || "NO MOTTO SET YET"}</p>
            <div className="classic-school-contact">
              {address && <span>{address}</span>}
              {phone && <span> • Tel: {phone}</span>}
            </div>
            {email && <div className="classic-school-contact">{email}</div>}
          </div>
          {/* Optional photo placeholder */}
          <div className="classic-photo-placeholder">
            <span>PASSPORT<br/>SIZE<br/>PHOTO</span>
          </div>
        </div>
        <div className="classic-report-title">
          <h2>TERMINAL REPORT</h2>
        </div>
      </header>

      {/* ── Student Information ── */}
      <section className="classic-student-info">
        <table className="classic-info-table">
          <tbody>
            <tr>
              <td className="label">NAME OF STUDENT:</td>
              <td className="value bold underline">{student.full_name}</td>
              <td className="label">ADMISSION NO:</td>
              <td className="value underline">{student.admission_number || "N/A"}</td>
            </tr>
            <tr>
              <td className="label">CLASS / FORM:</td>
              <td className="value underline">{enrollment.form}</td>
              <td className="label">GENDER:</td>
              <td className="value underline">{student.gender || "N/A"}</td>
            </tr>
            <tr>
              <td className="label">ACADEMIC TERM:</td>
              <td className="value underline">{term.display}</td>
              <td className="label">ACADEMIC YEAR:</td>
              <td className="value underline">{term.year}/{parseInt(term.year) + 1}</td>
            </tr>
            <tr>
              <td className="label">NUMBER ON ROLL:</td>
              <td className="value underline">{class_enrolment}</td>
              <td className="label">NEXT TERM BEGINS:</td>
              <td className="value underline">—</td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* ── Academic Results Table ── */}
      <section className="classic-grades-section">
        <table className="classic-grades-table">
          <thead>
            <tr>
              <th rowSpan="2" className="subject-col">SUBJECTS</th>
              <th colSpan="3">MARKS OBTAINED</th>
              <th rowSpan="2">GRADE</th>
              {!use_standards && <th rowSpan="2">POS</th>}
              <th rowSpan="2" className="remark-col">REMARKS</th>
            </tr>
            <tr>
              <th>CLASS WORK<br/>(50%)</th>
              <th>EXAMS<br/>(50%)</th>
              <th>TOTAL<br/>(100%)</th>
            </tr>
          </thead>
          <tbody>
            {grade_rows.map((row, idx) => (
              <tr key={idx}>
                <td className="subject-col bold">{row.subject_name}</td>
                <td className="num-col">{row.ca_weighted !== null ? row.ca_weighted.toFixed(1) : '-'}</td>
                <td className="num-col">{row.exam_weighted !== null ? row.exam_weighted.toFixed(1) : '-'}</td>
                <td className="num-col bold">{row.total_score !== null ? row.total_score.toFixed(1) : '-'}</td>
                <td className="center-col bold">{row.grade}</td>
                {!use_standards && <td className="center-col">{row.position}</td>}
                <td className="remark-col">{row.remark}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={!use_standards ? "6" : "5"} className="aggregate-label bold">TOTAL SCORE: {total_score_sum.toFixed(1)}</td>
              <td className="aggregate-value bold">
                {use_standards ? 'OVERALL: ' + (total_aggregate >= 80 ? 'Proficient' : total_aggregate >= 70 ? 'Approaching' : total_aggregate >= 65 ? 'Developing' : 'Beginning') : ''}
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      <div className="classic-two-col">
        {/* ── Grading Key ── */}
        <section className="classic-grading-key">
          <h4>GRADING SYSTEM</h4>
          {use_standards ? (
            <table className="key-table">
              <tbody>
                <tr><td><strong>P</strong></td><td>(80-100)</td><td>Proficient</td></tr>
                <tr><td><strong>AP</strong></td><td>(70-79)</td><td>Approaching</td></tr>
                <tr><td><strong>D</strong></td><td>(65-69)</td><td>Developing</td></tr>
                <tr><td><strong>B</strong></td><td>(0-64)</td><td>Beginning</td></tr>
              </tbody>
            </table>
          ) : (
            <table className="key-table">
              <tbody>
                <tr><td><strong>A</strong></td><td>(80-100)</td><td>Excellent</td></tr>
                <tr><td><strong>B</strong></td><td>(70-79)</td><td>Very Good</td></tr>
                <tr><td><strong>C</strong></td><td>(60-69)</td><td>Good</td></tr>
                <tr><td><strong>D</strong></td><td>(50-59)</td><td>Credit</td></tr>
                <tr><td><strong>E</strong></td><td>(40-49)</td><td>Pass</td></tr>
                <tr><td><strong>F</strong></td><td>(0-39)</td><td>Fail</td></tr>
              </tbody>
            </table>
          )}
        </section>

        {/* ── Attendance & Conduct ── */}
        <section className="classic-attendance-conduct">
          <div className="ac-row">
            <span className="label">Attendance:</span>
            <span className="dotted-line">{attendance_count} out of {term.total_attendances || "N/A"} days</span>
          </div>
          <div className="ac-row">
            <span className="label">Conduct:</span>
            <span className="dotted-line">{conduct || 'Satisfactory'}</span>
          </div>
          <div className="ac-row">
            <span className="label">Interest/Hobbies:</span>
            <span className="dotted-line">{interest || 'Reading'}</span>
          </div>
        </section>
      </div>

      {/* ── Remarks & Signatures ── */}
      <section className="classic-remarks-section">
        <div className="remark-block">
          <span className="remark-label">Class Teacher's Remarks:</span>
          <span className="remark-value dotted-line">{class_teacher_remark || ' '}</span>
          <div className="signature-area">
            <span className="signature-line"></span>
            <span className="signature-title">{class_teacher_name || 'Class Teacher'}</span>
          </div>
        </div>

        <div className="remark-block">
          <span className="remark-label">Head Teacher's Remarks:</span>
          <span className="remark-value dotted-line">{promoted_to || ' '}</span>
          <div className="signature-area">
            <span className="signature-line"></span>
            <span className="signature-title">Head Teacher</span>
          </div>
        </div>
      </section>

      {/* ── Finance / Arrears ── */}
      {finance && (finance.arrears > 0 || finance.total_payable > 0) && (
        <section className="classic-finance-section no-print">
          <div className="finance-warning">
            <strong>FINANCIAL NOTICE:</strong> Outstanding arrears of {finance.currency} {(finance.total_payable ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })} must be paid before the start of the next academic term.
          </div>
        </section>
      )}

      {/* ── Footer ── */}
      <footer className="classic-footer">
        <div>Generated by GenesisOs - {data.platform.verification_id}</div>
      </footer>
    </div>
  );
};

export default StandardClassicReportCard;
