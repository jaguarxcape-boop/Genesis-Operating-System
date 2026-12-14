import React from 'react';
import HeroSection from './landing-sections/HeroSection';
import StatsSection from './landing-sections/StatsSection';
import ProductVideoSection from './landing-sections/ProductVideoSection';
import ProductStorySection from './landing-sections/ProductStorySection';
import LeadershipSection from './landing-sections/LeadershipSection';
import SecuritySection from './landing-sections/SecuritySection';
import FinalCtaSection from './landing-sections/FinalCtaSection';
import MarketingFooter from './landing-sections/MarketingFooter';
import AiCapabilitiesStrip from './landing-sections/AiCapabilitiesStrip';
import AgentWorkflowSection from './landing-sections/AgentWorkflowSection';
import PricingSection from './landing-sections/PricingSection';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Gift } from 'lucide-react';
import { getLearnCoachUrl } from '../../routes/paths';
import FeaturedBadges from '../../components/Marketing/FeaturedBadges';
import './LearnerPlanAnnouncement.css';

export { default as MarketingNav } from './landing-sections/MarketingNav';

function AmbassadorAnnouncement() {
  return (
    <div style={{
      background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
      borderTop: '1px solid rgba(6, 182, 212, 0.15)',
      borderBottom: '1px solid rgba(6, 182, 212, 0.15)',
      position: 'relative',
      overflow: 'hidden',
      padding: '2.5rem 1.5rem',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center'
    }}>
      {/* Dynamic Background Glows */}
      <div style={{
        position: 'absolute',
        top: '-50%',
        left: '10%',
        width: '300px',
        height: '300px',
        background: 'radial-gradient(circle, rgba(6,182,212,0.1) 0%, transparent 70%)',
        filter: 'blur(40px)',
        pointerEvents: 'none'
      }} />
      <div style={{
        position: 'absolute',
        bottom: '-50%',
        right: '10%',
        width: '300px',
        height: '300px',
        background: 'radial-gradient(circle, rgba(99,102,241,0.08) 0%, transparent 70%)',
        filter: 'blur(40px)',
        pointerEvents: 'none'
      }} />

      <div style={{
        maxWidth: '1200px',
        width: '100%',
        display: 'flex',
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '2rem',
        position: 'relative',
        zIndex: 1
      }}>
        {/* Info Column */}
        <div style={{ flex: '1 1 500px', display: 'flex', gap: '1.25rem', alignItems: 'flex-start' }}>
          <div style={{
            background: 'linear-gradient(135deg, rgba(6, 182, 212, 0.15) 0%, rgba(99, 102, 241, 0.15) 100%)',
            border: '1px solid rgba(6, 182, 212, 0.25)',
            borderRadius: '12px',
            padding: '0.75rem',
            color: '#06b6d4',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            marginTop: '0.25rem'
          }}>
            <Gift size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
              <span style={{
                background: 'linear-gradient(90deg, #06b6d4, #6366f1)',
                color: 'white',
                fontSize: '0.7rem',
                fontWeight: '800',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                padding: '0.25rem 0.6rem',
                borderRadius: '9999px',
                display: 'inline-block'
              }}>
                Opportunity
              </span>
              <span style={{ color: '#94a3b8', fontSize: '0.85rem', fontWeight: '500' }}>
                Join the Genesis OS Ambassador Network
              </span>
            </div>
            <h3 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '700', color: '#ffffff', letterSpacing: '-0.02em', marginBottom: '0.5rem' }}>
              Earn Up to GH₵500 in Commission
            </h3>
            <p style={{ margin: 0, fontSize: '0.925rem', color: '#94a3b8', lineHeight: '1.5' }}>
              Help basic and secondary schools digitize their operations. Introduce Genesis OS to school owners, administrators, or coordinators and earn monthly rewards.
            </p>
          </div>
        </div>

        {/* Action Column */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <Link
            to="/ambassador/apply"
            style={{
              background: 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)',
              color: 'white',
              fontWeight: '600',
              fontSize: '0.9rem',
              padding: '0.8rem 1.6rem',
              borderRadius: '8px',
              textDecoration: 'none',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              boxShadow: '0 4px 14px rgba(6, 182, 212, 0.3)',
              transition: 'all 0.25s ease'
            }}
            onMouseOver={(e) => e.currentTarget.style.filter = 'brightness(1.1)'}
            onMouseOut={(e) => e.currentTarget.style.filter = 'none'}
          >
            Become an Ambassador <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </div>
  );
}

function LearnerPlanAnnouncement() {
  return (
    <section
      className="learner-plan-announcement"
      aria-labelledby="learner-plan-announcement-title"
      style={{
        padding: '1.25rem 1.5rem',
        background: 'linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%)',
        borderTop: '1px solid #dbeafe',
        borderBottom: '1px solid #dbeafe',
      }}
    >
      <div style={{
        maxWidth: '1200px',
        width: '100%',
        margin: '0 auto',
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '1rem',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <BookOpen size={24} color="#1d4ed8" aria-hidden="true" />
          <div>
            <h2 id="learner-plan-announcement-title" style={{
              margin: 0,
              color: '#0f172a',
              fontSize: '1.1rem',
              fontWeight: 700,
            }}>
              Try the free GenesisOs AI Coach
            </h2>
            <p style={{ margin: '0.25rem 0 0', color: '#475569', lineHeight: 1.5 }}>
              Create curriculum-grounded lesson plans and learner study materials, with no signup required.
            </p>
          </div>
        </div>
        <a
          href={getLearnCoachUrl()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.7rem 1rem',
            borderRadius: '8px',
            background: '#1d4ed8',
            color: '#ffffff',
            fontWeight: 600,
            textDecoration: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          Open GenesisOs AI Coach <ArrowRight size={16} />
        </a>
      </div>
    </section>
  );
}

export function LandingPageContent({ dashboardVideos, onBookDemo, onImageZoom, onVideoZoom, onOpenLegal }) {
  return (
    <>
      <LearnerPlanAnnouncement />
      <HeroSection onBookDemo={onBookDemo} />
      {/* AI Capabilities strip immediately after the hero — makes the AI identity unmissable */}
      <AiCapabilitiesStrip />
      <AmbassadorAnnouncement />
      <StatsSection />
      <ProductVideoSection dashboardVideos={dashboardVideos} onVideoZoom={onVideoZoom} />
      <ProductStorySection onImageZoom={onImageZoom} onVideoZoom={onVideoZoom} />
      {/* Agentic workflow flow after the story section */}
      <AgentWorkflowSection />
      <LeadershipSection onImageZoom={onImageZoom} />
      {/* TODO ENABLE THIS STUDENTRECORDSECTION AFTER WE HAVE ENOUGH DATA FOR STUDENTS YEARLY AND INTER-TERM RECORDS */}
     {/* <StudentRecordSection onImageZoom={onImageZoom} /> */}
      <SecuritySection />
      <PricingSection onBookDemo={onBookDemo} />
      <FinalCtaSection onBookDemo={onBookDemo} />
      <FeaturedBadges site="platform" />
      <MarketingFooter onOpenLegal={onOpenLegal} />
    </>
  );
}
