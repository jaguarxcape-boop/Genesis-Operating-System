import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowUpRight,
  ChevronDown,
  CheckCircle2,
  Zap,
} from 'lucide-react';

import studentDashboardMp4 from '../../../assets/marketing/AD/motion ad/compressed/student_dashboard_big.mp4';
import studentDashboardWebm from '../../../assets/marketing/AD/motion ad/compressed/student_dashboard_big.webm';

// The verbs cycle to show what the AI actually does
const CYCLING_VERBS = [
  'runs your grades',
  'manages your fees',
  'promotes your students',
  'generates your reports',
  'tracks attendance',
  'reconciles your finances',
];

const TRUST_TICKS = [
  'Automated grading & promotion engine',
  'AI-generated report cards (GES/NaCCA)',
  'Real-time financial intelligence',
];

function CyclingVerb() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setIndex(prev => (prev + 1) % CYCLING_VERBS.length);
    }, 2200);
    return () => clearInterval(id);
  }, []);

  return (
    <span className="hero-cycling-verb-wrapper" aria-live="polite">
      <AnimatePresence mode="wait">
        <motion.span
          key={index}
          initial={{ opacity: 0, y: 12, filter: 'blur(4px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, y: -10, filter: 'blur(4px)' }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="hero-cycling-verb"
        >
          {CYCLING_VERBS[index]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export default function HeroSection({ onBookDemo }) {
  return (
    <>
      {/* HERO SECTION */}
      <section className="story-hero story-hero--below-announcement" id="product">

        <div className="story-hero-copy">

          {/* Badge */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.5 }}
            style={{
              display: 'flex',
              justifyContent: 'flex-start',
              marginBottom: '1.5rem',
              position: 'relative',
              zIndex: 10,
            }}
          >
            <div className="hero-ai-badge">
              <Zap size={13} />
              <span>Agentic AI</span>
              <span className="hero-ai-badge-divider" />
              <span>Built for GES/NaCCA Schools</span>
            </div>
          </motion.div>

          {/* Headline with cycling verb */}
          <motion.h1
            className="story-hero-title"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.6 }}
          >
            The AI that{' '}
            <CyclingVerb />.
          </motion.h1>

          {/* Sub-headline */}
          <motion.p
            className="story-hero-subtitle"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.32, duration: 0.6 }}
          >
            Genesis OS is an agentic AI system built for Ghanaian JHS, SHS, and Basic Schools.
            It automatically calculates grades, flags attendance anomalies, generates GES-compliant
            report cards, and reconciles school fees — without manual work.
          </motion.p>

          {/* CTA */}
          <motion.div
            className="story-hero-actions"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.42, duration: 0.6 }}
          >
            <button className="btn-primary btn-primary--hero" onClick={onBookDemo}>
              Request Your Free Setup <ArrowUpRight size={18} />
            </button>

            {/* Trust ticks */}
            <div className="hero-trust-ticks">
              {TRUST_TICKS.map(tick => (
                <div key={tick} className="hero-trust-tick">
                  <CheckCircle2 size={14} className="tick-icon" />
                  <span>{tick}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* Media */}
        <motion.div
          className="story-hero-media"
          initial={{ opacity: 0, y: 26 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.28, duration: 0.7 }}
        >
          <div className="story-media-label">Live Student Portal — used in schools today</div>
          <div className="story-youtube-crop" aria-label="Genesis OS student portal walkthrough">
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

        {/* Scroll hint */}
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
