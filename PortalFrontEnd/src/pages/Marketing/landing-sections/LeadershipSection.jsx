import React from 'react';
import { motion } from 'framer-motion';
import adminDashboardOverviewImg from '../../../assets/marketing/AD/admin_dashboard_overview.png';
import academicsCoreImg from '../../../assets/marketing/AD/ACADEMICS CORE.png';
import financeOversightImg from '../../../assets/marketing/AD/FINANCE OVERSIGHT DASHBOARD.png';

export default function LeadershipSection({ onImageZoom }) {
  return (
    <section className="leadership-section">
      <div className="story-section-shell leadership-story">
        <motion.div 
          className="story-section-heading leadership-heading"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <span className="section-kicker">Leadership view</span>
          <h2>The administrator sees the whole school without chasing every office.</h2>
          <p>
            GenesisOs gives leadership a live operating picture across academics,
            departments, finance, students, and institutional controls.
          </p>
        </motion.div>

        <div className="leadership-visual-grid">
          <motion.button 
            type="button" 
            className="leadership-main-screen" 
            onClick={() => onImageZoom(adminDashboardOverviewImg)}
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.2 }}
          >
            <img src={adminDashboardOverviewImg} alt="Admin dashboard overview" loading="lazy" />
            <span>Live school overview: totals, balances, classes, and operational signals.</span>
          </motion.button>

          <div className="leadership-side-story">
            <motion.button 
              type="button" 
              className="leadership-support-screen" 
              onClick={() => onImageZoom(academicsCoreImg)}
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.3 }}
            >
              <img src={academicsCoreImg} alt="Academics core dashboard" loading="lazy" />
              <span>Academic structure and departments stay visible.</span>
            </motion.button>
            
            <motion.button 
              type="button" 
              className="leadership-support-screen" 
              onClick={() => onImageZoom(financeOversightImg)}
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.4 }}
            >
              <img src={financeOversightImg} alt="Finance oversight dashboard" loading="lazy" />
              <span>Real-time financial visibility and control.</span>
            </motion.button>
          </div>
        </div>
      </div>
    </section>
  );
}
