import React, { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ChevronRight, FileText, Users, Layers, ShieldCheck, Lock, Globe, Fingerprint, User, CalendarDays, BookOpen, WalletCards, Activity, Search } from 'lucide-react';

// AD Imports
import academicsCoreImg from '../../assets/marketing/AD/ACADEMICS CORE.png';
import financeOversightImg from '../../assets/marketing/AD/FINANCE OVERSIGHT DASHBOARD.png';
import gradesEntryImg from '../../assets/marketing/AD/GRADES ENTRY.png';
import financeReportImg from '../../assets/marketing/AD/FINANCE REPORT HUB.png';

export const SceneOneToFour = () => {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });

  const s1Opacity = useTransform(scrollYProgress, [0, 0.1, 0.15], [1, 1, 0]);
  const s2Opacity = useTransform(scrollYProgress, [0.15, 0.2, 0.35, 0.4], [0, 1, 1, 0]);
  const s3Opacity = useTransform(scrollYProgress, [0.4, 0.45, 0.6, 0.65], [0, 1, 1, 0]);
  const s4Opacity = useTransform(scrollYProgress, [0.65, 0.7, 0.9, 1], [0, 1, 1, 0]);
  const s4Scale = useTransform(scrollYProgress, [0.65, 0.9], [0.8, 1]);

  return (
    <div ref={ref} style={{ height: "400vh", position: "relative", background: "#020617", color: "white" }}>
      <div className="cinematic-sticky-container">
        
        {/* Scene 1 */}
        <motion.div style={{ opacity: s1Opacity, position: 'absolute', textAlign: 'center' }} className="cinematic-scene-inner">
          <h2 className="cinematic-huge">A school never stops moving.</h2>
        </motion.div>

        {/* Scene 2 */}
        <motion.div style={{ opacity: s2Opacity, position: 'absolute', width: '100%', maxWidth: '800px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2rem' }} className="cinematic-scene-inner">
           <p className="cinematic-statement" style={{ textAlign: 'center' }}>Every day, your school generates thousands of pieces of information.</p>
        </motion.div>

        {/* Scene 3 */}
        <motion.div style={{ opacity: s3Opacity, position: 'absolute', textAlign: 'center' }} className="cinematic-scene-inner">
          <h2 className="cinematic-huge" style={{ color: '#94a3b8' }}>The problem isn't the information.</h2>
          <h2 className="cinematic-huge u-mt-4">It's keeping everything connected.</h2>
        </motion.div>

        {/* Scene 4 */}
        <motion.div style={{ opacity: s4Opacity, scale: s4Scale, position: 'absolute', textAlign: 'center' }} className="cinematic-scene-inner">
          <div className="marketing-logo" style={{ fontSize: '3rem', justifyContent: 'center', marginBottom: '1rem' }}>
             <ShieldCheck size={64} className="u-text-cyan-400" />
          </div>
          <h2 className="cinematic-huge u-text-gradient">GENESIS OS</h2>
          <p className="cinematic-statement u-mt-4">One connected system for your school.</p>
        </motion.div>
      </div>
    </div>
  );
};

export const SceneFiveProductReveal = () => {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const scale = useTransform(scrollYProgress, [0, 0.5], [0.8, 1]);
  const opacity = useTransform(scrollYProgress, [0, 0.3], [0, 1]);
  
  return (
    <div ref={ref} style={{ height: "150vh", position: "relative", background: "#f8fafc" }}>
      <div className="cinematic-sticky-container">
        <motion.div style={{ scale, opacity, width: '100%', maxWidth: '1200px', padding: '2rem' }}>
          <img src={financeOversightImg} alt="Genesis OS Product Reveal" className="cinematic-product-hero" />
        </motion.div>
      </div>
    </div>
  );
}

export const SceneSixToEight = () => {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  
  // Scene 6: The Classroom
  const s6Opacity = useTransform(scrollYProgress, [0, 0.1, 0.25, 0.3], [0, 1, 1, 0]);
  
  // Scene 7 & 8: Academic Records & The Problem
  const s7Opacity = useTransform(scrollYProgress, [0.3, 0.35, 0.6, 0.7], [0, 1, 1, 0]);
  const s7Scale = useTransform(scrollYProgress, [0.3, 0.45], [0.8, 1]);
  const problemAlertOpacity = useTransform(scrollYProgress, [0.45, 0.5], [0, 1]);
  const problemAlertScale = useTransform(scrollYProgress, [0.45, 0.5], [0.8, 1]);

  // Scene 9: The Headmaster
  const s9Opacity = useTransform(scrollYProgress, [0.7, 0.75, 0.95, 1], [0, 1, 1, 0]);
  const s9Scale = useTransform(scrollYProgress, [0.7, 0.85], [0.8, 1]);
  
  return (
    <div ref={ref} style={{ height: "400vh", position: "relative", background: "white" }}>
      <div className="cinematic-sticky-container">
        
        {/* Scene 6 */}
        <motion.div style={{ opacity: s6Opacity, position: 'absolute', width: '100%', maxWidth: '1200px', display: 'flex', alignItems: 'center', gap: '4rem', padding: '2rem' }} className="cinematic-scene-inner">
          <div style={{ flex: 1 }}>
            <h2 className="cinematic-huge">It starts in the classroom.</h2>
            <p className="cinematic-statement u-mt-4">One classroom. One record at a time.</p>
          </div>
          <div style={{ flex: 1 }}>
            <div className="simulated-ui-card cinematic-shadow">
              <div className="ui-header"><h3>JHS 2 Attendance</h3></div>
              <div className="ui-table">
                <div className="ui-row"><div className="ui-cell">Kwame Jesus</div><div className="ui-cell">/</div></div>
                <div className="ui-row"><div className="ui-cell">Kofi Joseph</div><div className="ui-cell u-text-red-500">A</div></div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Scene 7 & 8 */}
        <motion.div style={{ opacity: s7Opacity, position: 'absolute', width: '100%', maxWidth: '1000px', padding: '2rem', display: 'flex', flexDirection: 'column', alignItems: 'center' }} className="cinematic-scene-inner">
          <h2 className="cinematic-huge u-mb-8 u-text-center">Then the grades start coming in.</h2>
          <motion.div style={{ position: 'relative', width: '100%', scale: s7Scale }}>
            <img src={gradesEntryImg} className="story-image cinematic-shadow" alt="Grades Entry" style={{ width: '100%' }} />
            
            <motion.div 
              style={{ 
                position: 'absolute', 
                top: '50%', left: '50%', 
                x: '-50%', y: '-50%', 
                opacity: problemAlertOpacity, 
                scale: problemAlertScale, 
                width: '100%', 
                maxWidth: '500px', 
                zIndex: 10 
              }}
            >
              <div className="problem-alert cinematic-shadow" style={{ borderLeft: '6px solid #f59e0b', background: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(10px)', padding: '2.5rem', borderRadius: '12px' }}>
                <h2 className="u-text-amber-500 u-mb-4" style={{ fontSize: '2.5rem', fontWeight: 900, lineHeight: 1 }}>INCOMPLETE RECORDS</h2>
                <div className="alert-row u-mb-2" style={{ fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.75rem', color: '#0f172a', fontWeight: 600 }}><Users size={20} /> <span>3 teachers</span></div>
                <div className="alert-row u-mb-2" style={{ fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.75rem', color: '#0f172a', fontWeight: 600 }}><Layers size={20} /> <span>2 classes</span></div>
                <div className="alert-row" style={{ fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.75rem', color: '#ef4444', fontWeight: 600 }}><FileText size={20} /> <span>12 incomplete submissions</span></div>
              </div>
            </motion.div>
          </motion.div>
        </motion.div>

        {/* Scene 9 */}
        <motion.div style={{ opacity: s9Opacity, position: 'absolute', width: '100%', maxWidth: '1200px', padding: '2rem', display: 'flex', flexDirection: 'column', alignItems: 'center' }} className="cinematic-scene-inner">
          <h2 className="cinematic-huge u-text-center u-mb-8">The headmaster shouldn't have to chase information.</h2>
          <motion.div style={{ position: 'relative', width: '100%', maxWidth: '900px', scale: s9Scale }}>
            <img src={academicsCoreImg} className="story-image cinematic-shadow" alt="Academic Core" />
            <div className="insight-pointer" style={{ top: '25%', right: '15%' }}>
              <span className="pulse-dot"></span>
              <div className="insight-card">
                <strong>Academic Records</strong>
                <span>3 teachers have incomplete submissions.</span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}

export const SceneElevenFinance = () => {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const opacity = useTransform(scrollYProgress, [0.2, 0.4, 0.6, 0.8], [0, 1, 1, 0]);
  const y = useTransform(scrollYProgress, [0.2, 0.8], [50, -50]);
  const scale = useTransform(scrollYProgress, [0.2, 0.5], [0.8, 1]);

  return (
    <div ref={ref} style={{ height: "150vh", position: "relative", background: "#0f172a", color: "white" }}>
      <div className="cinematic-sticky-container">
        <motion.div style={{ opacity, y, width: '100%', maxWidth: '1200px', display: 'flex', gap: '4rem', alignItems: 'center', padding: '2rem' }}>
          <div style={{ flex: 1 }}>
            <h2 className="cinematic-huge">And the school office has its own story.</h2>
            <p className="cinematic-statement u-mt-4" style={{ color: '#94a3b8' }}>Every cedi is visible, connected, and accounted for.</p>
          </div>
          <motion.div style={{ flex: 1, scale }}>
            <img src={financeReportImg} className="story-image cinematic-shadow" alt="Finance Report" />
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}

export const SceneTwelveStudent = () => {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const opacity = useTransform(scrollYProgress, [0.3, 0.5, 0.7, 0.9], [0, 1, 1, 0]);
  
  return (
    <div ref={ref} style={{ height: "100vh", position: "relative", background: "white" }}>
      <div className="cinematic-sticky-container">
        <motion.div style={{ opacity, textAlign: 'center' }} className="cinematic-scene-inner">
          <h2 className="cinematic-huge u-mb-8">One student. One connected record.</h2>
          <div className="student-thread" style={{ scale: 1.2 }}>
            <div className="student-avatar"><User size={48}/></div>
            <div className="thread-lines">
               <div className="thread-line"><CalendarDays size={20}/> Attendance</div>
               <div className="thread-line"><BookOpen size={20}/> Academics</div>
               <div className="thread-line"><WalletCards size={20}/> Finance</div>
               <div className="thread-line"><Activity size={20}/> Conduct</div>
               <div className="thread-line"><FileText size={20}/> Reports</div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

export const SceneFourteenZoomOut = () => {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const scale = useTransform(scrollYProgress, [0.2, 0.5], [0.8, 1]);
  const opacity = useTransform(scrollYProgress, [0.2, 0.5], [0, 1]);

  return (
    <div ref={ref} style={{ height: "100vh", position: "relative", background: "#020617", color: "white" }}>
      <div className="cinematic-sticky-container">
        <motion.div style={{ scale, opacity, textAlign: 'center' }} className="cinematic-scene-inner">
          <h2 className="cinematic-huge cinematic-huge--xl">ONE SCHOOL.</h2>
          <h2 className="cinematic-huge cinematic-huge--xl" style={{ color: '#94a3b8' }}>ONE CONNECTED SYSTEM.</h2>
          <h2 className="cinematic-huge cinematic-huge--xxl u-text-gradient u-mt-8">GENESIS OS.</h2>
        </motion.div>
      </div>
    </div>
  );
}
