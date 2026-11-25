import React, { useEffect, useRef, useState } from 'react';
import { Home, Plus, BookOpen, CheckSquare, Settings, Menu, X } from 'lucide-react';
import styles from './styles/components.module.css';
import tokens from './styles/tokens.module.css';
import ConfigWizard from './components/ConfigWizard';
import GenerationProgress from './components/GenerationProgress';
import QuestionLibrary from './components/QuestionLibrary';
import QuestionEditor from './components/QuestionEditor';
import ApprovalDashboard from './components/ApprovalDashboard';
import { scrollToElement } from './utils/scroll';

/**
 * AICoach - Main container for WAEC question generation system
 * Manages navigation between features: Config Wizard, Generation Progress, Library, Editor, Approval
 */
export default function AICoach() {
  const [currentView, setCurrentView] = useState('home'); // 'home', 'config', 'progress', 'library', 'approval'
  const [activeBatchId, setActiveBatchId] = useState(null);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [isNavOpen, setIsNavOpen] = useState(false);
  const mainContentRef = useRef(null);

  useEffect(() => {
    scrollToElement(mainContentRef.current);
  }, [currentView]);

  const handleConfigComplete = (config) => {
    setActiveBatchId(config.id);
    setCurrentView('progress');
  };

  const handleProgressComplete = () => {
    setCurrentView('library');
  };

  return (
    <div className={`${tokens.tokens} ${styles.staffShell}`}>
      <button
        type="button"
        className={`${styles.staffNavToggle} ${isNavOpen ? styles.staffNavToggleOpen : ''}`}
        aria-label={isNavOpen ? 'Close navigation' : 'Open navigation'}
        aria-expanded={isNavOpen}
        aria-controls="staff-ai-coach-navigation"
        onClick={() => setIsNavOpen((open) => !open)}
      >
        {isNavOpen ? <X size={20} /> : <Menu size={20} />}
      </button>
      {isNavOpen && <button type="button" className={styles.staffNavBackdrop} aria-label="Close navigation" onClick={() => setIsNavOpen(false)} />}
      {/* Navigation Sidebar */}
      <nav
        id="staff-ai-coach-navigation"
        className={`${styles.staffSidebar} ${isNavOpen ? styles.staffSidebarOpen : ''}`}
        style={{
          background: 'var(--learn-surface)',
          borderRight: '1px solid var(--learn-border)',
          padding: '20px',
        }}
      >
        <div style={{ marginBottom: '40px' }}>
          <h1 style={{ margin: 0, fontSize: 'var(--text-lg)', fontWeight: '700', color: 'var(--learn-accent)' }}>
            Genesis AI Coach
          </h1>
          <p style={{ margin: '4px 0 0 0', fontSize: 'var(--text-xs)', color: 'var(--learn-muted)' }}>
            WAEC Question Generator
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {[
            { id: 'home', label: 'Dashboard', icon: Home },
            { id: 'config', label: 'New Generation', icon: Plus },
            { id: 'library', label: 'Question Library', icon: BookOpen },
            { id: 'approval', label: 'Approvals', icon: CheckSquare },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => { setCurrentView(id); setIsNavOpen(false); }}
              style={{
                padding: '12px 16px',
                background: currentView === id ? 'var(--learn-accent)' : 'transparent',
                color: currentView === id ? 'white' : 'var(--learn-text)',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                fontSize: 'var(--text-sm)',
                fontWeight: currentView === id ? '600' : '500',
                transition: 'all var(--duration-base) var(--ease-out)',
              }}
              onMouseEnter={(e) => {
                if (currentView !== id) {
                  e.currentTarget.style.background = 'var(--learn-surface-raised)';
                }
              }}
              onMouseLeave={(e) => {
                if (currentView !== id) {
                  e.currentTarget.style.background = 'transparent';
                }
              }}
              aria-label={label}
            >
              <Icon size={20} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Info Box */}
        <div
          style={{
            marginTop: '40px',
            padding: '16px',
            background: 'var(--learn-accent-soft)',
            borderRadius: '8px',
            borderLeft: '4px solid var(--learn-accent)',
          }}
        >
          <h4 style={{ margin: '0 0 8px 0', fontSize: 'var(--text-xs)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Need Help?
          </h4>
          <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--learn-text)', lineHeight: '1.5' }}>
            Questions must test critical thinking (Bloom Level 3+). All questions are validated against WAEC standards.
          </p>
        </div>
      </nav>

      {/* Main Content */}
      <main
        ref={mainContentRef}
        className={styles.staffMain}
      >
        {currentView === 'home' && <Dashboard onNavigate={setCurrentView} />}
        {currentView === 'config' && <ConfigWizard onComplete={handleConfigComplete} />}
        {currentView === 'progress' && activeBatchId && (
          <GenerationProgress configId={activeBatchId} onComplete={handleProgressComplete} />
        )}
        {currentView === 'library' && <QuestionLibrary batchId={activeBatchId} />}
        {currentView === 'approval' && <ApprovalDashboard />}
      </main>

      {/* Question Editor Modal */}
      {editingQuestion && (
        <QuestionEditor
          question={editingQuestion}
          isOpen={true}
          onClose={() => setEditingQuestion(null)}
          onSave={(updated) => {
            setEditingQuestion(null);
          }}
        />
      )}
    </div>
  );
}

/**
 * Dashboard - Welcome screen with quick actions
 */
function Dashboard({ onNavigate }) {
  return (
    <div style={{ padding: '40px' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
        {/* Hero Section */}
        <div style={{ marginBottom: '60px' }}>
          <h1
            style={{
              margin: '0 0 16px 0',
              fontSize: 'clamp(2rem, 5vw, 3rem)',
              fontWeight: '700',
              lineHeight: '1.2',
            }}
          >
            Welcome to Genesis AI Coach
          </h1>
          <p
            style={{
              margin: 0,
              fontSize: 'var(--text-lg)',
              color: 'var(--learn-muted)',
              maxWidth: '600px',
            }}
          >
            Generate WAEC-standard objective questions that test critical thinking and deep learning.
          </p>
        </div>

        {/* Quick Actions Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '24px',
            marginBottom: '60px',
          }}
        >
          {[
            {
              title: 'Create New Generation',
              description: 'Start the guided workflow to generate questions',
              action: () => onNavigate('config'),
              icon: Plus,
              color: 'var(--learn-accent)',
            },
            {
              title: 'Browse Questions',
              description: 'View, edit, and organize your question library',
              action: () => onNavigate('library'),
              icon: BookOpen,
              color: '#10b981',
            },
            {
              title: 'Review Approvals',
              description: 'Bulk approve or reject questions',
              action: () => onNavigate('approval'),
              icon: CheckSquare,
              color: '#f59e0b',
            },
          ].map(({ title, description, action, icon: Icon, color }, idx) => (
            <div
              key={idx}
              onClick={action}
              style={{
                padding: '24px',
                background: 'var(--learn-surface-raised)',
                borderRadius: '12px',
                border: '1px solid var(--learn-border)',
                cursor: 'pointer',
                transition: 'all var(--duration-base) var(--ease-out)',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'var(--learn-surface)';
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.borderColor = color;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'var(--learn-surface-raised)';
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.borderColor = 'var(--learn-border)';
              }}
            >
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '8px',
                  background: color + '20',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: color,
                }}
              >
                <Icon size={24} />
              </div>
              <div>
                <h3 style={{ margin: '0 0 8px 0', fontSize: 'var(--text-base)', fontWeight: '600' }}>
                  {title}
                </h3>
                <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--learn-muted)' }}>
                  {description}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Features Section */}
        <div
          style={{
            padding: '32px',
            background: 'var(--learn-surface-raised)',
            borderRadius: '12px',
            border: '1px solid var(--learn-border)',
          }}
        >
          <h2 style={{ margin: '0 0 24px 0', fontSize: 'var(--text-xl)', fontWeight: '700' }}>
            Key Features
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
              gap: '24px',
            }}
          >
            {[
              {
                title: 'WAEC-Aligned Questions',
                description: 'All questions follow official WAEC writing standards and cognitive demand levels',
              },
              {
                title: 'Curriculum-Mapped',
                description: 'Questions are generated from your curriculum indicators and learning outcomes',
              },
              {
                title: 'Critical Thinking Focus',
                description: 'Minimum Bloom Level 3 (Apply) ensures questions test deep understanding',
              },
              {
                title: 'Quality Validation',
                description: 'Automated checks validate clarity, plausibility, and educational value',
              },
              {
                title: 'Batch Generation',
                description: 'Generate up to 40 questions at once with consistent parameters',
              },
              {
                title: 'Review & Edit',
                description: 'Edit questions, adjust parameters, and approve before use',
              },
            ].map(({ title, description }, idx) => (
              <div key={idx} style={{ display: 'flex', gap: '12px' }}>
                <div
                  style={{
                    width: '24px',
                    height: '24px',
                    minWidth: '24px',
                    borderRadius: '6px',
                    background: 'var(--learn-accent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'white',
                    fontSize: 'var(--text-xs)',
                    fontWeight: '700',
                  }}
                >
                  ✓
                </div>
                <div>
                  <h4 style={{ margin: '0 0 4px 0', fontSize: 'var(--text-sm)', fontWeight: '600' }}>
                    {title}
                  </h4>
                  <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--learn-muted)' }}>
                    {description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div style={{ marginTop: '40px', textAlign: 'center' }}>
          <button
            onClick={() => onNavigate('config')}
            style={{
              padding: '16px 32px',
              background: 'var(--learn-accent)',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              fontWeight: '700',
              fontSize: 'var(--text-base)',
              transition: 'all var(--duration-base) var(--ease-out)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '12px',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-2px)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)';
            }}
          >
            <Plus size={20} />
            Get Started Now
          </button>
        </div>
      </div>
    </div>
  );
}
