import React from 'react';
import { motion } from 'framer-motion';
import {
  GraduationCap,
  FileText,
  CalendarDays,
  Wallet,
  TrendingUp,
  ShieldCheck,
} from 'lucide-react';

const AGENTS = [
  {
    icon: GraduationCap,
    color: '#0ea5e9', // Sky blue
    name: 'Grading Engine',
    desc: 'Automatically calculates CA + Exam scores, derives letter grades and teacher remarks in seconds.',
  },
  {
    icon: FileText,
    color: '#0ea5e9',
    name: 'Report Card Agent',
    desc: 'Assembles GES/NaCCA-compliant terminal reports from live grade data, ready to print.',
  },
  {
    icon: CalendarDays,
    color: '#0ea5e9',
    name: 'Calendar Intelligence',
    desc: 'Generates academic calendars, tracks school days, holidays, and attendance windows per term.',
  },
  {
    icon: Wallet,
    color: '#0ea5e9',
    name: 'Finance Reconciler',
    desc: 'Posts fee payments, flags outstanding balances, and generates audit-ready receipts instantly.',
  },
  {
    icon: TrendingUp,
    color: '#0ea5e9',
    name: 'Promotion Engine',
    desc: 'Evaluates end-of-year academic performance and generates promotion recommendations per student.',
  },
  {
    icon: ShieldCheck,
    color: '#0ea5e9',
    name: 'Security Agent',
    desc: 'Enforces tenant-level isolation, SMS OTP, and a full audit log for every sensitive action.',
  },
];

export default function AiCapabilitiesStrip() {
  return (
    <section className="ai-strip">
      <div className="ai-strip-inner">
        <motion.div
          className="ai-strip-heading"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <span className="ai-strip-kicker">Autonomous Agents</span>
          <h2 className="ai-strip-title">
            Six agents. One school.{' '}
            <span className="ai-strip-title-accent">Zero manual work.</span>
          </h2>
          <p className="ai-strip-sub">
            Every major school operation runs through a dedicated Genesis OS agent —
            each one handling its domain automatically while feeding data to the others.
          </p>
        </motion.div>

        <div className="ai-strip-grid">
          {AGENTS.map((agent, i) => {
            const Icon = agent.icon;
            return (
              <motion.div
                key={agent.name}
                className="ai-agent-card"
                initial={{ opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: i * 0.08 }}
                whileHover={{ y: -4, transition: { duration: 0.2 } }}
              >
                <div
                  className="ai-agent-icon"
                  style={{ color: agent.color }}
                >
                  <Icon size={24} strokeWidth={1.5} />
                </div>
                <h3 className="ai-agent-name">{agent.name}</h3>
                <p className="ai-agent-desc">{agent.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
