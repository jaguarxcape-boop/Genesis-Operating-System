import React, { useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence, useScroll, useTransform, useMotionValueEvent } from 'framer-motion';
import { ChevronRight, ChevronLeft, FileText, Users, Layers, ShieldCheck, Lock, Globe, Fingerprint, User, CalendarDays, BookOpen, WalletCards, Activity, Search } from 'lucide-react';

// AD Imports
import academicsCoreImg from '../../assets/marketing/AD/ACADEMICS CORE.png';
import departmentsImg from '../../assets/marketing/AD/DEPARTMENTS.png';
 
import financeOversightImg from '../../assets/marketing/AD/FINANCE OVERSIGHT DASHBOARD.png';
import financeReportImg from '../../assets/marketing/AD/FINANCE REPORT HUB.png';
import gradesEntryImg from '../../assets/marketing/AD/GRADES ENTRY.png';
import gradesAnalyticsImg from '../../assets/marketing/AD/GRADES ANALYTICS.png';
import studentDashboardImg from '../../assets/marketing/AD/studentdashboard.png';
import studentAttendanceImg from '../../assets/marketing/AD/student_attendance.png';
import teachersAttendanceImg from '../../assets/marketing/AD/teachers_attendance_students.png';
import reportCardImg from '../../assets/marketing/AD/report_card_restricted.png';
import studentResultsArchiveImg from '../../assets/marketing/AD/student_results_archive_report_card.png';
import payfeesImg from '../../assets/marketing/AD/payfees_with_momo.png';
import payfeesBankImg from '../../assets/marketing/AD/payfees_with_bank.png';
import financeReceiptImg from '../../assets/marketing/AD/finance_payment_receipt.png';
import studentStatementImg from '../../assets/marketing/AD/student_statement_of_account.png';
import adminDashboardImg from '../../assets/marketing/AD/admin_dashboard.png';
import adminDashboardOverviewImg from '../../assets/marketing/AD/admin_dashboard_overview.png';
import studentConductImg from '../../assets/marketing/AD/student_conduct.png';

const ImageCarousel = ({ images, alt, maxHeight = 'auto' }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (images.length <= 1 || isPaused) return;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % images.length);
    }, 3500); // Auto-advance every 3.5 seconds
    return () => clearInterval(interval);
  }, [images.length, isPaused]);

  const next = (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setCurrentIndex((prev) => (prev + 1) % images.length);
  };
  const prev = (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    setCurrentIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  const handleDragEnd = (e, info) => {
    if (images.length <= 1) return;
    const offset = info.offset.x;
    if (offset < -50) {
      next(e);
    } else if (offset > 50) {
      prev(e);
    }
  };

  return (
    <div 
      style={{ position: 'relative', width: '100%', borderRadius: '16px', overflow: 'hidden' }} 
      className="cinematic-shadow"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* Invisible placeholder to maintain exact container height based on the active image */}
      <img src={images[currentIndex]} alt="placeholder" style={{ width: '100%', maxHeight: maxHeight, objectFit: 'contain', display: 'block', opacity: 0 }} />
      
      <AnimatePresence>
        <motion.img 
          key={currentIndex}
          src={images[currentIndex]} 
          alt={alt} 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.05 }}
          transition={{ duration: 0.9, ease: "easeInOut" }}
          style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block', position: 'absolute', top: 0, left: 0, cursor: images.length > 1 ? 'grab' : 'default' }} 
          drag={images.length > 1 ? "x" : false}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.2}
          onDragEnd={handleDragEnd}
          whileDrag={{ cursor: "grabbing" }}
        />
      </AnimatePresence>
      
      {images.length > 1 && (
        <>
          <div style={{ position: 'absolute', top: '50%', left: '1rem', transform: 'translateY(-50%)', cursor: 'pointer', background: 'rgba(15, 23, 42, 0.7)', color: 'white', borderRadius: '50%', padding: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s' }} onClick={prev}>
            <ChevronLeft size={24} />
          </div>
          <div style={{ position: 'absolute', top: '50%', right: '1rem', transform: 'translateY(-50%)', cursor: 'pointer', background: 'rgba(15, 23, 42, 0.7)', color: 'white', borderRadius: '50%', padding: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.2s' }} onClick={next}>
            <ChevronRight size={24} />
          </div>
          <div style={{ position: 'absolute', bottom: '1.5rem', left: '0', right: '0', display: 'flex', justifyContent: 'center', gap: '0.75rem' }}>
            {images.map((_, i) => (
              <div key={i} style={{ width: '10px', height: '10px', borderRadius: '50%', background: i === currentIndex ? 'white' : 'rgba(255,255,255,0.4)', cursor: 'pointer', boxShadow: '0 2px 4px rgba(0,0,0,0.5)', transition: 'background 0.2s' }} onClick={(e) => { e.stopPropagation(); setCurrentIndex(i); }} />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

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
        <motion.div style={{ opacity: s4Opacity, scale: s4Scale, position: 'absolute', width: '100%', maxWidth: '1000px', textAlign: 'center' }} className="cinematic-scene-inner">
           <p className="cinematic-statement u-mb-8">It shouldn't be this hard.</p>
           <h2 className="cinematic-huge" style={{ color: '#0284c7' }}>Enter Genesis OS.</h2>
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
      <div className="cinematic-sticky-container"><br/><br/>
          <h2 className="cinematic-huge u-mb-8 u-text-center">Financial Oversight</h2>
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
  const scale = useTransform(scrollYProgress, [0, 0.5], [0.95, 1]);
  const opacity = useTransform(scrollYProgress, [0, 0.25], [0, 1]);
  
  return (
    <div ref={ref} style={{ height: "150vh", position: "relative", background: "#f8fafc", color: "#0f172a" }}>
      <div className="cinematic-sticky-container">
        <motion.div style={{ opacity, width: '100%', maxWidth: '1000px', padding: '2rem', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          
          <div style={{ textAlign: 'center', marginBottom: '4rem' }}>
            <h2 className="cinematic-huge u-mb-4" style={{ fontSize: '3.5rem', fontWeight: 800, letterSpacing: '-0.03em' }}>
              And the school office has its own story.
            </h2>
            <p className="cinematic-statement" style={{ color: '#475569', fontSize: '1.25rem' }}>
              Every cedi is visible, connected, and accounted for.
            </p>
          </div>
          
          <motion.div style={{ scale, width: '100%', position: 'relative' }}>
            <img src={financeReportImg} className="story-image cinematic-shadow" alt="Finance Report" style={{ width: '100%', borderRadius: '16px', border: '1px solid #e2e8f0' }} />
          </motion.div>

        </motion.div>
      </div>
    </div>
  );
}

const moduleData = [
  { id: 'attendance', title: 'Attendance', icon: CalendarDays, color: '#0ea5e9', images: [studentDashboardImg, studentAttendanceImg, teachersAttendanceImg], headline: "Track presence in real-time." },
  { id: 'academics', title: 'Institutional Control', icon: BookOpen, color: '#22c55e', images: [academicsCoreImg, departmentsImg, adminDashboardImg], headline: "Insitution at a glance." },
  { id: 'finance', title: 'Finance', icon: WalletCards, color: '#f59e0b', images: [payfeesImg, financeOversightImg, financeReportImg, payfeesBankImg, financeReceiptImg, studentStatementImg], headline: "Fee tracking without the friction." },
  { id: 'conduct', title: 'Conduct', icon: Activity, color: '#ef4444', images: [studentConductImg], headline: "Behavioral insights at a glance." },
  { id: 'reports', title: 'Reports', icon: FileText, color: '#8b5cf6', images: [reportCardImg, studentResultsArchiveImg], headline: "Automated, undeniable results." },
];

export const SceneTwelveStudent = () => {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const [activeModule, setActiveModule] = useState(0);
  
  // Fade in the whole scene early, fade out at the very end
  const opacity = useTransform(scrollYProgress, [0.05, 0.15, 0.95, 1], [0, 1, 1, 0]);
  
  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    if (latest < 0.25) setActiveModule(0);
    else if (latest < 0.45) setActiveModule(1);
    else if (latest < 0.65) setActiveModule(2);
    else if (latest < 0.85) setActiveModule(3);
    else setActiveModule(4);
  });

  const scrollToModule = (index) => {
    if (!ref.current) return;
    const midpoints = [0.15, 0.35, 0.55, 0.75, 0.95];
    const targetProgress = midpoints[index];
    
    const startY = ref.current.offsetTop - window.innerHeight;
    const distance = ref.current.offsetHeight + window.innerHeight;
    const targetY = startY + (targetProgress * distance);
    
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  };

  return (
    <div ref={ref} style={{ height: "300vh", position: "relative", background: "#f8fafc" }}>
      <div className="cinematic-sticky-container" style={{ justifyContent: 'flex-start', paddingTop: '4vh' }}>
        <motion.div style={{ opacity, width: '100%', maxWidth: '1500px', padding: '0 2rem', display: 'flex', flexDirection: 'column', height: '90vh' }}>
          <h2 className="cinematic-huge" style={{ textAlign: 'center', marginBottom: '1rem', flex: '0 0 auto', fontSize: 'clamp(2.5rem, 4vw, 4rem)' }}>One student. One connected record.</h2>
          
          <div className="student-connected-layout" style={{ display: 'flex', alignItems: 'center', gap: '3rem', flex: 1, minHeight: 0 }}>
            {/* Left: The Timeline */}
            <div className="student-thread" style={{ flex: '0 0 auto', marginTop: 0 }}>
              <div className="student-avatar" style={{ background: `linear-gradient(135deg, ${moduleData[activeModule].color}, #0f172a)`, boxShadow: `0 0 20px ${moduleData[activeModule].color}40`, transition: 'all 0.5s ease' }}>
                <User size={48} color="white" />
              </div>
              <div className="thread-lines" style={{ '--thread-color': moduleData[activeModule].color }}>
                 {moduleData.map((mod, index) => {
                   const Icon = mod.icon;
                   const isActive = index === activeModule;
                   return (
                     <div 
                       key={mod.id} 
                       onClick={() => scrollToModule(index)}
                       className="thread-line" 
                       style={{ 
                         opacity: isActive ? 1 : 0.4, 
                         transform: isActive ? 'scale(1.05)' : 'scale(1)',
                         borderColor: isActive ? mod.color : 'transparent',
                         boxShadow: isActive ? `0 4px 12px ${mod.color}20` : 'none',
                         transition: 'all 0.4s ease',
                         cursor: 'pointer'
                       }}
                     >
                       <Icon size={20} color={isActive ? mod.color : '#64748b'} style={{ transition: 'color 0.4s ease' }} /> 
                       <span style={{ fontWeight: isActive ? 600 : 400, color: isActive ? '#0f172a' : '#64748b', transition: 'all 0.4s ease' }}>{mod.title}</span>
                     </div>
                   );
                 })}
              </div>
            </div>

            {/* Right: The Unified Dynamic Scene */}
            <div style={{ flex: 1, position: 'relative', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
               <AnimatePresence mode="wait">
                 <motion.div 
                   key={activeModule}
                   initial={{ opacity: 0, x: 20 }}
                   animate={{ opacity: 1, x: 0 }}
                   exit={{ opacity: 0, x: -20 }}
                   transition={{ duration: 0.4 }}
                 >
                   <h3 style={{ color: moduleData[activeModule].color, marginBottom: '1rem', fontSize: '1.75rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
                     {moduleData[activeModule].headline}
                   </h3>
                   <ImageCarousel images={moduleData[activeModule].images} alt={moduleData[activeModule].title} maxHeight="55vh" />
                 </motion.div>
               </AnimatePresence>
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
           <h2 className="cinematic-huge cinematic-huge--xxl u-mt-8" style={{ color: '#0284c7' }}>GENESIS OS.</h2>
        </motion.div>
      </div>
    </div>
  );
}
