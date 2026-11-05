import React from 'react';
import { FileCheck2, Mail, Scale } from 'lucide-react';
import { Link } from 'react-router-dom';
import './LessonPlansLanding.css';

export default function CurriculumTrustNotice({ subject, level }) {
  return (
    <aside className="curriculum-trust-notice" aria-labelledby="curriculum-trust-title">
      <div className="curriculum-trust-heading">
        <FileCheck2 size={22} aria-hidden="true" />
        <div>
          <span>Source and review information</span>
          <h2 id="curriculum-trust-title">How this curriculum content is maintained</h2>
        </div>
      </div>
      <p>
        This page presents Ghana curriculum taxonomy extracted into Genesis OS.
        {subject && level ? ` The displayed ${subject} content for ${level} should be checked against the teacher's current official NaCCA and GES requirements before classroom use.` : ' Teachers should check lesson resources against current official NaCCA and GES requirements before classroom use.'}
      </p>
      <ul>
        <li>
          <Scale size={18} aria-hidden="true" />
          AI-generated lesson material is a planning aid, not an official curriculum document.
        </li>
        <li>
          <Mail size={18} aria-hidden="true" />
          Report an incorrect code, description or classroom resource through our support channel.
        </li>
      </ul>
      <Link to="/lesson-plans/editorial-policy">Read our curriculum review policy</Link>
    </aside>
  );
}
