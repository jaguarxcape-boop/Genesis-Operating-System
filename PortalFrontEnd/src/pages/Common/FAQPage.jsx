import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HelpCircle,
  ChevronDown,
  ChevronUp,
  BookOpen,
  ShieldCheck,
  CreditCard,
  User,
  Settings,
  Search,
  MessageCircle,
  Users,
  CalendarCheck,
  FileText,
  ClipboardList,
  Archive,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PATHS } from '../../routes/paths';
import { useAuthStore } from '../../store/authStore';
import useTenantStore from '../../store/tenantStore';
import GlassCard from '../../components/Common/GlassCard';
import './FAQPage.css';

const hasAnyPermission = (user, permissions = []) => {
  if (!permissions.length) return true;
  if (!user) return false;
  if (user.role === 'ADMIN' || user.is_superuser) return true;
  const userPermissions = user.permissions || [];
  return permissions.some((permission) => userPermissions.includes(permission));
};

const isAssignedTo = (user, audiences = []) => {
  if (!audiences.length) return true;
  if (!user) return audiences.includes('PUBLIC');
  if (user.role === 'ADMIN' || user.is_superuser) return true;
  return audiences.includes(user.role);
};

const getRoleContextLabel = (user) => {
  if (!user) return 'Guest';
  if (user.role === 'ADMIN' || user.is_superuser) return 'Administrator';
  if (user.role === 'STAFF') {
    return user.custom_roles?.[0] || user.staff_profile?.designation || user.role_display || 'Staff';
  }
  return user.role_display || user.role || 'User';
};

const categoryDefinitions = [
  { id: 'ALL', name: 'Relevant to Me', icon: <HelpCircle size={18} /> },
  { id: 'GETTING_STARTED', name: 'Getting Started', icon: <Settings size={18} /> },
  { id: 'PEOPLE', name: 'People & Roles', icon: <Users size={18} /> },
  { id: 'ACADEMICS', name: 'Academics', icon: <BookOpen size={18} /> },
  { id: 'ATTENDANCE', name: 'Attendance', icon: <CalendarCheck size={18} /> },
  { id: 'GRADING', name: 'Grades & Reports', icon: <FileText size={18} /> },
  { id: 'FINANCE', name: 'Finance & Billing', icon: <CreditCard size={18} /> },
  { id: 'STUDENT', name: 'Student Portal', icon: <User size={18} /> },
  { id: 'DISCIPLINE', name: 'Discipline', icon: <ClipboardList size={18} /> },
  { id: 'ARCHIVES', name: 'Archives', icon: <Archive size={18} /> },
  { id: 'SECURITY', name: 'Security & Access', icon: <ShieldCheck size={18} /> },
];

const supportEntries = [
  {
    id: 'admin-setup-foundation',
    category: 'GETTING_STARTED',
    audiences: ['ADMIN'],
    question: 'What should I set up before enrolling users?',
    answer: (
      <>
        Complete the institutional setup first: school identity, academic year, departments, classes, subjects, and grading rules.
        Personnel and student registration depends on those foundations being ready.
      </>
    ),
  },
  {
    id: 'admin-school-identity',
    category: 'GETTING_STARTED',
    audiences: ['ADMIN'],
    permissions: ['accounts.manage_school_settings'],
    question: 'Where do I update the school name, logo, colors, or contact details?',
    answer: (
      <>
        Go to your setup/profile area and keep the official school identity current. This information powers portal branding,
        documents, report cards, receipts, and the browser title.
      </>
    ),
  },
  {
    id: 'admin-people-approval',
    category: 'PEOPLE',
    audiences: ['ADMIN', 'STAFF'],
    permissions: ['accounts.manage_users_roles', 'students.manage_student_records', 'staff.manage_staff_records'],
    question: 'How do I approve new students or staff?',
    answer: (
      <>
        Open <Link to={PATHS.ADMIN.PEOPLE_BASE} className="faq-link">People & Identity</Link>, review pending requests,
        then approve only users whose identity, role, and school context are correct.
      </>
    ),
  },
  {
    id: 'admin-role-permissions',
    category: 'PEOPLE',
    audiences: ['ADMIN', 'STAFF'],
    permissions: ['accounts.manage_users_roles'],
    question: 'How should I assign support and portal access to staff?',
    answer: (
      <>
        Use <Link to={PATHS.ADMIN.ROLES} className="faq-link">Role Definitions</Link> and permissions to match each staff member&apos;s job.
        Finance users should receive finance permissions, academic users should receive academic permissions, and records users should
        receive student or staff record permissions.
      </>
    ),
  },
  {
    id: 'admin-academic-core',
    category: 'ACADEMICS',
    audiences: ['ADMIN', 'STAFF'],
    permissions: ['academics.manage_academics', 'academics.manage_curriculum', 'academics.manage_academic_calendar'],
    question: 'Where do I manage departments, classes, subjects, and academic settings?',
    answer: (
      <>
        Use <Link to={PATHS.ADMIN.ACADEMICS_BASE} className="faq-link">Academic Core</Link> for curriculum structure and
        <Link to={PATHS.ADMIN.GRADING_SETTINGS} className="faq-link"> Grading Settings</Link> for assessment rules.
      </>
    ),
  },
  {
    id: 'admin-assignments',
    category: 'ACADEMICS',
    audiences: ['ADMIN', 'STAFF'],
    permissions: ['academics.manage_timetables', 'staff.manage_staff_assignments'],
    question: 'How do I assign teachers to subjects or classes?',
    answer: (
      <>
        Open <Link to={PATHS.ADMIN.ASSIGNMENTS} className="faq-link">Timetables & Assignments</Link>. Assign a teacher to the
        correct subject and class before expecting that staff member to enter grades or attendance.
      </>
    ),
  },
  {
    id: 'staff-assignments',
    category: 'ACADEMICS',
    audiences: ['STAFF'],
    question: 'Where do teachers find assigned classes and subjects?',
    answer: (
      <>
        Go to <Link to={PATHS.STAFF.ASSIGNMENTS} className="faq-link">Classes & Subjects</Link>. If a subject is missing, ask an
        administrator or academic lead to check the assignment setup.
      </>
    ),
  },
  {
    id: 'staff-oversight',
    category: 'ACADEMICS',
    audiences: ['STAFF'],
    permissions: ['accounts.manage_users_roles', 'students.manage_student_records', 'staff.manage_staff_records'],
    question: 'Why do I see oversight or admissions tools as a staff member?',
    answer: (
      <>
        Staff access is permission-based. If your custom role includes leadership, admissions, student-records, or staff-records
        permissions, your support page and sidebar will include those operational guides.
      </>
    ),
  },
  {
    id: 'attendance-teacher',
    category: 'ATTENDANCE',
    audiences: ['STAFF'],
    question: 'How do I record class attendance?',
    answer: (
      <>
        From <Link to={PATHS.STAFF.ASSIGNMENTS} className="faq-link">Classes & Subjects</Link>, open the attendance action for the
        relevant class. Attendance can only be recorded against open school calendar days.
      </>
    ),
  },
  {
    id: 'attendance-admin-review',
    category: 'ATTENDANCE',
    audiences: ['ADMIN', 'STAFF'],
    permissions: ['academics.manage_academics', 'students.manage_student_records'],
    question: 'Where can administrators review attendance issues?',
    answer: (
      <>
        Use <Link to={PATHS.ADMIN.ATTENDANCE_REVIEW} className="faq-link">Attendance Review</Link> to monitor records that need
        administrative attention and to keep attendance tied to the active academic calendar.
      </>
    ),
  },
  {
    id: 'grades-entry',
    category: 'GRADING',
    audiences: ['STAFF'],
    question: 'When is a grade sheet complete?',
    answer: 'A grade sheet is complete only when every configured assessment component for the subject has been entered and saved.',
  },
  {
    id: 'grades-results-release',
    category: 'GRADING',
    audiences: ['ADMIN', 'STAFF'],
    permissions: ['academics.manage_academics', 'finance.manage_student_accounts', 'students.manage_student_records'],
    question: 'Why can some students not see released results?',
    answer: (
      <>
        Result visibility can depend on academic release status and finance clearance. Check
        <Link to={PATHS.ADMIN.RESULTS_CLEARANCE} className="faq-link"> Results Clearance</Link> if a student&apos;s report is withheld.
      </>
    ),
  },
  {
    id: 'report-card-templates',
    category: 'GRADING',
    audiences: ['ADMIN', 'STAFF'],
    permissions: ['academics.manage_academics'],
    question: 'Where do I configure report card layouts?',
    answer: (
      <>
        Use <Link to={PATHS.ADMIN.REPORT_CARD_TEMPLATES} className="faq-link">Report Card Templates</Link>. The selected template
        controls how student report cards render in the portal.
      </>
    ),
  },
  {
    id: 'student-report-card',
    category: 'STUDENT',
    audiences: ['STUDENT', 'PARENT'],
    question: 'Where can I view a report card?',
    answer: (
      <>
        Open <Link to={PATHS.STUDENT.REPORT_CARD_ACTIVE} className="faq-link">Report Cards</Link>. If the school has released the
        results and the account is cleared, the current report card will be available.
      </>
    ),
  },
  {
    id: 'student-results',
    category: 'STUDENT',
    audiences: ['STUDENT', 'PARENT'],
    question: 'Where can I check results and remarks?',
    answer: (
      <>
        Use <Link to={PATHS.STUDENT.RESULTS} className="faq-link">Results</Link> for scores and
        <Link to={PATHS.STUDENT.REMARKS} className="faq-link"> Remarks</Link> for teacher comments when those records have been released.
      </>
    ),
  },
  {
    id: 'student-profile-correction',
    category: 'STUDENT',
    audiences: ['STUDENT', 'PARENT'],
    question: 'How do I correct a student profile mistake?',
    answer: 'Students cannot directly edit official profile details. Contact the school administration so records can be corrected by an authorized user.',
  },
  {
    id: 'finance-dashboard',
    category: 'FINANCE',
    audiences: ['ADMIN', 'STAFF'],
    permissions: ['finance.view_dashboard', 'finance.manage_billing', 'finance.manage_collections', 'finance.view_student_accounts'],
    question: 'Where do finance users start?',
    answer: (
      <>
        Open <Link to={PATHS.ADMIN.FINANCE_HUB} className="faq-link">Finance Hub</Link>. It groups billing, collections,
        student accounts, reporting, cash, and payment gateway workflows according to your permissions.
      </>
    ),
  },
  {
    id: 'finance-fee-structures',
    category: 'FINANCE',
    audiences: ['ADMIN', 'STAFF'],
    permissions: ['finance.view_fee_structures', 'finance.manage_billing'],
    question: 'Why do fee structures not immediately create student debt?',
    answer: (
      <>
        Fee structures are billing templates. After defining them in
        <Link to={PATHS.ADMIN.FINANCE_FEE_STRUCTURES} className="faq-link"> Fee Structures</Link>, billing must be deployed before
        charges appear on student accounts.
      </>
    ),
  },
  {
    id: 'finance-payment-recording',
    category: 'FINANCE',
    audiences: ['ADMIN', 'STAFF'],
    permissions: ['finance.record_payment', 'finance.manage_collections', 'finance.view_payments'],
    question: 'Where do I record or confirm payments?',
    answer: (
      <>
        Use <Link to={PATHS.ADMIN.FINANCE_PAYMENTS} className="faq-link">Payments</Link> for the payment ledger and
        <Link to={PATHS.ADMIN.FINANCE_CASHIER} className="faq-link"> Cashier Sessions</Link> when collections need a controlled cashier workflow.
      </>
    ),
  },
  {
    id: 'finance-reports',
    category: 'FINANCE',
    audiences: ['ADMIN', 'STAFF'],
    permissions: ['finance.view_reports', 'finance.view_trial_balance', 'finance.view_income_statement', 'finance.view_balance_sheet'],
    question: 'Where are financial reports?',
    answer: (
      <>
        Open <Link to={PATHS.ADMIN.FINANCE_REPORTS} className="faq-link">Finance Reports</Link>. Advanced accounting reports only
        appear when the school has the relevant finance configuration and your role has report permissions.
      </>
    ),
  },
  {
    id: 'student-finance',
    category: 'FINANCE',
    audiences: ['STUDENT', 'PARENT'],
    question: 'How do students or parents check balances?',
    answer: (
      <>
        Open <Link to={PATHS.STUDENT.FINANCE} className="faq-link">Finance & Payments</Link> to view balances, invoices, and payment
        history available to the account.
      </>
    ),
  },
  {
    id: 'discipline-records',
    category: 'DISCIPLINE',
    audiences: ['ADMIN', 'STAFF'],
    permissions: ['students.manage_student_discipline'],
    question: 'Where do I manage disciplinary records?',
    answer: (
      <>
        Use <Link to={PATHS.ADMIN.DISCIPLINARY} className="faq-link">Disciplinary Hub</Link>. Discipline support is shown only to
        users whose role can manage student discipline.
      </>
    ),
  },
  {
    id: 'archives',
    category: 'ARCHIVES',
    audiences: ['ADMIN', 'STAFF'],
    permissions: ['academics.manage_academics', 'students.manage_student_records', 'finance.view_reports'],
    question: 'Where can I find archived academic years?',
    answer: (
      <>
        Open <Link to={PATHS.ADMIN.ARCHIVES_BASE} className="faq-link">Archives</Link> to review closed academic-year records when
        your role has archive-related academic, records, or finance access.
      </>
    ),
  },
  {
    id: 'security-password',
    category: 'SECURITY',
    audiences: ['ADMIN', 'STAFF', 'STUDENT', 'PARENT', 'SALES', 'AMBASSADOR'],
    question: 'I forgot my password. What should I do?',
    
    answer: 'Contact the school administrator',
  },
  {
    id: 'security-access-missing',
    category: 'SECURITY',
    audiences: ['ADMIN', 'STAFF', 'STUDENT', 'PARENT'],
    question: 'Why can I not see a page or feature?',
    answer: 'Access is based on your school role and assigned permissions. Ask an administrator to review your role if a feature is part of your job but does not appear.',
  },
  {
    id: 'security-logs',
    category: 'SECURITY',
    audiences: ['ADMIN', 'STAFF'],
    permissions: ['accounts.view_security_logs'],
    question: 'Where are security logs reviewed?',
    answer: (
      <>
        Open <Link to={PATHS.ADMIN.SECURITY_LOGS} className="faq-link">Security Logs</Link>. This support content is only shown to
        users with security-log access.
      </>
    ),
  },
];

const FAQPage = () => {
  const { user } = useAuthStore();
  const { schoolName } = useTenantStore();
  const currentSchoolName = schoolName && !['GenesisOs', 'GenesisOs Internal'].includes(schoolName)
    ? schoolName
    : 'your school';
  const roleContext = getRoleContextLabel(user);

  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [expandedId, setExpandedId] = useState(null);

  const visibleFaqs = useMemo(() => (
    supportEntries.filter((entry) => (
      isAssignedTo(user, entry.audiences) && hasAnyPermission(user, entry.permissions)
    ))
  ), [user]);

  const categories = useMemo(() => {
    const visibleCategoryIds = new Set(visibleFaqs.map((faq) => faq.category));
    return categoryDefinitions.filter((category) => (
      category.id === 'ALL' || visibleCategoryIds.has(category.id)
    ));
  }, [visibleFaqs]);

  const effectiveActiveCategory = categories.some((category) => category.id === activeCategory)
    ? activeCategory
    : 'ALL';

  const filteredFaqs = visibleFaqs.filter((faq) => {
    const questionText = faq.question.toLowerCase();
    const answerText = typeof faq.answer === 'string' ? faq.answer.toLowerCase() : '';
    const searchText = searchTerm.toLowerCase();
    const matchesSearch = questionText.includes(searchText) || answerText.includes(searchText);
    const matchesCategory = effectiveActiveCategory === 'ALL' || faq.category === effectiveActiveCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="faq-container-v2">
      <header className="faq-header">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="header-content"
        >
          <div className="badge-premium">Support Hub</div>
          <h1>{currentSchoolName} Support</h1>
          <p>
            Showing help for {roleContext}. Topics are grouped by the features your role can use.
          </p>
        </motion.div>

        <div className="search-wrapper-v2">
          <div className="search-box-v2 elite">
            <Search size={20} className="search-icon" />
            <input
              type="text"
              placeholder="Search for questions, keywords, or guides..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && <button className="clear-btn" onClick={() => setSearchTerm('')}>Clear</button>}
          </div>
        </div>
      </header>

      <div className="faq-content">
        <aside className="category-sidebar">
          <div className="sidebar-sticky">
            <h3>Categories</h3>
            <div className="category-list">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  className={`category-item ${effectiveActiveCategory === cat.id ? 'active' : ''}`}
                  onClick={() => setActiveCategory(cat.id)}
                >
                  <span className="icon">{cat.icon}</span>
                  <span className="name">{cat.name}</span>
                  {effectiveActiveCategory === cat.id && <motion.div layoutId="cat-active" className="active-indicator" />}
                </button>
              ))}
            </div>

            <GlassCard className="contact-support-card">
              <MessageCircle className="u-mb-4" size={24} color="var(--accent-blue)" />
              <h4>Still need help?</h4>
              <p>Contact support with your school name, role, page, and what you were trying to do.</p>
              <a className="btn-support" href={PATHS.EXTERNAL.WHATSAPP_SUPPORT} target="_blank" rel="noreferrer">
                Contact Support
              </a>
            </GlassCard>
          </div>
        </aside>

        <main className="faq-main">
          <div className="faq-results-count">
            Showing {filteredFaqs.length} results for {roleContext}
          </div>

          <div className="accordion-list">
            {filteredFaqs.map((faq) => (
              <GlassCard key={faq.id} className={`faq-item ${expandedId === faq.id ? 'expanded' : ''}`}>
                <button
                  className="faq-trigger"
                  onClick={() => setExpandedId(expandedId === faq.id ? null : faq.id)}
                >
                  <div className="q-content">
                    <span className={`cat-tag ${faq.category.toLowerCase()}`}>{faq.category.replace('_', ' ')}</span>
                    <span className="question">{faq.question}</span>
                  </div>
                  <div className="icon">
                    {expandedId === faq.id ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                  </div>
                </button>

                <AnimatePresence>
                  {expandedId === faq.id && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="faq-body"
                    >
                      <div className="answer-text">
                        {faq.answer}
                      </div>
                      <div className="faq-footer">
                        <span>Was this helpful?</span>
                        <div className="feedback-btns">
                          <button>Yes</button>
                          <button>No</button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </GlassCard>
            ))}

            {filteredFaqs.length === 0 && (
              <div className="empty-state">
                <Search size={48} className="u-mb-4" color="var(--text-muted-v2)" />
                <h3>No results found</h3>
                <p>Try different keywords or browse the categories on the left.</p>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

export default FAQPage;
