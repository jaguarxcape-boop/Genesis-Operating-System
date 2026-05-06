import React from 'react';
import { motion } from 'framer-motion';

const ReadinessGauge = ({ score = 0, label = "Institutional Readiness" }) => {
  const radius = 80;
  const strokeWidth = 10;
  const circumference = 2 * Math.PI * radius;
  
  // 240 degree gauge (from -210 to 30)
  const angleStart = -210;
  const angleEnd = 30;
  const arcLength = 240;
  
  // Calculate stroke dasharray for the arc
  const arcStrokeLength = (arcLength / 360) * circumference;
  const progressOffset = arcStrokeLength - (score / 100) * arcStrokeLength;

  return (
    <div className="u-flex u-flex-col u-items-center u-justify-center u-relative u-p-2">
      <div className="u-relative u-w-40 u-h-32">
        <svg viewBox="0 0 200 160" className="u-w-full u-h-full">
          <defs>
            <linearGradient id="readinessGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#06b6d4" />
            </linearGradient>
            <filter id="glow">
               <feGaussianBlur stdDeviation="3" result="coloredBlur" />
               <feMerge>
                  <feMergeNode in="coloredBlur" />
                  <feMergeNode in="SourceGraphic" />
               </feMerge>
            </filter>
          </defs>

          {/* Track Arc */}
          <path
            d={`M 40 140 A 80 80 0 1 1 160 140`}
            fill="none"
            stroke="rgba(255,255,255,0.05)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />

          {/* Progress Arc */}
          <motion.path
            d={`M 40 140 A 80 80 0 1 1 160 140`}
            fill="none"
            stroke="url(#readinessGradient)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            filter="url(#glow)"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: score / 100 }}
            transition={{ duration: 1.5, ease: "easeOut" }}
          />

          {/* Scale Markers (Optional/Decorative) */}
          {[0, 25, 50, 75, 100].map(val => {
             const angle = -210 + (val / 100) * 240;
             const x1 = 100 + 70 * Math.cos((angle * Math.PI) / 180);
             const y1 = 100 + 70 * Math.sin((angle * Math.PI) / 180);
             const x2 = 100 + 75 * Math.cos((angle * Math.PI) / 180);
             const y2 = 100 + 75 * Math.sin((angle * Math.PI) / 180);
             return <line key={val} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,0.1)" strokeWidth="1" />;
          })}
        </svg>

        {/* Center Text Area */}
        <div className="u-absolute u-inset-0 u-flex u-flex-col u-items-center u-justify-end u-pb-4">
          <motion.span 
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="u-text-3xl u-font-bold u-text-white u-tracking-tighter"
          >
            {score}%
          </motion.span>
          <span className="u-text-9px u-text-white-50 u-uppercase u-font-bold u-tracking-02em u-mt-1">READINESS</span>
        </div>
      </div>
      
      <p className="u-mt-2 u-text-10px u-font-bold u-text-white-40 u-tracking-widest u-uppercase">
        {label}
      </p>
    </div>
  );
};

export default ReadinessGauge;

