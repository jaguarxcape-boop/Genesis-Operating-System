import React, { useState } from 'react';
import { Check, X, Info } from 'lucide-react';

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
  const tiers = [
    {
      name: 'Core',
      price: 'GH₵ 10',
      period: '/ student / term',
      example: 'e.g., GH₵ 3,000 / term for 300 students',
      description: 'Digitise your school\'s essentials.',
      promise: 'You manage it digitally.',
      features: [
        { text: 'Student Information System', included: true },
        { text: 'Staff Management', included: true },
        { text: 'Grades & Report Cards', included: true },
        { text: 'AI-Assisted Grade Entry', subtext: 'Extract grades from photos or upload Excel sheets', included: true },
        { text: 'Digital Attendance', included: true },
        { text: 'Basic Fee Management', included: true },
        { text: 'Attendance SMS', included: true },
        { text: 'Mass Email', included: true },
        { text: 'Free Setup & Training', included: true },
        { text: 'Standard Support', included: true },
      ],
      saves: 'Paperwork • Manual records • Repeated data entry • Time',
      convenience: [
        { role: 'Teachers', desc: 'Access and manage records digitally' },
        { role: 'Parents', desc: 'Stay informed through attendance alerts' },
        { role: 'Students', desc: 'Digitally organised school records' },
        { role: 'Administrators', desc: 'Find information instantly' },
        { role: 'School', desc: 'One connected digital system' },
      ],
      popular: false,
      buttonText: 'Start Free Trial',
      accentColor: '#334155'
    },
    {
      name: 'Convenience',
      price: 'GH₵ 15',
      period: '/ student / term',
      example: 'e.g., GH₵ 4,500 / term for 300 students',
      description: 'Automate routine work and keep your school connected.',
      promise: 'GenesisOS does more of it for you.',
      features: [
        { text: 'Everything in Core', subtext: 'All features from the Core tier are included', included: true },
        { text: 'Online Fee Payments', subtext: 'Accept school-fee payments online through Paystack', included: true },
        { text: 'Automatic Payment Recording', subtext: 'Payments are automatically reconciled against student accounts', included: true },
        { text: 'Parent & Student Portals', subtext: 'Dedicated interactive dashboards for students and parents', included: true },
        { text: 'Automated Parent Communications', subtext: 'Automatically notify parents about school announcements and activities', included: true },
        { text: 'Digital Clearances', subtext: 'Digitise the end-of-term student clearance process without paper sign-offs', included: true },
        { text: 'Advanced Academic Management', subtext: 'Student rankings, mock examinations, and academic performance analysis', included: true },
        { text: 'Priority Support', subtext: 'Get fast-tracked help from our support team via dedicated WhatsApp and email channels', included: true },
      ],
      saves: 'Manual grade entry • Payment queues • Payment chasing • Repetitive communication • Administrative work',
      convenience: [
        { role: 'Teachers', desc: 'Upload grades instead of typing them one by one' },
        { role: 'Parents', desc: 'Pay fees and access information from anywhere' },
        { role: 'Students', desc: 'Access school services digitally' },
        { role: 'Administrators', desc: 'Payments and routine processes happen automatically' },
        { role: 'School', desc: 'Collect fees and communicate without constant human intervention' },
      ],
      popular: true,
      buttonText: 'Start Free Trial',
      accentColor: '#06b6d4'
    },
    {
      name: 'Intelligence',
      price: 'GH₵ 25',
      period: '/ student / term',
      example: 'e.g., GH₵ 7,500 / term for 300 students',
      description: 'Know what is happening across your school.',
      promise: 'GenesisOS helps you know what to do next.',
      features: [
        { text: 'Everything in Convenience', subtext: 'All features from the Convenience tier are included', included: true },
        { text: 'Advanced School Analytics', subtext: 'Deep insights into school performance, finance, and attendance trends', included: true },
        { text: 'Student Performance Alerts', subtext: 'Automatically identify students who are falling behind academically', included: true },
        { text: 'Academic Performance Insights', subtext: 'Identify performance trends across students, classes and subjects', included: true },
        { text: 'Financial Insights & Reporting', subtext: 'Advanced financial intelligence & reporting', included: true },
        { text: 'Staff Payroll Management*', subtext: 'Automate monthly staff salary calculations, deductions, and generate digital payslips', comingSoon: true, included: true },
        { text: 'Custom School Domain', subtext: "Use your school's own domain for the GenesisOS portal", included: true },
        { text: 'Dedicated Account Manager', subtext: "A named GenesisOS representative who helps your school with onboarding, adoption and ongoing support", included: true },
        { text: 'Inter-School Debt Check*', subtext: "Identify outstanding school obligations reported by participating schools when processing a new admission", comingSoon: true, included: true },
      ],
      saves: 'Manual analysis • Report compilation • Data hunting • Financial reconciliation • Management time',
      convenience: [
        { role: 'Teachers', desc: 'Know which students need attention' },
        { role: 'Parents', desc: 'Gain greater visibility into their child\'s progress' },
        { role: 'Students', desc: 'Get earlier academic intervention' },
        { role: 'Administrators', desc: 'See trends without manually compiling reports' },
        { role: 'School Leadership', desc: 'Know what needs attention and act earlier' },
      ],
      popular: false,
      buttonText: 'Book a Demo',
      accentColor: '#6366f1'
    }
  ];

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
