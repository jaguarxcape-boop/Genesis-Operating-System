import React from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  MessageCircle,
} from 'lucide-react';

const MotionDiv = motion.div;

export default function FinalCtaSection({ onBookDemo }) {
  return (
    <>
{/* FINAL CTA */}
<section className="story-chapter final-cta">
  <MotionDiv
    style={{ textAlign: 'center', width: '100%', maxWidth: '720px', margin: '0 auto' }}
    initial={{ opacity: 0, y: 30 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true }}
  >
    <h2 className="cta-headline">Ready to modernize your school operations?</h2>
    <p className="cta-subtitle">
      Join forward-thinking school owners. Let us show you exactly how Genesis OS connects your finance, academics, and administration in a free 15-minute walkthrough.
    </p>

    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', marginTop: '2.5rem' }}>
      <button
        className="btn-cta-primary"
        onClick={onBookDemo}
        style={{
          padding: '1.1rem 2.2rem',
          fontSize: '1.05rem',
          fontWeight: '700',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '10px',
          cursor: 'pointer'
        }}
      >
        Request Your Free Setup, We'll Reach Out Within 24 Hours <ArrowUpRight size={18} />
      </button>

      <a
        href="https://wa.me/233558851197?text=Hello%20GenesisOs,%20I'm%20a%20school%20owner/admin%20and%20I%20would%20like%20to%20message%20you."
        target="_blank"
        rel="noreferrer"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          color: 'rgba(255, 255, 255, 0.65)',
          fontSize: '0.9rem',
          textDecoration: 'none',
          transition: 'color 0.2s ease, transform 0.2s ease',
          marginTop: '0.25rem'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.color = '#25D366';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.color = 'rgba(255, 255, 255, 0.65)';
        }}
      >
        <MessageCircle size={15} color="#25D366" />
        <span>Prefer to Chat First, Message Us on WhatsApp</span>
      </a>
    </div>
  </MotionDiv>
</section>
    </>
  );
}
