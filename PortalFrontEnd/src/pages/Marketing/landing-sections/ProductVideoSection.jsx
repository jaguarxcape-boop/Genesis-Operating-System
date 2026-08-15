import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Maximize2 } from 'lucide-react';
import { useMediaQuery } from '../../../hooks/useMediaQuery';

export default function ProductVideoSection({ dashboardVideos, onVideoZoom }) {
  const isMobile = useMediaQuery('(max-width: 768px)');
  const [activeStep, setActiveStep] = useState(0);
  const observer = useRef(null);
  const videoRefs = useRef([]);

  const steps = dashboardVideos.map(v => ({ label: v.label }));

  useEffect(() => {
    observer.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const index = parseInt(entry.target.dataset.index, 10);
            if (!isNaN(index)) {
              setActiveStep(index);
            }
          }
        });
      },
      { rootMargin: '-20% 0px -60% 0px', threshold: 0 }
    );

    const elements = document.querySelectorAll('.scroll-spy-item');
    elements.forEach(el => observer.current.observe(el));

    return () => {
      if (observer.current) {
        observer.current.disconnect();
      }
    };
  }, [dashboardVideos]);

  // Programmatically play/pause videos based on activeStep to save massive bandwidth
  useEffect(() => {
    videoRefs.current.forEach((vid, idx) => {
      if (!vid) return;
      if (activeStep === idx) {
        vid.play().catch(e => console.warn("Autoplay blocked:", e));
      } else {
        vid.pause();
      }
    });
  }, [activeStep, isMobile]);

  return (
    <section className="product-video-section" id="features">
      <div className="story-section-shell">
        <div className="story-section-heading story-section-heading--center">
          <span className="section-kicker">Watch GenesisOs in motion</span>
          <h2>Real workflows, not static promises.</h2>
          <p>
            See the student portal, grades, billing, and department dashboards as working product experiences.
          </p>
        </div>

        <div className="scroll-spy-layout">
          {/* LEFT: Sticky Sidebar */}
          <aside className="scroll-spy-sidebar">
            <div className="scroll-spy-nav">
              <div className="scroll-spy-line">
                <motion.div 
                  className="scroll-spy-progress" 
                  initial={{ height: 0 }}
                  animate={{ height: `${(activeStep / (steps.length - 1)) * 100}%` }}
                  transition={{ duration: 0.3 }}
                />
              </div>
              <div className="scroll-spy-labels">
                {steps.map((step, idx) => (
                  <div 
                    key={idx} 
                    className={`scroll-spy-label ${activeStep === idx ? 'active' : ''}`}
                    onClick={() => {
                      const elements = document.querySelectorAll('.scroll-spy-item');
                      if (elements[idx]) {
                        elements[idx].scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }
                    }}
                  >
                    {step.label}
                  </div>
                ))}
              </div>
            </div>
          </aside>

          {/* RIGHT: Scrolling Content */}
          <div className="scroll-spy-content">
            {dashboardVideos.map((video, idx) => (
              <article className="product-video-card product-video-card--featured scroll-spy-item" data-index={idx} key={video.label}>
                <div className="product-video-frame product-video-frame--zoomable">
                  {isMobile ? (
                    <video 
                      key={`mobile-${idx}`}
                      ref={el => videoRefs.current[idx] = el}
                      muted loop playsInline preload="none" aria-label={`${video.label} mobile preview`}
                    >
                      {video.smallWebm && <source src={video.smallWebm} type="video/webm" />}
                      {video.smallMp4 && <source src={video.smallMp4} type="video/mp4" />}
                      Your browser does not support HTML5 video.
                    </video>
                  ) : (
                    <video 
                      key={`desktop-${idx}`}
                      ref={el => videoRefs.current[idx] = el}
                      muted loop playsInline preload="none" aria-label={`${video.label} desktop preview`}
                    >
                      {video.webm && <source src={video.webm} type="video/webm" />}
                      {video.mp4 && <source src={video.mp4} type="video/mp4" />}
                      Your browser does not support HTML5 video.
                    </video>
                  )}
                  <button
                    type="button"
                    className="product-video-zoom"
                    onClick={() => onVideoZoom(video)}
                    aria-label={`Zoom ${video.label} video`}
                  >
                    <Maximize2 size={18} />
                    <span>Zoom</span>
                  </button>
                </div>
                <div>
                  <span>{video.label}</span>
                  <h3>{video.title}</h3>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
