import React from 'react';
import HeroSection from './landing-sections/HeroSection';
import StatsSection from './landing-sections/StatsSection';
import ProductVideoSection from './landing-sections/ProductVideoSection';
import ProductStorySection from './landing-sections/ProductStorySection';
import LeadershipSection from './landing-sections/LeadershipSection';
import SecuritySection from './landing-sections/SecuritySection';
import FinalCtaSection from './landing-sections/FinalCtaSection';
import MarketingFooter from './landing-sections/MarketingFooter';

export { default as MarketingNav } from './landing-sections/MarketingNav';

export function LandingPageContent({ dashboardVideos, onBookDemo, onImageZoom, onVideoZoom, onOpenLegal }) {
  return (
    <>
      <HeroSection onBookDemo={onBookDemo} />
      <StatsSection />
      <ProductVideoSection dashboardVideos={dashboardVideos} onVideoZoom={onVideoZoom} />
      <ProductStorySection onImageZoom={onImageZoom} onVideoZoom={onVideoZoom} />
      <LeadershipSection onImageZoom={onImageZoom} />
      {/* TODO ENABLE THIS STUDENTRECORDSECTION AFTER WE HAVE ENOUGH DATA FOR STUDENTS YEARLY AND INTER-TERM RECORDS */}
     {/* <StudentRecordSection onImageZoom={onImageZoom} /> */}
      <SecuritySection />
      <FinalCtaSection onBookDemo={onBookDemo} />
      <MarketingFooter onOpenLegal={onOpenLegal} />
    </>
  );
}
