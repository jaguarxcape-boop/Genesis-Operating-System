 import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { studentGetReportCard, studentGetResults } from '../../api/student/student';
import useTenantStore from '../../store/tenantStore';
import { Lock, AlertCircle, ArrowLeft, Printer } from 'lucide-react';
import GenesisLogo from '../../components/GenesisLogo';
import AccessRestrictedCard from '../../components/Common/AccessRestrictedCard';
import { PATHS } from '../../routes/paths';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import './StudentReportCard.css';
import StandardClassicReportCard from './StandardClassicReportCard';

export default function StudentReportCard() {
  const { termId: urlTermId } = useParams();
  const termId = urlTermId || 'active';
  const navigate = useNavigate();
  const schoolName = useTenantStore(state => state.schoolName);
  const motto = useTenantStore(state => state.motto);
  const address = useTenantStore(state => state.address);
  const phone = useTenantStore(state => state.phone);
  const email = useTenantStore(state => state.email);
  const logoUrl = useTenantStore(state => state.logoUrl);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [withheldData, setWithheldData] = useState(null);

  const [history, setHistory] = useState([]);

  useEffect(() => {
    // Removed infinite redirect loop. termId now defaults to 'active' if missing from URL params.
    const fetchReport = async () => {
      try {
        setLoading(true);
        const response = await studentGetReportCard(null, termId);
        setData(response);
      } catch (err) {
        if (err.status === 403 && err.data?.withheld) {
          setWithheldData(err.data);
        } else {
          console.error('Failed to fetch report card:', err);
          setError(err.message || 'Failed to load report card. Please try again later.');
        }
      } finally {
        setLoading(false);
      }
    };
    fetchReport();
  }, [termId, navigate]);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const response = await studentGetResults();
        setHistory(response.years || []);
      } catch (err) {
        console.error('Failed to fetch history:', err);
      }
    };
    fetchHistory();
  }, []);

  const handlePrint = () => {
    window.print();
  };

  const handleTermSwitch = (e) => {
    const selectedTermId = e.target.value;
    if (selectedTermId) {
      navigate(`/student/report-card/${selectedTermId}`);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (withheldData) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <AccessRestrictedCard
          title="Access Restricted"
          message={withheldData.message || "Your results are withheld due to outstanding fee arrears. Please settle your account to view your report card."}
          balance={withheldData.balance}
          financePath={PATHS.STUDENT.FINANCE}
          onBack={() => navigate(-1)}
        />
      </div>
    );
  }

  if (error) {
    const isLocked = error?.toLowerCase().includes('not been released') || error?.toLowerCase().includes('not released');

    return (
      <div className="mx-auto max-w-xl p-6">
        <EmptyState
          icon={isLocked ? Lock : AlertCircle}
          title={isLocked ? 'Report Cards Pending' : 'Archive Access'}
          description={
            isLocked
              ? 'Official report cards for this term are currently undergoing final auditing by the school administration and have not yet been released. Please check back later.'
              : error?.includes('restricted')
              ? 'The portal is currently in rollover mode, but historical report cards remain accessible.'
              : error
          }
          action={
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Go Back
            </Button>
          }
        />
      </div>
    );
  }

  if (!data) return null;

  const { student, enrollment, term, grade_rows, total_aggregate, class_enrolment, attendance_count, conduct, interest, class_teacher_remark, class_teacher_name, promoted_to, use_standards, finance } = data;

  return (
    <div className="report-container">
      {/* Action Bar (hidden in print) */}
      <div className="report-actions no-print">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => navigate(-1)}
          aria-label="Back to results archive"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Results</span>
        </Button>

        <div className="action-center">
          <div className="term-switcher">
            <label htmlFor="term-select">View Term</label>
            <select
              id="term-select"
              value={term.id}
              onChange={handleTermSwitch}
              className="term-select-dropdown"
            >
              {history.map(year => (
                <optgroup key={year.year} label={year.year}>
                  {year.terms.map(t => (
                    <option key={t.term_id} value={t.term_id}>
                      {t.term_name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        </div>

        <div className="action-right">
          <Button size="sm" onClick={handlePrint}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Print Official Report</span>
          </Button>
        </div>
      </div>

      {data.template_id === 'standard-classic' ? (
        <StandardClassicReportCard 
          data={data} 
          logoUrl={logoUrl} 
          schoolName={schoolName} 
          motto={motto} 
          address={address} 
          phone={phone} 
          email={email} 
        />
      ) : (
        <div className="report-sheet-modern">
        {/* School Header */}
        <header className="report-header">
          <div className="header-top">
            {logoUrl ? <img src={logoUrl} alt="School Logo" className="school-logo" /> : <GenesisLogo height="48px" className="school-logo" />}
            <div className="school-details">
              <h1 className="school-name">{schoolName}</h1>

              <p className="school-motto">{motto || "NO MOTTO SET YET"}</p>
              <div className="school-contact-info">
                <span>{address || "NO ADDRESS SET YET"}</span>
                <span className="sep">|</span>
                <span>Tel: {phone || "NO PHONE NUMBER SET YET"}</span>
                <span className="sep">|</span>
                <span>{email || "NO EMAIL SET YET"}</span>
              </div>
            </div>
            {logoUrl ? <img src={logoUrl} alt="School Logo" className="school-logo" /> : <GenesisLogo height="48px" className="school-logo" />}
          </div>
          <div className="report-title-strip">
            <h2>TERMINAL REPORT SHEET</h2>
          </div>
        </header>

        {/* Student Info Grid */}
        <section className="report-student-info">
          <div className="info-grid">
            <div className="info-col">
              <div className="info-row">
                <span className="label">TERM:</span>
                <span className="value">{term.display}</span>
              </div>
              <div className="info-row">
                <span className="label">ACADEMIC YEAR:</span>
                <span className="value">{term.year}</span>
              </div>
              <div className="info-row">
                <span className="label">END OF TERM:</span>
                <span className="value">{term.ends_on ? new Date(term.ends_on).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '—'}</span>
              </div>
              <div className="info-row">
                <span className="label">NAME:</span>
                <span className="value student-name">{student.full_name}</span>
              </div>
            </div>
            <div className="info-col">
              <div className="info-row">
                <span className="label">SEX:</span>
                <span className="value">{student.gender || '—'}</span>
              </div>
              <div className="info-row">
                <span className="label">ADM. NUMBER:</span>
                <span className="value">{student.admission_number}</span>
              </div>
              <div className="info-row">
                <span className="label">CLASS:</span>
                <span className="value">{enrollment.form}</span>
              </div>
              <div className="info-row">
                <span className="label">CLASS SIZE:</span>
                <span className="value">{class_enrolment}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Grades Table */}
        <section className="report-grades-section">
          <table className="report-table">
            <thead>
              <tr>
                <th className="subject-head">Subject</th>
                <th>Class Score <br /><small>50%</small></th>
                <th>Exams Score <br /><small>50%</small></th>
                <th>Total Score <br /><small>100%</small></th>
                <th>Grade</th>
                <th>Position</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {grade_rows.map((row, idx) => (
                <tr key={idx}>
                  <td className="subject-name" data-label="Subject">{row.subject_name}</td>
                  <td data-label="Class Score">{row.ca_weighted ?? '—'}</td>
                  <td data-label="Exam Score">{row.exam_weighted ?? '—'}</td>
                  <td className="total-cell" data-label="Total Score">{row.total_score ?? '—'}</td>
                  <td className="grade-cell" data-label="Grade">{row.grade}</td>
                  <td data-label="Position">{row.position}</td>
                  <td className="remark-cell" data-label="Remarks">
                    {row.is_pending ? (
                      <span className="badge-pending">Pending</span>
                    ) : (
                      row.remark
                    )}
                  </td>
                </tr>
              ))}
              <tr className="aggregate-row">
                <td colSpan="3" className="agg-label">TOTAL AGGREGATE</td>
                <td className="agg-value">{total_aggregate}</td>
                <td colSpan="3"></td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* Bottom Section */}
        <section className="report-footer-section">
          <div className="footer-left">
            <div className="remark-field">
              <span className="label">Attendance:</span>
              <span className="value">{attendance_count} days</span>
            </div>
            <div className="remark-field">
              <span className="label">Conduct:</span>
              <span className="value">{conduct || '—'}</span>
            </div>
            <div className="remark-field">
              <span className="label">Interest:</span>
              <span className="value">{interest || '—'}</span>
            </div>
            <div className="remark-field u-block">
              <span className="label">Class Teacher's Remark:</span>
              <p className="value-wrap">{class_teacher_remark || 'No official remarks recorded yet.'}</p>
            </div>
            <div className="remark-field">
              <span className="label">Class Teacher's Name:</span>
              <span className="value">{class_teacher_name}</span>
            </div>
            {promoted_to && (
              <div className="remark-field promoted">
                <span className="label">Promoted To:</span>
                <span className="value highlight">{promoted_to}</span>
              </div>
            )}

            <div className="signature-area">
              <div className="signature-item">
                <div className="sig-line"></div>
                <span>Headteacher's Signature</span>
              </div>
            </div>
          </div>

          <div className="footer-right">
            <div className="grading-scale-card">
              <h4>GRADING SCALE</h4>
              <table className="scale-table">
                <thead>
                  <tr>
                    <th>Score</th>
                    <th>Grade</th>
                  </tr>
                </thead>
                <tbody>
                  {/* TODO: Fix this. The standard needs to be set global by genesisoperatingengine on the global django admin dashboard. so it should be a model and there should be a global WAEC GRADING MODEL OR SOMETHING OF THAT SORT. */}
                  {use_standards ? (
                    <>
                      <tr><td>80-100</td><td>P</td></tr>
                      <tr><td>70-79</td><td>AP</td></tr>
                      <tr><td>65-69</td><td>D</td></tr>
                      <tr><td>0-64</td><td>B</td></tr>
                    </>
                  ) : (
                    <>
                      <tr><td>80-100</td><td>1</td></tr>
                      <tr><td>75-79</td><td>2</td></tr>
                      <tr><td>70-74</td><td>3</td></tr>
                      <tr><td>65-69</td><td>4</td></tr>
                      <tr><td>60-64</td><td>5</td></tr>
                      <tr><td>55-59</td><td>6</td></tr>
                      <tr><td>50-54</td><td>7</td></tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>

            {/* Finance Summary */}
            {finance && (
              <div className="finance-summary-card">
                <h4>FINANCIAL STATUS</h4>
                <div className="finance-grid">
                  <div className="finance-row">
                    <span className="label">TERM BILLING:</span>
                    <span className="value">
                      {finance.currency} {(finance.term_billing ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="finance-row">
                    <span className="label">OUTSTANDING ARREARS:</span>
                    <span className={`value ${(finance.arrears ?? 0) > 0 ? 'debt' : 'clear'}`}>
                      {finance.currency} {(finance.arrears ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  {/* CREDIT should show only if credit balance exists */}
                  {(finance.credit_balance ?? 0) > 0 && (
                    <div className="finance-row">
                      <span className="label">CREDIT BALANCE:</span>
                      <span className="value clear" style={{ color: '#28a745' }}>
                        {finance.currency} {(finance.credit_balance ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
      )}
    </div>
  );
}

