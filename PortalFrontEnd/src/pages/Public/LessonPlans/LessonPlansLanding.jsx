import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { ArrowRight, BookOpen, CheckCircle2, GraduationCap, LoaderCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { fetchCurriculumCatalog } from '../../../api/public/lessons';
import { fadeSlideUp, staggerContainer, staggerItem } from '../../../motion/presets';
import { Button } from '../../../components/ui/Button';
import SoundControlPopover from '../../../components/Layout/SoundControlPopover';
import { PageHeader } from '../../../components/ui/PageHeader';
import { getLearnBlogUrl } from '../../../routes/paths';
import { isStagingNoIndexHostname } from '../../../api/config';

export default function LessonPlansLanding() {
  const [catalog, setCatalog] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;

    fetchCurriculumCatalog()
      .then((data) => {
        if (active) setCatalog(data);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const levels = catalog?.levels ?? [];
  const pairs = catalog?.pairs ?? [];

  const curriculumSlug = (value) => String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  return (
    <div className="min-h-dvh bg-canvas text-fg-primary">
      <Helmet>
        <title>Ghana NaCCA Lesson Plans for Basic Schools | Genesis OS</title>
        <meta
          name="description"
          content="Browse curriculum-grounded lesson plan resources for Ghanaian Basic and JHS classrooms, aligned with NaCCA learning indicators."
        />
        <link rel="canonical" href="https://genesisengine.org/lesson-plans" />
        <meta name="robots" content={isStagingNoIndexHostname() ? 'noindex,nofollow' : 'index,follow,max-image-preview:large'} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://genesisengine.org/lesson-plans" />
        <meta property="og:title" content="Ghana NaCCA Lesson Plans | Genesis OS" />
        <script type="application/ld+json">
          {JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: 'Ghana NaCCA Lesson Plans',
            url: 'https://genesisengine.org/lesson-plans',
            description: 'Curriculum-grounded lesson plan resources for Ghanaian teachers.',
            isPartOf: {
              '@type': 'WebSite',
              name: 'Genesis OS',
              url: 'https://genesisengine.org',
            },
          })}
        </script>
      </Helmet>

      <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Link to="/" className="flex items-center gap-2 font-display font-bold text-lg text-fg-primary" aria-label="Genesis OS home">
              Genesis OS
            </Link>
            <div className="flex items-center gap-3">
              <a
                href={getLearnBlogUrl()}
                className="inline-flex items-center min-h-11 px-2 text-sm font-semibold text-fg-secondary hover:text-fg-primary transition-colors"
              >
                Blog
              </a>
              <SoundControlPopover />
              <Button asChild size="sm" variant="primary">
                <Link to="/plan">
                  Generate a lesson plan <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <motion.div
          variants={fadeSlideUp}
          initial="initial"
          animate="animate"
          className="mb-12"
        >
          <PageHeader
            eyebrow="Built for Ghanaian classrooms"
            title="NaCCA lesson plans for every Ghanaian classroom"
            description="Create weekly lesson plans, learner notes and teaching documents grounded in the official curriculum indicators used in Ghanaian Basic Schools."
            actions={
              <Button size="lg" asChild>
                <Link to="/plan">
                  Open the lesson plan studio <ArrowRight size={18} aria-hidden="true" />
                </Link>
              </Button>
            }
          />
        </motion.div>

        <motion.div
          variants={staggerContainer}
          initial="initial"
          animate="animate"
          className="grid md:grid-cols-3 gap-6 mb-12"
        >
          <motion.div variants={staggerItem} className="bg-surface border border-border-subtle rounded-xl p-6 shadow-surface">
            <BookOpen size={22} aria-hidden="true" className="mb-3 text-accent" />
            <h2 className="text-base font-semibold text-fg-primary mb-2">Curriculum grounded</h2>
            <p className="text-sm text-fg-muted">Select an official subject, level, strand, sub-strand and learning indicator.</p>
          </motion.div>
          <motion.div variants={staggerItem} className="bg-surface border border-border-subtle rounded-xl p-6 shadow-surface">
            <CheckCircle2 size={22} aria-hidden="true" className="mb-3 text-accent" />
            <h2 className="text-base font-semibold text-fg-primary mb-2">Ready for teaching</h2>
            <p className="text-sm text-fg-muted">Plan activities, assessment, resources, differentiation and learner outcomes.</p>
          </motion.div>
          <motion.div variants={staggerItem} className="bg-surface border border-border-subtle rounded-xl p-6 shadow-surface">
            <GraduationCap size={22} aria-hidden="true" className="mb-3 text-accent" />
            <h2 className="text-base font-semibold text-fg-primary mb-2">Designed for Ghana</h2>
            <p className="text-sm text-fg-muted">Support Basic School and JHS lessons with Ghana-aware classroom contexts.</p>
          </motion.div>
        </motion.div>

        <section className="bg-surface border border-border-subtle rounded-xl p-8 md:p-12 shadow-surface mb-12">
          <div className="mb-8">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-accent">Curriculum catalogue</span>
            <h2 className="text-2xl font-bold text-fg-primary mt-2">Start with a subject</h2>
          </div>

          {!catalog && !failed && (
            <div className="flex items-center gap-2 py-4 text-fg-muted">
              <LoaderCircle size={22} aria-hidden="true" className="animate-spin" />
              <span>Loading curriculum subjects</span>
            </div>
          )}

          {failed && (
            <p className="text-fg-muted py-4">The curriculum catalogue is temporarily unavailable.</p>
          )}

          {catalog && (
            <>
              <div className="grid md:grid-cols-2 gap-4" aria-label="Available curriculum sets">
                {pairs.map((pair) => (
                  <Link
                    key={`${pair.level}-${pair.subject}`}
                    to={`/lesson-plans/${curriculumSlug(pair.level)}/${curriculumSlug(pair.subject)}`}
                    className="flex flex-col gap-3 p-4 border border-border-subtle rounded-lg bg-surface-raised hover:border-border-strong hover:shadow-raised transition-all duration-200 text-fg-primary"
                  >
                    <span className="text-sm text-fg-muted">{pair.level}</span>
                    <strong className="text-base font-semibold">{pair.subject}</strong>
                    <small className="text-sm text-fg-muted">{pair.meta?.indicators_count ?? 0} curriculum indicators</small>
                    <ArrowRight size={18} className="ml-auto text-fg-secondary" aria-hidden="true" />
                  </Link>
                ))}
              </div>
              <p className="mt-6 text-sm text-fg-muted">
                Available levels: {levels.length ? levels.join(', ') : 'Basic and JHS curriculum'}
              </p>
            </>
          )}

          <Button className="mt-6" asChild>
            <Link to="/plan">
              Explore the curriculum in the planner <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </Button>
        </section>
      </main>
    </div>
  );
}
