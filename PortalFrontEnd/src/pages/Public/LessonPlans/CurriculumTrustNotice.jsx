import React from 'react';
import { FileCheck2, Mail, Scale } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent } from '../../../components/ui/Card';

export default function CurriculumTrustNotice({ subject, level }) {
  return (
    <aside aria-labelledby="curriculum-trust-title" className="mt-10">
      <Card className="border-[var(--accent-primary-border)] bg-surface">
        <CardContent className="space-y-4 p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-accent-soft text-accent">
              <FileCheck2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-accent">
                Source and review information
              </span>
              <h2
                id="curriculum-trust-title"
                className="font-display text-lg font-semibold text-fg-primary"
              >
                How this curriculum content is maintained
              </h2>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-fg-secondary">
            This page presents Ghana curriculum taxonomy extracted into Genesis OS.
            {subject && level
              ? ` The displayed ${subject} content for ${level} should be checked against the teacher's current official NaCCA and GES requirements before classroom use.`
              : ' Teachers should check lesson resources against current official NaCCA and GES requirements before classroom use.'}
          </p>

          <ul className="space-y-2 text-xs text-fg-muted">
            <li className="flex items-start gap-2">
              <Scale className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>
                AI-generated lesson material is a planning aid, not an official curriculum document.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>
                Report an incorrect code, description or classroom resource through our support
                channel.
              </span>
            </li>
          </ul>

          <Link
            to="/lesson-plans/editorial-policy"
            className="inline-block text-xs font-semibold text-accent underline-offset-4 hover:underline"
          >
            Read our curriculum review policy
          </Link>
        </CardContent>
      </Card>
    </aside>
  );
}
