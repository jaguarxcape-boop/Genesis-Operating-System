import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, CheckCircle2, ArrowRight, 
  Building2, Calendar, Library, Users, 
  Network, GraduationCap 
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import PremiumButton from '../Common/PremiumButton';
import { PATHS } from '../../routes/paths';
import './SetupGuideSidebar.css';

const SetupGuideSidebar = ({ isOpen, onClose, roadmap, readiness }) => {
  const navigate = useNavigate();

  const groups = [
    {
      id: 'foundation',
      title: 'Institutional Foundation',
      icon: <Building2 size={20} className="guide-group-icon guide-group-icon--foundation" />,
      items: [
        { id: 'logo', label: 'Institutional Logo', ready: roadmap?.logo_ready, path: PATHS.ADMIN.SETUP_WIZARD },
        { id: 'identity', label: 'Identity & Motto', ready: roadmap?.id_ready, path: PATHS.ADMIN.SETUP_WIZARD },
        { id: 'contact', label: 'Contact Details', ready: roadmap?.contact_ready, path: PATHS.ADMIN.SETUP_WIZARD }
      ]
    },
    {
      id: 'temporal',
      title: 'Temporal Infrastructure',
      icon: <Calendar size={20} className="guide-group-icon guide-group-icon--temporal" />,
      items: [
        { id: 'year', label: 'Initialize Academic Year', ready: roadmap?.year_ready, path: PATHS.ADMIN.ACADEMICS_BASE + '?tab=years' },
        { id: 'term', label: 'Select Active Term', ready: roadmap?.term_ready, path: PATHS.ADMIN.ACADEMICS_BASE + '?tab=years' }
      ]
    },
    {
      id: 'academic',
      title: 'Academic Structure',
      icon: <Library size={20} className="guide-group-icon guide-group-icon--academic" />,
      items: [
        { id: 'depts', label: 'Define Departments', ready: roadmap?.depts_ready, path: PATHS.ADMIN.ACADEMICS_BASE + '?tab=depts' },
        { id: 'forms', label: 'Register Classes', ready: roadmap?.forms_ready, path: PATHS.ADMIN.ACADEMICS_BASE + '?tab=forms' },
        { id: 'subjects', label: 'Deploy Subjects', ready: roadmap?.subjects_ready, path: PATHS.ADMIN.ACADEMICS_BASE + '?tab=subjects' }
      ]
    },
    {
      id: 'governance',
      title: 'Governance & Staff',
      icon: <Users size={20} className="guide-group-icon guide-group-icon--governance" />,
      items: [
        { id: 'staff', label: 'Onboard Teachers', ready: roadmap?.staff_ready, path: PATHS.ADMIN.PEOPLE_BASE + '?tab=staff' },
        { id: 'hods', label: 'Appoint HODs', ready: roadmap?.hods_ready, path: PATHS.ADMIN.ACADEMICS_BASE + '?tab=depts' },
        { id: 'tutors', label: 'Assign Class Tutors', ready: roadmap?.tutors_ready, path: PATHS.ADMIN.ACADEMICS_BASE + '?tab=forms' }
      ]
    },
    {
      id: 'operations',
      title: 'Operational Protocols',
      icon: <Network size={20} className="guide-group-icon guide-group-icon--operations" />,
      items: [
        { id: 'grading', label: 'Grading Weighting', ready: roadmap?.grading_ready, path: PATHS.ADMIN.GRADING_SETTINGS },
        { id: 'mapping', label: 'Course Assignments', ready: roadmap?.assignments_ready, path: PATHS.ADMIN.ASSIGNMENTS }
      ]
    },

    {
      id: 'population',
      title: 'Institutional Population',
      icon: <GraduationCap size={20} className="guide-group-icon guide-group-icon--population" />,
      items: [
        { id: 'students', label: 'Register Students', ready: roadmap?.students_ready, path: PATHS.ADMIN.PEOPLE_BASE + '?tab=students' },
        { id: 'enrollment', label: 'Class Placement', ready: roadmap?.enrollment_ready, path: PATHS.ADMIN.ENROLLMENTS }
      ]
    }
  ];

  const sidebarVariants = {
    open: { x: 0, transition: { type: 'spring', damping: 30, stiffness: 300 } },
    closed: { x: '100%', transition: { type: 'spring', damping: 30, stiffness: 300 } }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Overlay */}
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="setup-guide-overlay"
          />

          {/* Sidebar */}
          <motion.div 
            variants={sidebarVariants}
            initial="closed"
            animate="open"
            exit="closed"
            className="setup-guide-sidebar"
          >
            <div className="guide-header">
              <div>
                <h2 className="guide-title">Genesis <span className="u-text-gradient-imperial">Sequence</span></h2>
                <div className="guide-progress-row">
                    <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${readiness}%` }} />
                    </div>
                    <span className="progress-text">{readiness}% Complete</span>
                </div>
              </div>
              <button onClick={onClose} className="guide-close-btn">
                <X size={20} />
              </button>
            </div>

            <div className="guide-content">
              <p className="guide-intro">Calibrate your institutional pillars in order of precedence.</p>
              
              <div className="groups-container">
                {groups.map((group, gIdx) => (
                  <div key={group.id} className="genesis-group">
                    <div className="group-header">
                      <div className="group-step-num">{gIdx + 1}</div>
                      <div className="group-icon-frame">{group.icon}</div>
                      <h4 className="group-title">{group.title}</h4>
                      {group.items.every(i => i.ready) && <CheckCircle2 size={16} className="guide-complete-check" />}
                    </div>
                    <div className="group-items">
                      {group.items.map(item => (
                        <div 
                          key={item.id} 
                          className={`genesis-item ${item.ready ? 'ready' : ''}`}
                          onClick={() => { navigate(item.path); onClose(); }}
                        >
                          <div className="item-checkbox">
                            {item.ready ? (
                                <div className="checked-box"><CheckCircle2 className="u-w-3-5 u-h-3-5" /></div>
                            ) : (
                                <div className="empty-box" />
                            )}
                          </div>
                          <span className="item-label">{item.label}</span>
                          <ArrowRight size={12} className="item-arrow" />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="guide-footer">
               <PremiumButton variant="glass" fullWidth onClick={onClose}>
                 Pause Genesis Sequence
               </PremiumButton>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default SetupGuideSidebar;


