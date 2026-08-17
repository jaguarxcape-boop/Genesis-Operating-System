import React from 'react';
import { motion } from 'framer-motion';
import {
  ShieldCheck,
  Globe,
  Fingerprint,
} from 'lucide-react';

const MotionDiv = motion.div;

export default function SecuritySection() {
  return (
    <>
<section className="landing-security-section" id="security">
  <div className="landing-section-shell landing-security-shell">
    <div className="landing-section-heading">
      <span className="section-kicker">Security and governance</span>
      <h2>School data needs clear boundaries.</h2>
      <p>
        GenesisOs is designed around accountable access, tenant separation,
        and practical controls for real school teams.
      </p>
    </div>

    <div className="landing-security-grid">
      <div className="landing-security-card">
        <Globe size={24} />
        <h3>Tenant isolation</h3>
        <p>Each school operates in its own institutional context, with records separated from other schools.</p>
      </div>
      <div className="landing-security-card">
        <Fingerprint size={24} />
        <h3>Traceable actions</h3>
        <p>Important operational changes are built to leave an accountability trail.</p>
      </div>
      <div className="landing-security-card">
        <ShieldCheck size={24} />
        <h3>Role permissions</h3>
        <p>Admins can govern what teachers, accountants, students, and staff are allowed to access.</p>
      </div>
    </div>
  </div>
</section>
    </>
  );
}
