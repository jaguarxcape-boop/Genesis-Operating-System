import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { motion } from 'framer-motion';
import { ArrowRight, BookOpen, LoaderCircle } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { fetchCurriculumCatalog, fetchCurriculumTree } from '../../../api/public/lessons';
import { isStagingNoIndexHostname } from '../../../api/config';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Card, CardContent } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import { fadeSlideUp, staggerContainer, staggerItem } from '../../../motion/presets';
import CurriculumTrustNotice from './CurriculumTrustNotice';

const unslug = (value) =>
  String(value)
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

const slug = (value) =>
  String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export default function CurriculumLessonPlans() {
  const { level, subject } = useParams();
  const [catalog, setCatalog] = useState(null);
  const [tree, setTree] = useState(null);
  const [failed, setFailed] = useState(false);

  const pair = useMemo(() => {
    if (!catalog?.pairs) return null;
    return catalog.pairs.find(
      (item) => slug(item.level) === level && slug(item.subject) === subject
    );
  }, [catalog, level, subject]);

  useEffect(() => {
    let active = true;

    fetchCurriculumCatalog()
      .then((data) => {
        if (!active) return;
        setCatalog(data);
        const match = data.pairs?.find(
          (item) => slug(item.level) === level && slug(item.subject) === subject
        );
        if (!match) return;
        return fetchCurriculumTree({ subject: match.subject, level: match.level });
      })
      .then((data) => {
        if (active && data) setTree(data);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, [level, subject]);

  const displayLevel = pair?.level ?? unslug(level);
  const displaySubject = pair?.subject ?? unslug(subject);
  const canonical = `https://genesisengine.org/lesson-plans/${level}/${subject}`;
  const title = `${displayLevel} ${displaySubject} Lesson Plans | Genesis OS`;
  const strands = tree?.strands ?? [];
  const indicatorCount = tree?.meta?.indicators_count ?? pair?.meta?.indicators_count ?? 0;

  return (
    <div className="min-h-dvh bg-canvas text-fg-primary">
      <Helmet>
        <title>{title}</title>
        <meta
          name="description"
          content={`Create NaCCA-aligned ${displaySubject} lesson plans for ${displayLevel} Ghanaian classrooms. Browse curriculum strands and learning indicators.`}
        />
        <link rel="canonical" href={canonical} />
        <meta name="robots" content={isStagingNoIndexHostname() ? 'noindex,nofollow' : 'index,follow,max-image-preview:large'} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={canonical} />
        <meta property="og:title" content={title} />
      </Helmet>

      <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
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

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
        <motion.section
          variants={fadeSlideUp}
          initial="initial"
          animate="animate"
          className="space-y-4"
        >
          <Badge variant="accent">{displayLevel} curriculum</Badge>
          <h1 className="font-display text-3xl font-bold tracking-tight text-fg-primary sm:text-4xl">
            {displaySubject} lesson plans for {displayLevel}
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-fg-secondary">
            Build Ghana NaCCA-aligned weekly lesson plans using the official strands and learning
            indicators available for {displayLevel} {displaySubject}.
          </p>
          <div>
            <Button asChild size="lg">
              <Link to="/plan">
                <span>Create a {displaySubject} lesson plan</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </motion.section>

        <section
          aria-label="Curriculum summary"
          className="grid grid-cols-1 gap-4 sm:grid-cols-3"
        >
          <Card>
            <CardContent className="p-5">
              <strong className="block font-display text-2xl font-bold text-accent">
                {strands.length || pair?.meta?.strands_count || 0}
              </strong>
              <span className="text-xs font-medium text-fg-muted">Curriculum strands</span>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <strong className="block font-display text-2xl font-bold text-accent">
                {indicatorCount}
              </strong>
              <span className="text-xs font-medium text-fg-muted">Learning indicators</span>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <strong className="block font-display text-2xl font-bold text-accent">
                {tree?.meta?.sub_strands_count ?? pair?.meta?.sub_strands_count ?? 0}
              </strong>
              <span className="text-xs font-medium text-fg-muted">Sub-strands</span>
            </CardContent>
          </Card>
        </section>

        <section className="space-y-5">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-accent">
              Curriculum coverage
            </span>
            <h2 className="font-display text-2xl font-bold text-fg-primary">
              Available teaching areas
            </h2>
          </div>

          {!tree && !failed && (
            <div className="flex items-center gap-2 text-sm text-fg-muted" role="status">
              <LoaderCircle className="h-5 w-5 animate-spin text-accent" aria-hidden="true" />
              <span>Loading curriculum indicators</span>
            </div>
          )}

          {failed && (
            <EmptyState
              title="Curriculum unavailable"
              description="This curriculum page is temporarily unavailable."
            />
          )}

          {tree && strands.length === 0 && (
            <EmptyState
              title="No published content yet"
              description="This subject and level are available, but curriculum content has not been published yet."
            />
          )}

          <motion.div
            variants={staggerContainer}
            initial="initial"
            animate="animate"
            className="space-y-4"
          >
            {strands.map((strand) => (
              <motion.article key={strand.code || strand.id} variants={staggerItem}>
                <Card>
                  <CardContent className="space-y-4 p-6">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-accent-soft text-accent">
                        <BookOpen className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <span className="font-mono text-xs font-bold text-accent">
                          {strand.code}
                        </span>
                        <h3 className="font-display text-lg font-semibold text-fg-primary">
                          {strand.name}
                        </h3>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {strand.sub_strands.map((subStrand) => {
                        const indicators = subStrand.content_standards.flatMap(
                          (standard) => standard.indicators
                        );
                        return (
                          <div
                            key={subStrand.code || subStrand.id}
                            className="space-y-2 rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken/50 p-4"
                          >
                            <div className="flex items-baseline justify-between gap-2">
                              <strong className="font-mono text-xs font-bold text-accent">
                                {subStrand.code}
                              </strong>
                              <small className="text-xs text-fg-muted">
                                {indicators.length} indicators
                              </small>
                            </div>
                            <span className="block text-sm font-medium text-fg-primary">
                              {subStrand.name}
                            </span>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {indicators.map((indicator) => (
                                <Link
                                  key={indicator.code}
                                  to={`/lesson-plans/${level}/${subject}/${indicator.code.replace(
                                    /\./g,
                                    '_'
                                  )}`}
                                  className="rounded-[var(--radius-sm)] border border-border-subtle bg-surface px-2 py-1 font-mono text-xs text-accent transition-colors hover:border-accent hover:bg-accent-soft"
                                >
                                  {indicator.code}
                                </Link>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              </motion.article>
            ))}
          </motion.div>
        </section>

        <CurriculumTrustNotice subject={displaySubject} level={displayLevel} />
      </main>
    </div>
  );
}
