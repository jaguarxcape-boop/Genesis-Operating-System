import React, { useState } from 'react';
import { 
  BarChart3, 
  BookOpen, 
  LineChart,
  Users
} from 'lucide-react';
import MockSessions from '../Admin/MockSessions';
import MockAnalytics from '../Admin/MockAnalytics';
import MockStudentProgress from '../Admin/MockStudentProgress';
import '../Admin/MockExamManager.css';
  
export default function TeacherMockExamManager() {
  const [activeTab, setActiveTab] = useState('sessions'); // Default to sessions

  return (
    <div className="mock-manager-container">
      <header className="mock-header-premium">
        <div className="header-info">
          <div className="icon-wrapper">
            <BarChart3 size={28} />
          </div>
          <div className="text-wrapper">
            <h1>Mock Examination Dashboard</h1>
            <p>Analyze performance patterns and track student readiness within your department and assigned classes.</p>
          </div>
        </div>
      </header>

      <div className="mock-tabs">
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
        {activeTab === 'sessions' && <MockSessions readOnly={true} />}
        {activeTab === 'analytics' && <MockAnalytics />}
        {activeTab === 'student-progress' && <MockStudentProgress />}
      </div>
    </div>
  );
}
