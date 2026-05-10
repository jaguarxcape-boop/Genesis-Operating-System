import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  HelpCircle, 
  ChevronDown, 
  ChevronUp, 
  Zap, 
  BookOpen, 
  ShieldCheck, 
  CreditCard,
  User,
  Settings,
  Search,
  MessageCircle,
  ExternalLink
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PATHS } from '../../routes/paths';
import { useAuthStore } from '../../store/authStore';
import GlassCard from '../../components/Common/GlassCard';
import './FAQPage.css';

const FAQPage = () => {
  const { user } = useAuthStore();
  const userRole = user?.role || 'STUDENT';

  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [expandedId, setExpandedId] = useState(null);

  const allCategories = [
    { id: 'ALL', name: 'All Topics', icon: <HelpCircle size={18}/> },
    { id: 'ADMIN', name: 'Administrators', icon: <Settings size={18}/> },
    { id: 'TEACHER', name: 'Teachers', icon: <BookOpen size={18}/> },
    { id: 'STUDENT', name: 'Students & Parents', icon: <User size={18}/> },
    { id: 'FINANCE', name: 'Finance & Billing', icon: <CreditCard size={18}/> },
    { id: 'SECURITY', name: 'Security & Access', icon: <ShieldCheck size={18}/> },
  ];

  const categories = allCategories.filter(cat => {
    if (userRole === 'ADMIN') return true;
    if (userRole === 'TEACHER') return ['ALL', 'TEACHER', 'SECURITY'].includes(cat.id);
    if (userRole === 'STUDENT') return ['ALL', 'STUDENT', 'FINANCE', 'SECURITY'].includes(cat.id);
    return cat.id === 'ALL';
  });

  const faqs = [
    // Administrator FAQs
    {
      id: 1,
      category: 'ADMIN',
      question: "How do I activate a new Academic Year or Term?",
      answer: (
        <>
          Navigate to <Link to={PATHS.ADMIN.LIFECYCLE} className="faq-link">Academic Operations</Link>. 
          Click 'Add Year' to create the session. Once created, click 'Set Active' on the desired year. 
          Note: You can only have one active year at a time.
        </>
      )
    },
    {
      id: 2,
      category: 'ADMIN',
      question: "How do I promote students to the next class?",
      answer: (
        <>
          Go to <Link to={PATHS.ADMIN.ENROLLMENTS} className="faq-link">Enrollment Hub</Link> and select the 
          'Promotions' tab. Select the source class and destination year.
        </>
      )
    },
    {
      id: 3,
      category: 'FINANCE',
      question: "Why are my Finance cards showing GH₵ 0 after setting fees?",
      answer: (
        <>
          Fee structures are 'templates.' To actually charge students, you must go to the 
          <Link to={PATHS.ADMIN.FINANCE_BASE} className="faq-link">Financial Hub</Link> and click 
          'Deploy Billing'. This generates the invoices for all active students.
        </>
      )
    },
    {
      id: 4,
      category: 'FINANCE',
      question: "Can I undo a billing deployment?",
      answer: (
        <>
          Currently, billing is an irreversible audit-logged event. However, you can use the 
          'Institutional Ledger' in the <Link to={PATHS.ADMIN.FINANCE_BASE} className="faq-link">Financial Hub</Link> 
          to record 'Adjustments' for individual students.
        </>
      )
    },
    
    // Teacher FAQs
    {
      id: 5,
      category: 'TEACHER',
      question: "How do I use the 'Magic Fill' feature for grades?",
      answer: (
        <>
          Open any subject from your <Link to={PATHS.TEACHER.ASSIGNMENTS} className="faq-link">Classes & Subjects</Link> page. 
          You will see a purple gradient button labeled 'Magic Fill.'
        </>
      )
    },
    {
      id: 6,
      category: 'TEACHER',
      question: "When do grades become 'Complete' in the system?",
      answer: "A grade entry is marked as 'Complete' only when all components (Test 1, Test 2, Group Work, Project, and Exam) have been filled."
    },
    {
      id: 7,
      category: 'TEACHER',
      question: "How do I record weekly attendance?",
      answer: (
        <>
          Go to your <Link to={PATHS.TEACHER.ASSIGNMENTS} className="faq-link">Classes & Subjects</Link> page and click 
          the 'Attendance' icon next to your class. Select the desired week to start recording.
        </>
      )
    },

    // Student/Parent FAQs
    {
      id: 8,
      category: 'STUDENT',
      question: "Where can I view my termly report card?",
      answer: (
        <>
          Log in and go to <Link to={PATHS.STUDENT.REPORT_CARD_ACTIVE} className="faq-link">Report Cards</Link>. 
          If the school has released the results, a 'Download PDF' button will appear.
        </>
      )
    },
    {
      id: 9,
      category: 'STUDENT',
      question: "How do I check my outstanding balance?",
      answer: (
        <>
          The <Link to={PATHS.STUDENT.FINANCE} className="faq-link">Finance & Payments</Link> tab shows your total debt. 
          You can click 'View Ledger' to see every individual invoice.
        </>
      )
    },

    // Security FAQs
    {
      id: 10,
      category: 'SECURITY',
      question: "I forgot my password, what should I do?",
      answer: "Click 'Forgot Password' on the login screen. An OTP (One-Time Password) will be sent to your registered email or phone."
    },
    {
      id: 11,
      category: 'SECURITY',
      question: "Can multiple teachers edit the same grade sheet?",
      answer: (
        <>
          Only the teacher explicitly assigned in the <Link to={PATHS.ADMIN.ACADEMICS_BASE} className="faq-link">Academics Core</Link> 
          can edit the grades. However, Administrators have global override permissions.
        </>
      )
    },
    {
      id: 12,
      category: 'ADMIN',
      question: "Why is student/staff registration locked?",
      answer: (
        <>
          Personnel enrollment is restricted until the institutional foundation is ready. 
          You must have at least one <strong>Department</strong>, one <strong>Class (Form)</strong>, and at least one <strong>Subject</strong> defined in the 
          <Link to={PATHS.ADMIN.ACADEMICS_BASE} className="faq-link">Academics Core</Link> before registration unlocks.
        </>
      )
    }
  ];

  const filteredFaqs = faqs.filter(faq => {
    // Role-based visibility check
    const isVisibleToRole = (
      userRole === 'ADMIN' || 
      (userRole === 'TEACHER' && ['TEACHER', 'SECURITY'].includes(faq.category)) ||
      (userRole === 'STUDENT' && ['STUDENT', 'FINANCE', 'SECURITY'].includes(faq.category))
    );

    if (!isVisibleToRole) return false;

    const questionText = faq.question.toLowerCase();
    const matchesSearch = questionText.includes(searchTerm.toLowerCase()) || 
                         (typeof faq.answer === 'string' && faq.answer.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesCategory = activeCategory === 'ALL' || faq.category === activeCategory;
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
          <h1>How can we help you today?</h1>
          <p>Find quick answers to common questions about the St. Francis School Portal.</p>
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
              {categories.map(cat => (
                <button 
                  key={cat.id}
                  className={`category-item ${activeCategory === cat.id ? 'active' : ''}`}
                  onClick={() => setActiveCategory(cat.id)}
                >
                  <span className="icon">{cat.icon}</span>
                  <span className="name">{cat.name}</span>
                  {activeCategory === cat.id && <motion.div layoutId="cat-active" className="active-indicator" />}
                </button>
              ))}
            </div>

            <GlassCard className="contact-support-card">
              <MessageCircle className="u-mb-4" size={24} color="var(--accent-blue)"/>
              <h4>Still need help?</h4>
              <p>Can't find the answer you're looking for? Reach out to our technical team.</p>
              <button className="btn-support">Contact Support</button>
            </GlassCard>
          </div>
        </aside>

        <main className="faq-main">
          <div className="faq-results-count">
            Showing {filteredFaqs.length} results
          </div>

          <div className="accordion-list">
            {filteredFaqs.map(faq => (
              <GlassCard key={faq.id} className={`faq-item ${expandedId === faq.id ? 'expanded' : ''}`}>
                <button 
                  className="faq-trigger"
                  onClick={() => setExpandedId(expandedId === faq.id ? null : faq.id)}
                >
                  <div className="q-content">
                    <span className={`cat-tag ${faq.category.toLowerCase()}`}>{faq.category}</span>
                    <span className="question">{faq.question}</span>
                  </div>
                  <div className="icon">
                    {expandedId === faq.id ? <ChevronUp size={20}/> : <ChevronDown size={20}/>}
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
                <Search size={48} className="u-mb-4" color="var(--text-muted-v2)"/>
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
