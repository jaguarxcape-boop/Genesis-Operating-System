import React from 'react';
import { motion, useInView } from 'framer-motion';
import { useRef } from 'react';
import { UserPlus, BarChart2, FileCheck2, Award, ArrowRight } from 'lucide-react';

const STEPS = [
  {
    icon: UserPlus,
    color: '#0ea5e9', // Using unified professional blue
    number: '01',
    title: 'Student Enrolled',
    desc: 'A new student record is created, linked to a class, fee structure, and academic term automatically.',
  },
  {
    icon: BarChart2,
    color: '#0ea5e9',
    number: '02',
    title: 'Grades Calculated',
    desc: 'As teachers record marks, the Grading Engine aggregates CA and Exam scores, derives totals and remarks in real time.',
  },
  {
    icon: FileCheck2,
    color: '#0ea5e9',
    number: '03',
    title: 'Report Generated',
    desc: 'At term-end, the Report Card Agent assembles a fully GES/NaCCA-compliant terminal report — no spreadsheet needed.',
  },
  {
    icon: Award,
    color: '#0ea5e9',
    number: '04',
    title: 'Promotion Decided',
    desc: 'The Promotion Engine reviews full-year performance and produces data-backed promotion or retention recommendations.',
  },
];

function WorkflowStep({ step, index, isLast }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });
  const Icon = step.icon;

  return (
    <div className="workflow-step-wrapper" ref={ref}>
      <motion.div
        className="workflow-step"
        initial={{ opacity: 0, y: 30 }}
        animate={inView ? { opacity: 1, y: 0 } : {}}
        transition={{ duration: 0.55, delay: index * 0.15 }}
      >
        {/* Number badge */}
        <div className="workflow-step-num">{step.number}</div>

        {/* Icon ring */}
        <div
          className="workflow-step-icon"
          style={{ color: step.color }}
        >
          <Icon size={26} strokeWidth={1.5} />
        </div>

        <h3 className="workflow-step-title">{step.title}</h3>
        <p className="workflow-step-desc">{step.desc}</p>
      </motion.div>

      {/* Connector arrow — hidden on last step */}
      {!isLast && (
        <motion.div
          className="workflow-connector"
          initial={{ opacity: 0, scaleX: 0 }}
          animate={inView ? { opacity: 1, scaleX: 1 } : {}}
          transition={{ duration: 0.5, delay: index * 0.15 + 0.3 }}
        >
          <ArrowRight size={20} className="workflow-connector-arrow" />
        </motion.div>
      )}
    </div>
  );
}

export default function AgentWorkflowSection() {
  return (
    <section className="agent-workflow-section" id="solutions">
      <div className="story-section-shell">

        {/* Heading */}
        <motion.div
          className="story-section-heading story-section-heading--center"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <span className="section-kicker" style={{ color: '#0ea5e9' }}>The Agentic Loop</span>
          <h2>From enrollment to graduation. Automated.</h2>
          <p className="workflow-sub">
            Genesis OS agents handle the full student lifecycle — so your staff focus on
            teaching, not paperwork.
          </p>
        </motion.div>

        {/* Steps row */}
        <div className="workflow-steps-row">
          {STEPS.map((step, i) => (
            <WorkflowStep
              key={step.number}
              step={step}
              index={i}
              isLast={i === STEPS.length - 1}
            />
          ))}
        </div>

      </div>
    </section>
  );
}
