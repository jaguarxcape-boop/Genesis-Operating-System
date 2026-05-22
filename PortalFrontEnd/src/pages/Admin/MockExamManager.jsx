import React, { useState } from 'react';
import { 
  BarChart3, 
  Settings, 
  BookOpen, 
  FileSpreadsheet, 
  LineChart,
  Users
} from 'lucide-react';
import MockGradingSetup from './MockGradingSetup';
import MockSessions from './MockSessions';
import MockAnalytics from './MockAnalytics';
import MockStudentProgress from './MockStudentProgress';
import './MockExamManager.css';

export default function MockExamManager() {
  const [activeTab, setActiveTab] = useState('sessions'); // Default to sessions for easier workflow

  return (
    <div className="mock-manager-container">
      <header className="mock-header-premium">
        <div className="header-info">
          <div className="icon-wrapper">
            <BarChart3 size={28} />
          </div>
          <div className="text-wrapper">
            <h1>Mock Examination Hub</h1>
            <p>Analyze performance patterns and track student readiness for external exams.</p>
          </div>
        </div>
      </header>

      <div className="mock-tabs">
        <div 
          className={`mock-tab ${activeTab === 'grading' ? 'active' : ''}`}
          onClick={() => setActiveTab('grading')}
        >
          <Settings size={18} />
          Grading Scale
        </div>
        <div 
          className={`mock-tab ${activeTab === 'sessions' ? 'active' : ''}`}
          onClick={() => setActiveTab('sessions')}
        >
          <BookOpen size={18} />
          Mock Sessions
        </div>
        <div 
          className={`mock-tab ${activeTab === 'analytics' ? 'active' : ''}`}
          onClick={() => setActiveTab('analytics')}
        >
          <LineChart size={18} />
          Performance Insights
        </div>
        <div 
          className={`mock-tab ${activeTab === 'student-progress' ? 'active' : ''}`}
          onClick={() => setActiveTab('student-progress')}
        >
          <Users size={18} />
          Student Progress
        </div>
      </div>

      <div className="mock-content">
        {activeTab === 'grading' && <MockGradingSetup />}
        {activeTab === 'sessions' && <MockSessions />}
        {activeTab === 'analytics' && <MockAnalytics />}
        {activeTab === 'student-progress' && <MockStudentProgress />}
      </div>
    </div>
  );
}
