import React, { useRef, useEffect } from 'react';
import financeOversightImg from '../../../assets/marketing/AD/FINANCE OVERSIGHT DASHBOARD.png';
import financeReportImg from '../../../assets/marketing/AD/FINANCE REPORT HUB.png';
import teacherVideoMp4 from '../../../assets/marketing/AD/motion ad/compressed/teacher_dashboard_big.mp4';
import teacherVideoWebm from '../../../assets/marketing/AD/motion ad/compressed/teacher_dashboard_big.webm';

export default function ProductStorySection({ onImageZoom, onVideoZoom }) {
  const videoRef = useRef(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            videoRef.current?.play().catch(() => {});
          } else {
            videoRef.current?.pause();
          }
        });
      },
      { threshold: 0.1 }
    );

    if (videoRef.current) observer.observe(videoRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <>
<section className="product-story-section">
  <div className="story-section-shell">
    <div className="story-section-heading story-section-heading--center">
      <span className="section-kicker">How GenesisOs connects the school</span>
      <h2>From classroom activity to leadership decisions.</h2>
    </div>

    <div className="product-story-grid">
      <article className="product-story-card product-story-card--wide product-story-card--scene">
        <div className="product-story-copy product-story-copy--scene">
          <span>01</span>
          <h3>Teachers record what happens in class.</h3>
          <p>Attendance and grades move into GenesisOs while the school day is still active, so administrators do not wait until the end of term to understand what happened.</p>
        </div>

        <div className="product-story-scene">
          <button type="button" className="product-story-feature-image" onClick={() => onVideoZoom({ webm: teacherVideoWebm, mp4: teacherVideoMp4, label: 'Teacher dashboard' })}>
            <video ref={videoRef} muted loop playsInline preload="none" style={{ width: '100%', height: '100%', objectFit: 'cover' }}>
              <source src={teacherVideoWebm} type="video/webm" />
              <source src={teacherVideoMp4} type="video/mp4" />
            </video>
            <span>Morning attendance becomes a live record.</span>
          </button>
        </div>
      </article>

      <article className="product-story-card">
        <div className="product-story-copy">
          <span>02</span>
          <h3>The finance office sees the money story.</h3>
          <p>Fees, payments, receipts, and balances stay connected to the student record.</p>
        </div>
        <button type="button" className="product-story-image" onClick={() => onImageZoom(financeOversightImg)}>
          <img src={financeOversightImg} alt="Finance oversight dashboard" loading="lazy" />
        </button>
      </article>

      <article className="product-story-card">
        <div className="product-story-copy">
          <span>03</span>
          <h3>Reports are built from real school activity.</h3>
          <p>Leadership can inspect academics and finance without waiting for manual summaries.</p>
        </div>
        <button type="button" className="product-story-image" onClick={() => onImageZoom(financeReportImg)}>
          <img src={financeReportImg} alt="Finance report hub" loading="lazy" />
        </button>
      </article>
    </div>
  </div>
</section>
    </>
  );
}
