import React, { useEffect, useState, useRef } from 'react';
import { keyframes, motion, useInView } from 'framer-motion';
import { Receipt, FileText, Zap, ShieldCheck } from 'lucide-react';

function StatCounter({ target, isStatic = false, staticValue = '', suffix = '', prefix = '', duration = 1.8 }) {
  const [count, setCount] = useState(0);
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: '-40px' });

  useEffect(() => {
    if (!isInView || isStatic) return;
    let startTimestamp = null;
    let frameId;

    const step = (timestamp) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / (duration * 1000), 1);
      // easeOutExpo for a punchy deceleration
      const ease = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setCount(Math.floor(ease * target));
      if (progress < 1) {
        frameId = window.requestAnimationFrame(step);
      } else {
        setCount(target);
      }
    };
    frameId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frameId);
  }, [isInView, target, duration, isStatic]);

  if (isStatic) {
    return <span ref={ref}>{staticValue}</span>;
  }

  return (
    <span ref={ref}>
      {prefix}{count.toLocaleString()}{suffix}
    </span>
  );
}

const statsData = [
  {
    icon: Receipt,
    iconColor: '#E6643C',
    target: 500000,
    suffix: '+',
    label: 'Receipts Processed',
    sublabel: 'Connected fee collection, balances & ledgers'
  },
  {
    icon: FileText,
    iconColor: '#0284c7',
    target: 100000,
    suffix: '+',
    label: 'Report Cards Generated',
    sublabel: 'GES/NaCCA aligned grading & terminal remarks'
  },
  {
    icon: Zap,
    iconColor: '#f59e0b',
    isStatic: true,
    staticValue: '< 1s',
    label: 'Instant Receipt Generation',
    sublabel: 'Immediate printout & audit-ready transaction record'
  },
  {
    icon: ShieldCheck,
    iconColor: '#10b981',
    target: 100,
    suffix: '%',
    label: 'Campus Isolation',
    sublabel: 'Dedicated multi-tenant security per institution'
  }
];

export default function StatsSection() {
  return (
    <section className="stats-metric-section" style={{ padding: '3.5rem 2rem 2rem', background: 'transparent' }}>
      <div className="story-section-shell" style={{ maxWidth: '1200px', margin: '0 auto' }}>
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '1.5rem',
            background: 'rgba(255, 255, 255, 0.85)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            borderRadius: '20px',
            border: '1px solid rgba(0, 0, 0, 0.06)',
            padding: '2rem 2.5rem',
            boxShadow: '0 20px 40px -15px rgba(0, 0, 0, 0.05)'
          }}
        >
          {statsData.map((stat, idx) => {
            const Icon = stat.icon;
            return (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: idx * 0.1 }}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.4rem',
                  padding: '0.75rem 0.5rem',
                  borderRight: idx < statsData.length - 1 ? '1px solid rgba(0, 0, 0, 0.06)' : 'none'
                }}
                className="stat-card-item"
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.25rem' }}>
                  <div
                    style={{
                      background: `${stat.iconColor}15`,
                      padding: '6px',
                      borderRadius: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <Icon size={18} color={stat.iconColor} />
                  </div>
                  <span style={{ fontSize: '0.82rem', fontWeight: '600', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    {stat.label}
                  </span>
                </div>

                <div style={{ fontSize: '2.5rem', fontWeight: '800', color: '#0f172a', letterSpacing: '-0.03em', lineHeight: 1.1 }}>
                  <StatCounter
                    target={stat.target}
                    isStatic={stat.isStatic}
                    staticValue={stat.staticValue}
                    suffix={stat.suffix}
                  />
                </div>

                <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b', lineHeight: 1.45 }}>
                  {stat.sublabel}
                </p>
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
