import React, { useState, useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { motion } from 'framer-motion';
import gradesVideoMp4 from '../../assets/marketing/AD/motion ad/compressed/manage_student_grades_big.mp4';
import gradesVideoWebm from '../../assets/marketing/AD/motion ad/compressed/manage_student_grades_big.webm';
import gradesVideoSmallMp4 from '../../assets/marketing/AD/motion ad/compressed/manage_student_grades_small.mp4';
import gradesVideoSmallWebm from '../../assets/marketing/AD/motion ad/compressed/manage_student_grades_small.webm';
import studentDashboardMp4 from '../../assets/marketing/AD/motion ad/compressed/student_dashboard_big.mp4';
import studentDashboardWebm from '../../assets/marketing/AD/motion ad/compressed/student_dashboard_big.webm';
import studentDashboardSmallMp4 from '../../assets/marketing/AD/motion ad/compressed/student_dashboard_small.mp4';
import studentDashboardSmallWebm from '../../assets/marketing/AD/motion ad/compressed/student_dashboard_small.webm';
import billingVideoMp4 from '../../assets/marketing/AD/motion ad/compressed/billing_department_big.mp4';
import billingVideoSmallMp4 from '../../assets/marketing/AD/motion ad/compressed/billing_department_small.mp4';
import billingVideoSmallWebm from '../../assets/marketing/AD/motion ad/compressed/billing_department_small.webm';
import departmentsVideoMp4 from '../../assets/marketing/AD/motion ad/compressed/view_departments_big.mp4';
import departmentsVideoWebm from '../../assets/marketing/AD/motion ad/compressed/view_departments_big.webm';
import teacherVideoMp4 from '../../assets/marketing/AD/motion ad/compressed/teacher_dashboard_big.mp4';
import teacherVideoWebm from '../../assets/marketing/AD/motion ad/compressed/teacher_dashboard_big.webm';
import { API_BASE_URL, isStagingNoIndexHostname } from '../../api/config';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import { LandingPageContent, MarketingNav } from './LandingPageSections';
import LandingZoomModals from './LandingZoomModals';
import LandingLeadLegalModal from './LandingLeadLegalModal';
import { fadeSlideUp, pageTransition } from '../../motion/presets';
import './LandingPage.css';
import './rebrand/tokens.css';
import './rebrand/skin.css';

/**
 * Brand palette selection (URL-driven):
 *   (no ?brand=)    → Palette A — "Crisp Institutional" (default, is-brand-a)
 *   ?brand=b        → Palette B — "Electric" (is-brand-b)
 *   ?brand=classic  → original warm/cream design (no brand class, renders untouched)
 *
 * Module scope so the map is not rebuilt on every render.
 */
const BRAND_CLASSES = { a: 'is-brand-a', b: 'is-brand-b', classic: '' };

export default function LandingPage() {
  const { notify } = usePremiumNotification();
  const [activeModal, setActiveModal] = useState('none');
  const [activeImage, setActiveImage] = useState(null);
  const [activeVideo, setActiveVideo] = useState(null);
  const [isZoomed, setIsZoomed] = useState(false);
  const [formData, setFormData] = useState({ schoolName: '', level: '', email: '', phone: '', location: '' });
  const [submittedLead, setSubmittedLead] = useState(null);
  const [isDeploying, setIsDeploying] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('product');

  const [brandClass] = useState(() => {
    if (typeof window === 'undefined') return BRAND_CLASSES.a;
    const key = (new URLSearchParams(window.location.search).get('brand') || 'a').toLowerCase();
    return key in BRAND_CLASSES ? BRAND_CLASSES[key] : BRAND_CLASSES.a;
  });

  const dashboardVideos = [
    {
      label: 'Student portal',
      title: 'Students see their academic life, finance, and records from one place.',
      webm: studentDashboardWebm,
      mp4: studentDashboardMp4,
      smallWebm: studentDashboardSmallWebm,
      smallMp4: studentDashboardSmallMp4,
    },
    {
      label: 'Grades workflow',
      title: 'Teachers enter marks and leaders monitor academic progress.',
      webm: gradesVideoWebm,
      mp4: gradesVideoMp4,
      smallWebm: gradesVideoSmallWebm,
      smallMp4: gradesVideoSmallMp4,
    },
    {
      label: 'Billing office',
      title: 'Fees, payments, and balances move through a connected finance workflow.',
      webm: billingVideoSmallWebm,
      mp4: billingVideoMp4,
      smallWebm: billingVideoSmallWebm,
      smallMp4: billingVideoSmallMp4,
    },
    {
      label: 'Departments',
      title: 'Academic structure and departments stay visible to administrators.',
      webm: departmentsVideoWebm,
      mp4: departmentsVideoMp4,
    },
    {
      label: 'Teacher dashboard',
      title: 'Teachers work from a live classroom dashboard instead of disconnected sheets.',
      webm: teacherVideoWebm,
      mp4: teacherVideoMp4,
    },
  ];

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const refCode = params.get('ref');

    if (refCode) {
      sessionStorage.setItem('genesis_referral_code', refCode);
      setTimeout(() => {
        setActiveModal('lead');
      }, 500);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  useEffect(() => {
    const sectionIds = ['product', 'solutions', 'features', 'security'];
    const observers = sectionIds.map((id) => {
      const el = document.getElementById(id);
      if (!el) return null;
      const observer = new IntersectionObserver(
        ([entry]) => { if (entry.isIntersecting) setActiveSection(id); },
        { threshold: 0.25, rootMargin: '-64px 0px 0px 0px' }
      );
      observer.observe(el);
      return observer;
    });
    return () => observers.forEach((obs) => obs?.disconnect());
  }, []);

  const closeModal = () => {
    setActiveModal('none');
    setIsSuccess(false);
  };

  const handleDeploy = async (e) => {
    e.preventDefault();
    setIsDeploying(true);
    try {
      const payload = {
        school_name: formData.schoolName,
        institution_level: formData.level || 'basic',
        admin_email: formData.email,
        phone_number: formData.phone,
        location: formData.location,
      };

      const storedRef = sessionStorage.getItem('genesis_referral_code');
      if (storedRef) {
        payload.referral_code = storedRef;
      }

      const response = await fetch(`${API_BASE_URL}/marketing/leads/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error('Registration failed.');
      setSubmittedLead({
        schoolName: formData.schoolName,
        email: formData.email,
        level: formData.level || 'basic',
      });
      setFormData({ schoolName: '', level: '', email: '', phone: '', location: '' });
      setIsSuccess(true);
      setActiveModal('confirmation');
    } catch {
      notify("Registration didn't complete. Please verify your connection and try again.", 'error');
    } finally {
      setIsDeploying(false);
    }
  };

  return (
    <motion.div
      variants={pageTransition}
      initial="initial"
      animate="animate"
      exit="exit"
      className={`marketing-container min-h-dvh bg-canvas text-fg-primary ${brandClass}`}
    >
      <Helmet>
        <title>Genesis OS — Agentic AI School Management for Ghana</title>
        <meta name="description" content="AI-powered school management for Ghanaian JHS, SHS, and Basic schools. Automate grading, report cards, promotions, and fee collection with Genesis OS." />
        {isStagingNoIndexHostname() && <meta name="robots" content="noindex,nofollow" />}
        <link rel="canonical" href="https://genesisengine.org/" />
      </Helmet>

      <MarketingNav
        scrolled={scrolled}
        activeSection={activeSection}
        onBookDemo={() => setActiveModal('lead')}
      />

      <motion.div
        variants={fadeSlideUp}
        initial="initial"
        animate="animate"
        className="relative"
      >
        <LandingPageContent
          dashboardVideos={dashboardVideos}
          onBookDemo={() => setActiveModal('lead')}
          onImageZoom={setActiveImage}
          onVideoZoom={setActiveVideo}
          onOpenLegal={(slug) => setActiveModal(`legal:${slug}`)}
        />
      </motion.div>

      <LandingZoomModals
        activeVideo={activeVideo}
        onCloseVideo={() => setActiveVideo(null)}
        activeImage={activeImage}
        onCloseImage={() => { setActiveImage(null); setIsZoomed(false); }}
        isZoomed={isZoomed}
        onToggleImageZoom={() => setIsZoomed(!isZoomed)}
      />

      <LandingLeadLegalModal
        activeModal={activeModal}
        closeModal={closeModal}
        handleDeploy={handleDeploy}
        formData={formData}
        setFormData={setFormData}
        isDeploying={isDeploying}
        isSuccess={isSuccess}
        submittedLead={submittedLead}
      />
    </motion.div>
  );
}
