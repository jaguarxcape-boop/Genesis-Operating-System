import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion'; // eslint-disable-line no-unused-vars

import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Grid2x2,
  GraduationCap,
  LayoutList,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useTitle } from '../../hooks/useTitle';
import { PATHS } from '../../routes/paths';
import './ReportCardTemplateGallery.css';

import { adminGetReportCardTemplates, adminGetReportCardTemplatePreview, adminSetReportCardTemplate } from '../../api/admin/report_cards';
import { getSubjects } from '../../api/admin/academics';
import useTenantStore from '../../store/tenantStore';
import useAcademicStore from '../../store/academicStore';
import '../Student/StudentReportCard.css';


const sections = [
  {
    id: 'official',
    title: 'Official Ghana Templates',
    description: 'Trusted foundations for public and mission schools.',
  },
  {
    id: 'popular',
    title: 'Popular Templates',
    description: 'Highly rated starting points with familiar layouts.',
  },
  {
    id: 'international',
    title: 'International Curriculum',
    description: 'Refined options for British and international programmes.',
  },
  {
    id: 'minimal',
    title: 'Minimal Designs',
    description: 'Clean, focused layouts for concise reporting.',
  },
  {
    id: 'modern',
    title: 'Modern Designs',
    description: 'Fresh compositions that feel premium and editorial.',
  },
  {
    id: 'community',
    title: 'Community Templates',
    description: 'Flexible templates designed for collaborative use.',
  },
];

const templates = [
  {
    id: 'standard-classic',
    name: 'Standard Classic',
    description: 'Traditional Ghana Basic School report card.',
    badge: 'Most Used',
    category: 'Classic',
    curriculum: 'National',
    orientation: 'Portrait',
    paperSize: 'A4',
    pages: 2,
    suitableFor: ['Basic School', 'Public School'],
    colors: ['#1d4ed8', '#0f766e', '#dbeafe'],
    features: ['Student Picture', 'QR Code', 'Remarks', 'Signatures', 'Attendance'],
    rating: 4.9,
    popularity: 'Most Used',
    tags: ['National', 'Public School', 'Classic'],
    section: 'official',
    accent: 'blue',
  },
  {
    id: 'student-modern',
    name: 'Student Portal Modern',
    description: 'Sleek, modern design optimized for digital viewing.',
    badge: 'Recommended',
    category: 'Modern',
    curriculum: 'International',
    orientation: 'Portrait',
    paperSize: 'A4',
    pages: 1,
    suitableFor: ['Basic School', 'International School'],
    colors: ['#0f172a', '#3b82f6', '#f1f5f9'],
    features: ['Clean Layout', 'Digital First', 'Finance Integration'],
    rating: 4.8,
    popularity: 'Trending',
    tags: ['Digital', 'Modern', 'Clean'],
    section: 'modern',
    accent: 'slate',
  },
];



const FALLBACK_SUBJECTS = [
  'Mathematics', 'English Language', 'Integrated Science', 'Social Studies',
  'ICT', 'French', 'Religious & Moral Ed.', 'Creative Arts',
];

const sortOptions = ['Newest', 'Most Popular', 'Alphabetical', 'Recently Updated', 'Highest Rated'];

/**
 * Realistic miniature report card preview.
 * Renders the school's logo, name, and actual subject rows.
 */
const ReportCardMockup = ({ subjects, schoolName, logoUrl, motto, contact, termLabel, yearLabel, large = false, a4 = false }) => {
  const maxRows = large ? 10 : 6;
  const displaySubjects = subjects.length > 0 ? subjects : FALLBACK_SUBJECTS;
  const visibleSubjects = displaySubjects.slice(0, maxRows);

  return (
    <div className={`mockup ${large ? 'mockup--large' : ''} ${a4 ? 'mockup--a4' : ''}`} aria-hidden="true">
      {/* 1. School Branding */}
      <div className="mockup__branding">
        <div className="mockup__logo">
          {logoUrl ? (
            <img src={logoUrl} alt="" />
          ) : (
            <GraduationCap size={large ? 32 : 14} />
          )}
        </div>
        <div className="mockup__school-details">
          <div className="mockup__school-name">{schoolName || 'MIGHTY HAND INTERNATIONAL SCHOOL'}</div>
          {motto && <div className="mockup__school-motto">{motto}</div>}
          {contact && <div className="mockup__school-contact">{contact}</div>}
        </div>
      </div>

      <div className="mockup__report-title">
        {termLabel ? `${termLabel.toUpperCase()} REPORT CARD` : 'TERMINAL REPORT CARD'}<br />
        <span className="mockup__academic-year">{`${yearLabel} Academic Year`}</span>
      </div>

      {/* 2. Student Information */}
      <div className="mockup__student-info">
        <div className="mockup__student-details">
          <div className="mockup__info-grid">
            <span><strong>Name:</strong> Emmanuel Owusu</span>
            <span><strong>Admission No:</strong> MHIS-2026-045</span>
            <span><strong>Gender:</strong> Male</span>
            <span><strong>Class:</strong> Basic 5 Gold</span>
            <span><strong>House:</strong> Blue House</span>
          </div>
        </div>
        <div className="mockup__student-photo">
          {large ? 'PHOTO' : ''}
        </div>
      </div>

      {/* 3. Academic Performance Table */}
      <div className="mockup__academic-table">
        <div className="mockup__table-head">
          <span className="mockup__col-subject">Subject</span>
          <span className="mockup__col-score">Class</span>
          <span className="mockup__col-score">Exam</span>
          <span className="mockup__col-score">Total</span>
          <span className="mockup__col-score">Grade</span>
          <span className="mockup__col-remark">Remark</span>
        </div>
        {visibleSubjects.map((subjectName, i) => {
          // Generate deterministic pseudo-random scores for realism
          const classScore = 20 + (i % 10);
          const examScore = 40 + (i * 3 % 20);
          const total = classScore + examScore;
          const grade = total >= 80 ? 'A' : total >= 70 ? 'B+' : total >= 60 ? 'B' : 'C';
          const remark = grade === 'A' ? 'Excellent' : grade === 'B+' ? 'Very Good' : grade === 'B' ? 'Good' : 'Credit';

          return (
            <div key={i} className="mockup__table-row">
              <span className="mockup__col-subject">{subjectName}</span>
              <span className="mockup__col-score">{classScore}</span>
              <span className="mockup__col-score">{examScore}</span>
              <span className="mockup__col-score"><strong>{total}</strong></span>
              <span className="mockup__col-score">{grade}</span>
              <span className="mockup__col-remark">{remark}</span>
            </div>
          )
        })}
      </div>

      {/* Sections 4-15 only show in large mode to save space on the cards */}
      {large && (
        <div className="mockup__large-details">

          <div className="mockup__two-col">
            {/* Left Column: Summary, Attendance, Conduct */}
            <div className="mockup__col-left">


              {/* 5. Attendance */}
              <div className="mockup__section">
                <div className="mockup__section-title">Attendance</div>
                <div className="mockup__summary-grid mockup__summary-grid--3">
                  <span>Opened: <strong>68</strong></span>
                  <span>Present: <strong>67</strong></span>
                  <span>Absent: <strong>1</strong></span>
                </div>
              </div>


            </div>

            {/* Right Column: Remarks, Promotion, Next Term */}
            <div className="mockup__col-right">
              {/* 8 & 9. Remarks */}
              <div className="mockup__section">
                <div className="mockup__section-title">Remarks</div>
                <div className="mockup__remark-box">
                  <strong>Class Teacher:</strong>
                  <p>Emmanuel is an intelligent and disciplined learner. He should continue reading regularly to improve vocabulary. Keep up the excellent work.</p>
                </div>
                <div className="mockup__remark-box">
                  <strong>Headteacher:</strong>
                  <p>Excellent academic performance. Maintain the momentum. Congratulations.</p>
                </div>
              </div>

            </div>
          </div>

          {/* 13. Authentication */}
          <div className="mockup__authentication">
            <div className="mockup__signature-block">
              <div className="mockup__sign-line"></div>
              <span>Class Teacher</span>
            </div>


            <div className="mockup__signature-block">
              <div className="mockup__sign-line"></div>
              <span>Headteacher</span>
            </div>
          </div>

          {/* 14. Grading Legend */}
          <div className="mockup__legend">
            <strong>Key:</strong> 80-100 A (Excellent), 70-79 B+ (Very Good), 60-69 B (Good), 50-59 C (Credit), 0-49 D (Needs Improvement)
          </div>

        </div>
      )}
    </div>
  );
};

const StudentPortalReportCardMockup = ({ subjects, schoolName, logoUrl, motto, contact, termLabel, yearLabel, large = false, a4 = false }) => {
  const maxRows = large ? 10 : 6;
  const displaySubjects = subjects.length > 0 ? subjects : FALLBACK_SUBJECTS;
  const visibleSubjects = displaySubjects.slice(0, maxRows);

  const getPseudoScore = (name, min, max) => {
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    const normalized = (Math.abs(hash) % 100) / 100;
    return Math.floor(normalized * (max - min + 1)) + min;
  };

  const getGrade = (score) => {
    if (score >= 80) return '1';
    if (score >= 70) return '2';
    if (score >= 65) return '3';
    if (score >= 60) return '4';
    return '5';
  };
  
  const getRemark = (score) => {
    if (score >= 80) return 'Excellent';
    if (score >= 70) return 'Very Good';
    if (score >= 65) return 'Good';
    if (score >= 60) return 'Credit';
    return 'Pass';
  };

  // ── A4 mode: render full-size, no scaling tricks. The modal surface scrolls.
  if (a4) {
    return (
      <div className="report-sheet-modern" aria-hidden="true" style={{ margin: 0 }}>
        <header className="report-header">
          <div className="header-top">
            <div className="school-logo">
              {logoUrl ? <img src={logoUrl} alt="" className="school-logo" /> : <GraduationCap size={48} />}
            </div>
            <div className="school-details">
              <h1 className="school-name">{schoolName || 'MIGHTY HAND INTERNATIONAL SCHOOL'}</h1>
              <p className="school-motto">{motto || "Knowledge • Discipline • Excellence"}</p>
              <div className="school-contact-info">
                <span>{contact || "P.O. Box 123 • Kasoa • 024 XXX XXXX"}</span>
              </div>
            </div>
            <div className="school-logo">
               {logoUrl ? <img src={logoUrl} alt="" className="school-logo" /> : <GraduationCap size={48} />}
            </div>
          </div>
          <div className="report-title-strip">
            <h2>TERMINAL REPORT SHEET</h2>
          </div>
        </header>

        <section className="report-student-info">
          <div className="info-grid">
            <div className="info-col">
              <div className="info-row"><span className="label">TERM:</span><span className="value">{termLabel ? termLabel.toUpperCase() : 'FIRST TERM'}</span></div>
              <div className="info-row"><span className="label">ACADEMIC YEAR:</span><span className="value">{yearLabel || '2026'}</span></div>
              <div className="info-row"><span className="label">END OF TERM:</span><span className="value">15 Dec 2026</span></div>
              <div className="info-row"><span className="label">NAME:</span><span className="value student-name">Emmanuel Owusu</span></div>
            </div>
            <div className="info-col">
              <div className="info-row"><span className="label">SEX:</span><span className="value">Male</span></div>
              <div className="info-row"><span className="label">ADM. NUMBER:</span><span className="value">MHIS-2026-045</span></div>
              <div className="info-row"><span className="label">CLASS:</span><span className="value">Basic 5 Gold</span></div>
              <div className="info-row"><span className="label">CLASS SIZE:</span><span className="value">37</span></div>
            </div>
          </div>
        </section>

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
              {visibleSubjects.map((sub, i) => {
                const subjectName = typeof sub === 'object' && sub !== null ? (sub.name || sub.subject_name || 'Subject') : String(sub);
                const totalScore = getPseudoScore(subjectName, 55, 95);
                const classScore = Math.floor(totalScore * 0.4);
                const examScore = totalScore - classScore;
                const grade = getGrade(totalScore);
                const remark = getRemark(totalScore);
                return (
                  <tr key={i}>
                    <td className="subject-name" data-label="Subject">{subjectName}</td>
                    <td data-label="Class Score">{classScore}</td>
                    <td data-label="Exam Score">{examScore}</td>
                    <td className="total-cell" data-label="Total Score">{totalScore}</td>
                    <td className="grade-cell" data-label="Grade">{grade}</td>
                    <td data-label="Position">{getPseudoScore(subjectName, 1, 37)}</td>
                    <td className="remark-cell" data-label="Remarks">{remark}</td>
                  </tr>
                );
              })}
              <tr className="aggregate-row">
                <td colSpan="3" className="agg-label">TOTAL AGGREGATE</td>
                <td className="agg-value">12</td>
                <td colSpan="3"></td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="report-footer-section">
          <div className="footer-left">
            <div className="remark-field"><span className="label">Attendance:</span><span className="value">64 days</span></div>
            <div className="remark-field"><span className="label">Conduct:</span><span className="value">Satisfactory</span></div>
            <div className="remark-field"><span className="label">Interest:</span><span className="value">Reading</span></div>
            <div className="remark-field u-block">
              <span className="label">Class Teacher's Remark:</span>
              <p className="value-wrap">Emmanuel is an intelligent and disciplined learner. Keep up the excellent work.</p>
            </div>
            <div className="remark-field"><span className="label">Class Teacher's Name:</span><span className="value">Mr. Daniel Osei</span></div>
            <div className="remark-field promoted"><span className="label">Promoted To:</span><span className="value highlight">Basic 6 Gold</span></div>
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
                <thead><tr><th>Score</th><th>Grade</th></tr></thead>
                <tbody>
                  <tr><td>80-100</td><td>1</td></tr>
                  <tr><td>75-79</td><td>2</td></tr>
                  <tr><td>70-74</td><td>3</td></tr>
                  <tr><td>65-69</td><td>4</td></tr>
                </tbody>
              </table>
            </div>
            <div className="finance-summary-card">
              <h4>FINANCIAL STATUS</h4>
              <div className="finance-grid">
                <div className="finance-row"><span className="label">TERM BILLING:</span><span className="value">GHS 1,200.00</span></div>
                <div className="finance-row"><span className="label">OUTSTANDING:</span><span className="value clear">GHS 0.00</span></div>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // ── Thumbnail / modal-preview mode: scale into a fixed container
  const scaleValue = large ? 0.55 : 0.35;
  const scaledWidthPx = 794 * scaleValue; // 210mm ≈ 794px at 96dpi
  const scaledHeightPx = 1123 * scaleValue; // 297mm ≈ 1123px at 96dpi
  const containerHeight = `${scaledHeightPx + (large ? 48 : 0)}px`;

  const sheetContent = (
    <div className="report-sheet-modern" style={{ width: '794px', minHeight: '1123px', margin: 0, borderRadius: 0 }}>
      <header className="report-header">
        <div className="header-top">
          <div className="school-logo">
            {logoUrl ? <img src={logoUrl} alt="" className="school-logo" /> : <GraduationCap size={48} />}
          </div>
          <div className="school-details">
            <h1 className="school-name">{schoolName || 'MIGHTY HAND INTERNATIONAL SCHOOL'}</h1>
            <p className="school-motto">{motto || "Knowledge • Discipline • Excellence"}</p>
            <div className="school-contact-info">
              <span>{contact || "P.O. Box 123 • Kasoa • 024 XXX XXXX"}</span>
            </div>
          </div>
          <div className="school-logo">
             {logoUrl ? <img src={logoUrl} alt="" className="school-logo" /> : <GraduationCap size={48} />}
          </div>
        </div>
        <div className="report-title-strip">
          <h2>TERMINAL REPORT SHEET</h2>
        </div>
      </header>

      <section className="report-student-info">
        <div className="info-grid">
          <div className="info-col">
            <div className="info-row"><span className="label">TERM:</span><span className="value">{termLabel ? termLabel.toUpperCase() : 'FIRST TERM'}</span></div>
            <div className="info-row"><span className="label">ACADEMIC YEAR:</span><span className="value">{yearLabel || '2026'}</span></div>
            <div className="info-row"><span className="label">END OF TERM:</span><span className="value">15 Dec 2026</span></div>
            <div className="info-row"><span className="label">NAME:</span><span className="value student-name">Emmanuel Owusu</span></div>
          </div>
          <div className="info-col">
            <div className="info-row"><span className="label">SEX:</span><span className="value">Male</span></div>
            <div className="info-row"><span className="label">ADM. NUMBER:</span><span className="value">MHIS-2026-045</span></div>
            <div className="info-row"><span className="label">CLASS:</span><span className="value">Basic 5 Gold</span></div>
            <div className="info-row"><span className="label">CLASS SIZE:</span><span className="value">37</span></div>
          </div>
        </div>
      </section>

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
            {visibleSubjects.map((sub, i) => {
              const subjectName = typeof sub === 'object' && sub !== null ? (sub.name || sub.subject_name || 'Subject') : String(sub);
              const totalScore = getPseudoScore(subjectName, 55, 95);
              const classScore = Math.floor(totalScore * 0.4);
              const examScore = totalScore - classScore;
              const grade = getGrade(totalScore);
              const remark = getRemark(totalScore);
              return (
                <tr key={i}>
                  <td className="subject-name" data-label="Subject">{subjectName}</td>
                  <td data-label="Class Score">{classScore}</td>
                  <td data-label="Exam Score">{examScore}</td>
                  <td className="total-cell" data-label="Total Score">{totalScore}</td>
                  <td className="grade-cell" data-label="Grade">{grade}</td>
                  <td data-label="Position">{getPseudoScore(subjectName, 1, 37)}</td>
                  <td className="remark-cell" data-label="Remarks">{remark}</td>
                </tr>
              );
            })}
            <tr className="aggregate-row">
              <td colSpan="3" className="agg-label">TOTAL AGGREGATE</td>
              <td className="agg-value">12</td>
              <td colSpan="3"></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="report-footer-section">
        <div className="footer-left">
          <div className="remark-field"><span className="label">Attendance:</span><span className="value">64 days</span></div>
          <div className="remark-field"><span className="label">Conduct:</span><span className="value">Satisfactory</span></div>
          <div className="remark-field"><span className="label">Interest:</span><span className="value">Reading</span></div>
          <div className="remark-field u-block">
            <span className="label">Class Teacher's Remark:</span>
            <p className="value-wrap">Emmanuel is an intelligent and disciplined learner. Keep up the excellent work.</p>
          </div>
          <div className="remark-field"><span className="label">Class Teacher's Name:</span><span className="value">Mr. Daniel Osei</span></div>
          <div className="remark-field promoted"><span className="label">Promoted To:</span><span className="value highlight">Basic 6 Gold</span></div>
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
              <thead><tr><th>Score</th><th>Grade</th></tr></thead>
              <tbody>
                <tr><td>80-100</td><td>1</td></tr>
                <tr><td>75-79</td><td>2</td></tr>
                <tr><td>70-74</td><td>3</td></tr>
                <tr><td>65-69</td><td>4</td></tr>
              </tbody>
            </table>
          </div>
          <div className="finance-summary-card">
            <h4>FINANCIAL STATUS</h4>
            <div className="finance-grid">
              <div className="finance-row"><span className="label">TERM BILLING:</span><span className="value">GHS 1,200.00</span></div>
              <div className="finance-row"><span className="label">OUTSTANDING:</span><span className="value clear">GHS 0.00</span></div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );

  return (
    <div
      className={`mockup ${large ? 'mockup--large' : ''}`}
      aria-hidden="true"
      style={{
        overflow: 'hidden',
        width: `${scaledWidthPx}px`,
        height: containerHeight,
        background: '#e2e8f0',
        borderRadius: '8px',
        position: 'relative',
        margin: '0 auto',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: large ? '12px' : '0',
          left: '0',
          transform: `scale(${scaleValue})`,
          transformOrigin: 'top left',
          width: '794px',
          pointerEvents: 'none',
        }}
      >
        {sheetContent}
      </div>
    </div>
  );
};


const ReportCardTemplateGallery = () => {
  useTitle('Report Card Templates');
  const navigate = useNavigate();
  const { schoolName, logoUrl, motto, address, phone, email } = useTenantStore();
  const { focusYearLabel, focusTermLabel, hydrateFocus } = useAcademicStore();
  const [isLoading, setIsLoading] = useState(true);
  // Loaded from backend (optional right now; UI still uses the built-in gallery templates)
  // Keep for future wiring; suppress lint for now since UI uses static gallery.
  const [templatesData, setTemplatesData] = useState([]);
  const [schoolSubjects, setSchoolSubjects] = useState([]);

  const [searchTerm, setSearchTerm] = useState('');

  // Fetch school subjects for the mockup preview
  useEffect(() => {
    let mounted = true;
    const loadSubjects = async () => {
      try {
        const res = await getSubjects();
        if (!mounted) return;
        const list = Array.isArray(res?.results) ? res.results : (Array.isArray(res) ? res : []);
        setSchoolSubjects(list.map((s) => s.name));
      } catch (e) {
        // Soft-fail: fallback subjects will be used
        console.error('Failed to load subjects for mockup:', e);
      }
    };
    loadSubjects();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      try {
        await hydrateFocus();
        const res = await adminGetReportCardTemplates();
        if (!mounted) return;
        const list = Array.isArray(res?.templates) ? res.templates : [];
        setTemplatesData(list);

        // Keep existing designer UX stable: default to a known template if present.
        if (list.length > 0) {
          const preferred = list.find((t) => t.id === (templates?.[0]?.id)) || list[0];
          if (preferred) setSelectedTemplate(preferred);
        }
      } catch (e) {
        // Soft-fail: keep existing hard-coded UI if backend isn't reachable.
        console.error('Failed to load report card templates:', e);
      } finally {
        if (mounted) setIsLoading(false);
      }
    };

    load();

    return () => {
      mounted = false;
    };
  }, []);

  const contactString = [address, phone, email].filter(Boolean).join(' • ');

  const [activeChip] = useState('All');
  const [curriculumFilter] = useState('All');
  const [categoryFilter] = useState('All');
  const [orientationFilter] = useState('All');
  const [paperSizeFilter] = useState('All');
  const [sortOrder, setSortOrder] = useState('Most Popular');
  const [viewMode, setViewMode] = useState('grid');
  const [selectedTemplate, setSelectedTemplate] = useState(templates[0]);
  const [previewTemplate, setPreviewTemplate] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isA4Preview, setIsA4Preview] = useState(false);
  const [message, setMessage] = useState('');

  const handleOpenPreview = async (template) => {
    setPreviewTemplate(template);
    setPreviewData(null);
    setIsA4Preview(false);
    setIsPreviewLoading(true);
    try {
      const data = await adminGetReportCardTemplatePreview({ templateId: template.id });
      setPreviewData(data);
    } catch (e) {
      console.error('Failed to load template preview details:', e);
    } finally {
      setIsPreviewLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => setIsLoading(false), 700);
    return () => window.clearTimeout(timer);
  }, []);

  const filteredTemplates = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const sourceTemplates = templatesData.length > 0 ? templatesData : templates;
    const result = sourceTemplates.filter((template) => {
      const chipMatch = activeChip === 'All'
        ? true
        : activeChip === 'Newest'
          ? template.badge === 'Recommended' || template.badge === 'Premium'
          : activeChip === 'Popular'
            ? template.badge === 'Most Used' || template.badge === 'Recommended'
            : activeChip === 'Modern'
              ? template.category === 'Modern'
              : activeChip === 'Minimal'
                ? template.category === 'Minimal'
                : activeChip === 'Basic School'
                  ? template.curriculum === 'Basic'
                  : activeChip === 'International'
                    ? template.curriculum === 'International' || template.curriculum === 'Cambridge'
                    : activeChip === 'Cambridge'
                      ? template.curriculum === 'Cambridge'
                      : activeChip === 'JHS'
                        ? template.suitableFor.some((value) => value.includes('JHS'))
                        : activeChip === 'SHS'
                          ? template.curriculum === 'SHS'
                          : activeChip === 'Montessori'
                            ? template.curriculum === 'Montessori'
                            : template.curriculum === activeChip ||
                            template.tags.some((tag) => tag.toLowerCase() === activeChip.toLowerCase()) ||
                            template.name.toLowerCase().includes(activeChip.toLowerCase());

      const queryMatch = !query || [template.name, template.description, template.category, template.curriculum, template.tags.join(' ')]
        .join(' ')
        .toLowerCase()
        .includes(query);

      const curriculumMatch = curriculumFilter === 'All' || template.curriculum === curriculumFilter;
      const categoryMatch = categoryFilter === 'All' || template.category === categoryFilter;
      const orientationMatch = orientationFilter === 'All' || template.orientation === orientationFilter;
      const paperMatch = paperSizeFilter === 'All' || template.paperSize === paperSizeFilter;

      return chipMatch && queryMatch && curriculumMatch && categoryMatch && orientationMatch && paperMatch;
    });

    const sorted = [...result].sort((a, b) => {
      switch (sortOrder) {
        case 'Alphabetical':
          return a.name.localeCompare(b.name);
        case 'Recently Updated':
          return b.pages - a.pages;
        case 'Highest Rated':
          return b.rating - a.rating;
        case 'Newest':
          return b.pages - a.pages;
        case 'Most Popular':
        default:
          return (b.rating * 10 + b.pages) - (a.rating * 10 + a.pages);
      }
    });

    return sorted;
  }, [activeChip, categoryFilter, curriculumFilter, orientationFilter, paperSizeFilter, searchTerm, sortOrder, templatesData]);

  const groupedSections = useMemo(() =>
    sections
      .map((section) => ({
        ...section,
        templates: filteredTemplates.filter((template) => template.section === section.id),
      }))
      .filter((section) => section.templates.length > 0),
    [filteredTemplates]
  );

  const [isSaving, setIsSaving] = useState(false);

  const handleSelectTemplate = (template) => {
    setSelectedTemplate(template);
  };

  const handleUseTemplate = async (template) => {
    if (!template) return;
    setIsSaving(true);
    try {
      await adminSetReportCardTemplate(template.id);
      setSelectedTemplate(template);
      setMessage(`"${template.name}" is now your active report card layout.`);
      setPreviewTemplate(null); // close modal if open
    } catch (err) {
      console.error("Failed to save template:", err);
      setMessage('Failed to save template. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleContinue = () => {
    if (!selectedTemplate) return;
    handleUseTemplate(selectedTemplate);
  };

  return (
    <div className="template-gallery-shell">
      {/* ── Header ── */}
      <header className="template-gallery-header">
        <div>
          <button
            type="button"
            className="ghost-button"
            onClick={() => navigate(PATHS.ADMIN.DASHBOARD)}
            aria-label="Back to dashboard"
          >
            <ArrowLeft size={15} />
            Back
          </button>
          <h1>Report Card Templates</h1>
          <p className="subtle-copy">
            Choose a professionally designed report card template to start designing your school's report card.
          </p>
        </div>
      </header>

      {/* ── Controls ── */}
      <section className="controls-card" aria-label="Template filters and controls">
        <div className="controls-row">
          <label className="search-field" htmlFor="template-search">
            <Search size={16} />
            <input
              id="template-search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search templates…"
              aria-label="Search templates"
            />
          </label>
        </div>
        <div className="controls-row secondary-row">
          <div className="view-controls">
            <label className="select-field compact-select">
              <span>Sort</span>
              <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}>
                {sortOptions.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
              <ChevronDown size={14} />
            </label>
            <div className="toggle-group" role="group" aria-label="View toggle">
              <button
                type="button"
                className={`toggle-btn ${viewMode === 'grid' ? 'toggle-btn--active' : ''}`}
                onClick={() => setViewMode('grid')}
                aria-pressed={viewMode === 'grid'}
              >
                <Grid2x2 size={14} />
              </button>
              <button
                type="button"
                className={`toggle-btn ${viewMode === 'list' ? 'toggle-btn--active' : ''}`}
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
              >
                <LayoutList size={14} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── Status Message ── */}
      {message ? <div className="inline-status" role="status">{message}</div> : null}

      {/* ── Content ── */}
      {isLoading ? (
        <div className="gallery-grid" role="status" aria-live="polite" aria-label="Loading templates">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="skeleton-card" aria-hidden="true">
              <div className="skeleton-preview" />
              <div className="skeleton-line wide" />
              <div className="skeleton-line" />
              <div className="skeleton-line short" />
            </div>
          ))}
        </div>
      ) : groupedSections.length === 0 ? (
        <div className="empty-state" role="status">
          <div className="empty-state__icon">
            <Search size={22} />
          </div>
          <h2>No templates found</h2>
          <p>Try adjusting your search or filters to find what you&rsquo;re looking for.</p>
        </div>
      ) : (
        groupedSections.map((section) => (
          <section key={section.id} className="gallery-section" aria-label={section.title}>
            <div className="section-heading">
              <div>
                <h2>{section.title}</h2>
                <p>{section.description}</p>
              </div>
            </div>
            <div className={`gallery-grid ${viewMode === 'list' ? 'gallery-grid--list' : ''}`}>
              {section.templates.map((template) => {
                const isSelected = selectedTemplate?.id === template.id;
                return (
                  <article
                    key={template.id}
                    className={`template-card ${isSelected ? 'template-card--selected' : ''}`}
                    tabIndex={0}
                    aria-label={`${template.name} template${isSelected ? ', selected' : ''}`}
                  >
                    {/* Preview area */}
                    <div className="template-card__preview">
                      {template.id === 'student-modern' ? (
                        <StudentPortalReportCardMockup
                          subjects={schoolSubjects}
                          schoolName={schoolName}
                          logoUrl={logoUrl}
                          motto={motto}
                          contact={contactString}
                          termLabel={focusTermLabel}
                          yearLabel={focusYearLabel}
                        />
                      ) : (
                        <ReportCardMockup
                          subjects={schoolSubjects}
                          schoolName={schoolName}
                          logoUrl={logoUrl}
                          motto={motto}
                          contact={contactString}
                          termLabel={focusTermLabel}
                          yearLabel={focusYearLabel}
                        />
                      )}
                    </div>

                    {/* Card content */}
                    <div className="template-card__content">
                      <div className="template-card__top">
                        <div>
                          <h3>{template.name}</h3>
                          <p>{template.description}</p>
                        </div>
                      </div>

                      <div className="template-card__meta">
                        <div className="meta-pill">{template.curriculum}</div>
                        <div className="meta-pill">{template.paperSize}</div>
                        <div className="meta-pill">{template.orientation}</div>
                      </div>

                      <div className="template-card__footer">
                        <div className="rating-row" aria-label={`Rated ${template.rating} out of 5`}>
                          <Star size={13} fill="currentColor" />
                          <span>{template.rating.toFixed(1)}</span>
                        </div>
                      </div>

                      <div className="template-card__actions">
                        <button
                          type="button"
                          className="secondary-action"
                          onClick={() => handleOpenPreview(template)}
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          className={`primary-action ${isSelected ? 'primary-action--selected' : ''}`}
                          onClick={() => handleSelectTemplate(template)}
                        >
                          {isSelected ? (
                            <>
                              <Check size={14} />
                              Selected
                            </>
                          ) : (
                            'Use Template'
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))
      )}

      {/* ── Preview Modal ── */}
      {createPortal(
        <AnimatePresence>
          {previewTemplate ? (
            <motion.div
              className="modal-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPreviewTemplate(null)}
              role="dialog"
              aria-labelledby="preview-title"
            >
              <motion.div
                className={`preview-modal ${isA4Preview ? 'preview-modal--a4' : ''}`}
                initial={{ y: 20, opacity: 0, scale: 0.95 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ y: -20, opacity: 0, scale: 0.95 }}
                transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className={`preview-modal__hero ${isA4Preview ? 'preview-modal__hero--a4' : ''}`}>
                  {/* Left — Visual Preview */}
                  <div className="preview-modal__surface">
                    {previewTemplate?.id === 'student-modern' ? (
                    <StudentPortalReportCardMockup
                      subjects={schoolSubjects}
                      schoolName={schoolName}
                      logoUrl={logoUrl}
                      motto={motto}
                      contact={contactString}
                      termLabel={focusTermLabel}
                      yearLabel={focusYearLabel}
                      large={true}
                      a4={isA4Preview}
                    />
                  ) : (
                    <ReportCardMockup
                      subjects={schoolSubjects}
                      schoolName={schoolName}
                      logoUrl={logoUrl}
                      motto={motto}
                      contact={contactString}
                      termLabel={focusTermLabel}
                      yearLabel={focusYearLabel}
                      large={true}
                      a4={isA4Preview}
                    />
                  )}
                  </div>

                  {/* Right — Details */}
                  {!isA4Preview && (
                    <div className="preview-modal__details">
                      <div className="preview-modal__header">
                        <div>
                          <p className="eyebrow">Template Preview</p>
                          <h2 id="preview-title">{previewTemplate.name}</h2>
                        </div>
                        <button
                          type="button"
                          className="modal-close"
                          onClick={() => setPreviewTemplate(null)}
                          aria-label="Close preview"
                        >
                          <X size={18} />
                        </button>
                      </div>

                      <p className="preview-copy">{previewTemplate.description}</p>

                      <div className="detail-grid">
                        <div>
                          <span>Curriculum</span>
                          <strong>{previewTemplate.curriculum}</strong>
                        </div>
                        <div>
                          <span>Paper Size</span>
                          <strong>{previewTemplate.paperSize}</strong>
                        </div>
                        <div>
                          <span>Orientation</span>
                          <strong>{previewTemplate.orientation}</strong>
                        </div>
                        <div>
                          <span>Pages</span>
                          <strong>{previewTemplate.pages}</strong>
                        </div>
                        <div>
                          <span>Category</span>
                          <strong>{previewTemplate.category}</strong>
                        </div>
                        <div>
                          <span>Suitable For</span>
                          <strong>{previewTemplate.suitableFor?.join(', ') || '—'}</strong>
                        </div>
                      </div>

                      <div className="detail-section">
                        <h3>Features</h3>
                        {isPreviewLoading ? (
                          <div className="preview-loading-spinner">
                            <Sparkles className="animate-spin" size={14} />
                            Loading…
                          </div>
                        ) : previewData ? (
                          <div className="capabilities-tags">
                            {previewData.capabilities && previewData.capabilities.length > 0 ? (
                              previewData.capabilities.map((cap) => (
                                <span key={cap} className="capability-tag">
                                  <Check size={11} /> {cap.replace('_', ' ')}
                                </span>
                              ))
                            ) : (
                              <span className="no-data">No special capabilities defined</span>
                            )}
                          </div>
                        ) : (
                          <ul>
                            {previewTemplate.features?.map((feature) => (
                              <li key={feature}><Check size={14} /> {feature}</li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {previewData && (
                        <details className="detail-section detail-accordion">
                          <summary className="detail-accordion-summary">
                            <h3>Developer Information</h3>
                            <span className="accordion-hint">Click to expand template placeholders</span>
                          </summary>
                          <div className="placeholders-grid">
                            {previewData.schema?.placeholders ? (
                              Object.entries(previewData.schema.placeholders).map(([key, val]) => (
                                <div key={key} className="placeholder-item">
                                  <span className="placeholder-key">{key.replace('_', ' ')}</span>
                                  <code className="placeholder-value">{val}</code>
                                </div>
                              ))
                            ) : (
                              <span className="no-data">No placeholders defined</span>
                            )}
                          </div>
                        </details>
                      )}

                      <div className="preview-modal__actions">
                        <button
                          type="button"
                          className="secondary-action"
                          onClick={() => setIsA4Preview(true)}
                        >
                          Print Preview
                        </button>
                        <button
                          type="button"
                          className="secondary-action"
                          onClick={() => setPreviewTemplate(null)}
                        >
                          Close
                        </button>
                        <button
                          type="button"
                          className="primary-action"
                          onClick={() => handleUseTemplate(previewTemplate)}
                          disabled={isSaving}
                        >
                          {isSaving ? 'Saving...' : 'Use Template'}
                        </button>
                      </div>
                    </div>
                  )}
                  {isA4Preview && (
                    <div style={{ position: 'absolute', top: '16px', right: '16px', display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        className="secondary-action"
                        onClick={() => setIsA4Preview(false)}
                      >
                        Exit Print Preview
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body
      )}

      {/* ── Sticky Footer ── */}
      <div className="sticky-actions" role="region" aria-label="Template actions">
        {selectedTemplate && (
          <span style={{ marginRight: 'auto', fontSize: '0.813rem', color: 'var(--g-text-secondary)', fontWeight: 500 }}>
            Selected: <strong style={{ color: 'var(--g-text)' }}>{selectedTemplate.name}</strong>
          </span>
        )}
        <button
          type="button"
          className="secondary-action"
          onClick={() => selectedTemplate && handleOpenPreview(selectedTemplate)}
          disabled={!selectedTemplate}
        >
          Preview
        </button>
        <button
          type="button"
          className="primary-action"
          onClick={handleContinue}
          disabled={!selectedTemplate || isSaving}
        >
          {isSaving ? 'Saving...' : 'Save & Continue →'}
        </button>
      </div>
    </div>
  );
};

export default ReportCardTemplateGallery;
