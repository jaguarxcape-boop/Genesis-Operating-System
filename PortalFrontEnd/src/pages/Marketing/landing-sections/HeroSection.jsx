import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ShieldCheck,
  Globe,
  ArrowUpRight,
  Fingerprint,
  School,
  GraduationCap,
  ChevronRight,
  ChevronDown,
  MessageCircle,
  Maximize2,
  BookOpen,
  CalendarDays,
  FileText,
} from 'lucide-react';
import Logo from '../../../components/Common/Logo';

import studentDashboardMp4 from '../../../assets/marketing/AD/motion ad/compressed/student_dashboard_big.mp4';
import studentDashboardWebm from '../../../assets/marketing/AD/motion ad/compressed/student_dashboard_big.webm';

const MotionDiv = motion.div;

export default function HeroSection({ onBookDemo }) {
  return (
    <>
{/* HERO SECTION */}

<section className="story-hero" id="product">

  <div className="story-hero-copy">
   
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.6 }}
        style={{
          display: 'flex',
          justifyContent: 'flex-start',
          marginBottom: '1.5rem',
          position: 'relative',
          zIndex: 10
        }}
      >
        <div style={{
          background: 'rgba(30, 30, 30, 0.9)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border: '1px solid rgba(0, 0, 0, 0.1)',
          borderRadius: '9999px',
          padding: '8px 20px',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '10px',
          boxShadow: '0 10px 30px rgba(0, 0, 0, 0.08)'
        }}>
          <div style={{
            background: 'rgba(230, 100, 60, 0.15)',
            padding: '4px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <School size={14} color="#E6643C" />
          </div>
          <span style={{
            color: '#F9F6F0',
            fontWeight: '500',
            fontSize: '0.85rem',
            letterSpacing: '0.5px'
          }}>
            The ultimate school management system built for, with, and by schools
          </span>
        </div>
      </motion.div>

    <motion.h1
      className="story-hero-title"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.5 }}
    >
      Run your school from one connected system.
    </motion.h1>

    <motion.p
      className="story-hero-subtitle"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.24 }}
    >
      GenesisOs connects academics, finance, attendance, student records,
      reporting, and leadership oversight in one secure platform for Ghanaian schools.
    </motion.p>

    <motion.div
      className="story-hero-actions"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.32 }}
    >
      <button className="btn-primary btn-primary--hero" onClick={onBookDemo}>
        Get Free Access<ArrowUpRight size={18} />
      </button>
  
    </motion.div>

 
  </div>
  <motion.div
    className="story-hero-media"
    initial={{ opacity: 0, y: 26 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay: 0.28 }}
  >
    <div className="story-media-label">Student Portal for Parents and Students</div>
    <div className="story-youtube-crop" aria-label="GenesisOs student portal production walkthrough">
      <video 
        autoPlay 
        muted 
        loop 
        playsInline 
        preload="auto" 
        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
      >
        <source src={studentDashboardWebm} type="video/webm" />
        <source src={studentDashboardMp4} type="video/mp4" />
      </video>
    </div>
  </motion.div>

  <motion.div
    className="hero-scroll-hint"
    animate={{ y: [0, 8, 0] }}
    transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
  >
    <ChevronDown size={22} />
  </motion.div>
</section>
    </>
  );
}
