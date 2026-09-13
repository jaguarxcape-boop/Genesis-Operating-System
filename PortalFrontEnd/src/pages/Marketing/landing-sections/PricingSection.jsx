import React, { useEffect, useState } from 'react';
import { Check, X, Info, AlertCircle } from 'lucide-react';
import GenesisLoader from '../../../components/Common/GenesisLoader';
import { fetchSubscriptionCatalog, buildPlanCards } from './subscriptionCatalog';

function FeatureItem({ feature, accentColor }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <li style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', color: feature.included ? '#cbd5e1' : '#475569' }}>
      {feature.included ? (
        <Check size={18} color={accentColor} style={{ flexShrink: 0, marginTop: '2px' }} />
      ) : (
        <X size={18} color="#334155" style={{ flexShrink: 0, marginTop: '2px' }} />
      )}
      <div style={{ flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.95rem', lineHeight: '1.4' }}>{feature.text}</span>

          {feature.comingSoon && (
            <span style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              background: 'rgba(245, 158, 11, 0.15)',
              color: '#f59e0b',
              padding: '0.15rem 0.4rem',
              borderRadius: '999px',
              whiteSpace: 'nowrap',
              marginTop: '0.15rem'
            }}>
              Coming Soon
            </span>
          )}

          {feature.subtext && (
            <button
              onClick={() => setIsOpen(!isOpen)}
              style={{
                background: 'none',
                border: 'none',
                padding: '2px',
                cursor: 'pointer',
                color: isOpen ? accentColor : '#64748b',
                display: 'flex',
                alignItems: 'center',
                transition: 'color 0.2s',
                marginTop: '1px'
              }}
              title="Show details"
            >
              <Info size={16} />
            </button>
          )}
        </div>
        {feature.subtext && isOpen && (
          <span style={{ fontSize: '0.8rem', fontStyle: 'italic', color: '#94a3b8', display: 'block', marginTop: '0.25rem' }}>
            {feature.subtext}
          </span>
        )}
      </div>
    </li>
  );
}

export default function PricingSection({ onBookDemo }) {
  const [catalogState, setCatalogState] = useState({ status: 'loading', tiers: [] });

  // Packages (name, seat price, included features) are fetched from the same
  // subscription catalog that seeds the backend, so the landing page can never
  // advertise a tier the platform does not actually grant.
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    (async () => {
      try {
        const catalog = await fetchSubscriptionCatalog(controller.signal);
        if (cancelled) return;
        setCatalogState({ status: 'ready', tiers: buildPlanCards(catalog) });
      } catch (err) {
        if (cancelled || err?.name === 'AbortError') return;
        console.error('[PricingSection] Failed to load subscription catalog:', err);
        setCatalogState({ status: 'error', tiers: [] });
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const tiers = catalogState.tiers;

  return (
    <section id="pricing" style={{
      padding: '5rem 1.5rem',
      background: '#020617',
      position: 'relative',
      overflow: 'hidden'
    }}>
      {/* Background glow effects */}
      <div style={{
        position: 'absolute',
        top: '20%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: '600px',
        height: '600px',
        background: 'radial-gradient(circle, rgba(6,182,212,0.05) 0%, transparent 60%)',
        pointerEvents: 'none'
      }} />

      <div style={{ maxWidth: '1200px', margin: '0 auto', position: 'relative', zIndex: 1 }}>
        <div style={{ textAlign: 'center', marginBottom: '4rem' }}>
          <h2 style={{ fontSize: '2.5rem', fontWeight: '800', color: 'white', marginBottom: '1rem', letterSpacing: '-0.02em' }}>
            Choose the level of support your school needs.
          </h2>
          <p style={{ fontSize: '1.1rem', color: '#94a3b8', maxWidth: '600px', margin: '0 auto' }}>
            From essential digital management to intelligent school-wide automation.
          </p>
        </div>

        <div style={{
          display: 'flex',
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: '2rem',
          justifyContent: 'center',
          alignItems: 'stretch'
        }}>
          {catalogState.status === 'loading' && (
            <div style={{ minHeight: '320px', position: 'relative', width: '100%' }}>
              <GenesisLoader loading={true} message="Loading packages..." />
            </div>
          )}

          {catalogState.status === 'error' && (
            <div style={{
              width: '100%',
              maxWidth: '560px',
              margin: '0 auto',
              textAlign: 'center',
              padding: '3rem 1.5rem',
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: '16px'
            }}>
              <AlertCircle size={28} color="#f59e0b" />
              <p style={{ color: '#cbd5e1', fontSize: '1rem', lineHeight: 1.6, margin: '1rem 0 1.5rem' }}>
                We couldn't load the latest packages right now. Please refresh the page, or book a demo and we'll walk you through pricing.
              </p>
              <button
                onClick={onBookDemo}
                style={{
                  padding: '0.85rem 1.75rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #06b6d4, #3b82f6)',
                  color: 'white',
                  fontSize: '1rem',
                  fontWeight: '600',
                  cursor: 'pointer'
                }}
              >
                Book a Demo
              </button>
            </div>
          )}

          {tiers.map((tier, index) => (
            <div key={index} style={{
              flex: '1 1 340px',
              maxWidth: '380px',
              background: '#0f172a',
              border: `1px solid ${tier.popular ? tier.accentColor : '#1e293b'}`,
              borderRadius: '16px',
              padding: '2.5rem',
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: tier.popular ? '0 20px 40px -15px rgba(6,182,212,0.15)' : 'none',
              transform: tier.popular ? 'scale(1.02)' : 'none',
              zIndex: tier.popular ? 2 : 1,
              transition: 'transform 0.3s ease'
            }}>
              {tier.popular && (
                <div style={{
                  position: 'absolute',
                  top: '-12px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  background: `linear-gradient(90deg, ${tier.accentColor}, #3b82f6)`,
                  color: 'white',
                  fontSize: '0.8rem',
                  fontWeight: '700',
                  padding: '0.25rem 1rem',
                  borderRadius: '999px',
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase'
                }}>
                  Most Popular
                </div>
              )}

              <h3 style={{ fontSize: '1.5rem', fontWeight: '700', color: 'white', margin: '0 0 0.5rem 0' }}>
                {tier.name}
              </h3>
              <p style={{ color: '#94a3b8', fontSize: '0.95rem', margin: '0 0 1rem 0', minHeight: '40px' }}>
                {tier.description}
              </p>



              <div style={{ marginBottom: '2rem' }}>
                <span style={{ fontSize: '3rem', fontWeight: '800', color: 'white', letterSpacing: '-0.02em' }}>{tier.price}</span>
                <span style={{ color: '#64748b', fontSize: '1rem', marginLeft: '0.25rem' }}>{tier.period}</span>
                {tier.example && (
                  <span style={{ display: 'block', color: tier.accentColor, fontSize: '0.85rem', fontWeight: '600', marginTop: '0.5rem', background: 'rgba(255,255,255,0.03)', padding: '0.35rem 0.75rem', borderRadius: '4px', borderLeft: `3px solid ${tier.accentColor}`, width: 'fit-content' }}>
                    {tier.example}
                  </span>
                )}
              </div>

              {/* What you get */}
              <div style={{ marginBottom: '2rem' }}>
                <p style={{ color: 'white', fontWeight: '700', marginBottom: '1rem', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  What you get
                </p>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {tier.features.map((feature, fIndex) => (
                    <FeatureItem key={fIndex} feature={feature} accentColor={tier.accentColor} />
                  ))}
                </ul>
              </div>

              {/* What it saves */}
              <div style={{ marginBottom: '2rem', padding: '1.25rem', background: 'rgba(255,255,255,0.03)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)' }}>
                <p style={{ color: 'white', fontWeight: '700', marginBottom: '0.75rem', fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ color: tier.accentColor }}>⚡</span> What it saves
                </p>
                <p style={{ color: '#cbd5e1', fontSize: '0.9rem', lineHeight: '1.6', margin: 0, fontWeight: '500' }}>
                  {tier.saves}
                </p>
              </div>

              {/* Convenience */}
              <div style={{ marginBottom: '2.5rem', flexGrow: 1 }}>
                <p style={{ color: 'white', fontWeight: '700', marginBottom: '1.25rem', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Convenience Breakdown
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {tier.convenience.map((item, cIndex) => (
                    <div key={cIndex} style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontWeight: '700', color: tier.accentColor, fontSize: '0.9rem', marginBottom: '0.2rem' }}>{item.role}</span>
                      <span style={{ color: '#94a3b8', fontSize: '0.9rem', lineHeight: '1.4' }}>{item.desc}</span>
                    </div>
                  ))}
                </div>
              </div>
              
              {/* Promise */}
              <div style={{ textAlign: 'center', marginBottom: '2.5rem', padding: '1.5rem 1rem', background: `linear-gradient(to right, transparent, rgba(255,255,255,0.03), transparent)` }}>
                <p style={{ fontSize: '1.15rem', fontWeight: '600', color: 'white', margin: 0 }}>
                  "{tier.promise}"
                </p>
              </div>

              <button style={{
                width: '100%',
                padding: '1rem',
                borderRadius: '8px',
                border: 'none',
                background: tier.popular ? `linear-gradient(135deg, ${tier.accentColor}, #3b82f6)` : '#1e293b',
                color: 'white',
                fontSize: '1rem',
                fontWeight: '600',
                cursor: 'pointer',
                marginBottom: '1rem',
                transition: 'filter 0.2s',
              }}
                onMouseOver={(e) => e.currentTarget.style.filter = 'brightness(1.1)'}
                onMouseOut={(e) => e.currentTarget.style.filter = 'none'}
                onClick={onBookDemo}
              >
                {tier.buttonText}
              </button>
            </div>
          ))}
        </div>

        <div style={{ textAlign: 'center', marginTop: '3rem', color: '#64748b', fontSize: '0.9rem', lineHeight: '1.6' }}>
          <p style={{ margin: '0 0 0.5rem 0', color: '#cbd5e1', fontWeight: '500' }}>Pay based on active students enrolled during the term.</p>
          <p style={{ margin: 0 }}>No setup fee. No software licensing fee.</p>
          <p style={{ margin: 0 }}>All plans include secure cloud hosting, school setup assistance, and regular platform updates.</p>
          <p style={{ margin: 0 }}>Bulk SMS credits and payment gateway transaction charges are billed separately.</p>
        </div>
      </div>
    </section>
  );
}
