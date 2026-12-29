import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, LoaderCircle } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { fetchCurriculumIndicator } from '../../../api/public/lessons';
import { isStagingNoIndexHostname } from '../../../api/config';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Card, CardContent } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { fadeSlideUp } from '../../../motion/presets';
import CurriculumTrustNotice from './CurriculumTrustNotice';

const values = (value) =>
  Array.isArray(value) ? value.filter((item) => typeof item === 'string' && item.trim()) : [];

export default function IndicatorLessonPlan() {
  const { indicatorCode, level, subject } = useParams();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const code = decodeURIComponent(indicatorCode).replace(/_/g, '.');
  const canonical = `https://genesisengine.org/lesson-plans/${level}/${subject}/${indicatorCode}`;

  useEffect(() => {
    let active = true;
    fetchCurriculumIndicator(code)
      .then((result) => {
        if (active) setData(result);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [code]);

  const display = data ?? {};
  const indicator = display.indicator ?? {};
  const competencies = values(indicator.core_competencies);
  const practices = values(indicator.subject_specific_practices);
  const exemplars = values(indicator.exemplars);
  const title = `${code} ${display.subject ?? ''} Lesson Plan Indicator | Genesis OS`;

  return (
    <div className="min-h-dvh bg-canvas text-fg-primary">
      <Helmet>
        <title>{title}</title>
        <meta
          name="description"
          content={`${display.subject ?? ''} ${display.level ?? ''} lesson plan for NaCCA indicator ${code}: ${
            indicator.description ?? ''
          }`}
        />
        <link rel="canonical" href={canonical} />
        <meta name="robots" content={isStagingNoIndexHostname() ? 'noindex,nofollow' : 'index,follow,max-image-preview:large'} />
        <meta property="og:type" content="article" />
        <meta property="og:url" content={canonical} />
        <meta property="og:title" content={title} />
      </Helmet>

      <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link
            to="/lesson-plans"
            className="font-display text-base font-bold tracking-tight text-fg-primary hover:text-accent"
          >
            Ghana Lesson Plans
          </Link>
          <Button asChild size="sm">
            <Link to="/plan">
              <span>Generate a plan</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
        <motion.section
          variants={fadeSlideUp}
          initial="initial"
          animate="animate"
          className="space-y-4"
        >
          <Badge variant="accent" className="font-mono">
            NaCCA indicator {code}
          </Badge>
          <h1 className="font-display text-3xl font-bold tracking-tight text-fg-primary sm:text-4xl">
            {display.subject ?? 'Ghana'} lesson plan for {code}
          </h1>
          {indicator.description && (
            <p className="max-w-2xl text-base leading-relaxed text-fg-secondary">
              {indicator.description}
            </p>
          )}
          <div>
            <Button asChild size="lg">
              <Link to="/plan">
                <span>Create this lesson plan</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </motion.section>

        {!data && !failed && (
          <div className="flex items-center gap-2 text-sm text-fg-muted" role="status">
            <LoaderCircle className="h-5 w-5 animate-spin text-accent" aria-hidden="true" />
            <span>Loading curriculum indicator</span>
          </div>
        )}

        {failed && (
          <EmptyState
            title="Indicator unavailable"
            description="This curriculum indicator is unavailable."
          />
        )}

        {data && (
          <div className="space-y-6">
            <Card>
              <CardContent className="space-y-4 p-6">
                <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-accent">
                  Curriculum context
                </span>
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <dt className="text-xs font-medium text-fg-muted">Subject</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-fg-primary">
                      {display.subject}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-fg-muted">Level</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-fg-primary">
                      {display.level}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-fg-muted">Content standard</dt>
                    <dd className="mt-0.5 font-mono text-sm font-semibold text-accent">
                      {display.content_standard?.code}
                    </dd>
                  </div>
                </dl>
                {display.content_standard?.description && (
                  <p className="border-t border-border-subtle pt-3 text-sm leading-relaxed text-fg-secondary">
                    {display.content_standard.description}
                  </p>
                )}
              </CardContent>
            </Card>

            {exemplars.length > 0 && (
              <Card>
                <CardContent className="space-y-4 p-6">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-accent">
                      Suggested classroom coverage
                    </span>
                    <h2 className="font-display text-xl font-bold text-fg-primary">
                      Teaching activities to consider
                    </h2>
                  </div>
                  <ul className="space-y-2.5">
                    {exemplars.map((item, index) => (
                      <li
                        key={`${item}-${index}`}
                        className="flex items-start gap-2.5 text-sm text-fg-secondary"
                      >
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-success"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            {(competencies.length > 0 || practices.length > 0) && (
              <Card>
                <CardContent className="space-y-4 p-6">
                  <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-accent">
                    Expected development
                  </span>
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    <div className="space-y-2">
                      <h2 className="font-display text-base font-semibold text-fg-primary">
                        Core competencies
                      </h2>
                      <ul className="list-disc space-y-1.5 pl-4 text-sm text-fg-secondary">
                        {competencies.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-2">
                      <h2 className="font-display text-base font-semibold text-fg-primary">
                        Subject practices
                      </h2>
                      <ul className="list-disc space-y-1.5 pl-4 text-sm text-fg-secondary">
                        {practices.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            <CurriculumTrustNotice subject={display.subject} level={display.level} />
          </div>
        )}
      </main>
    </div>
  );
}
