import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { ArrowRight, BookOpen, CheckCircle2, GraduationCap, LoaderCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { fetchCurriculumCatalog } from '../../../api/public/lessons';
import './LessonPlansLanding.css';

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
    <div className="lesson-plans-page">
      <Helmet>
        <title>Ghana NaCCA Lesson Plans for Basic Schools | Genesis OS</title>
        <meta
          name="description"
          content="Browse curriculum-grounded lesson plan resources for Ghanaian Basic and JHS classrooms, aligned with NaCCA learning indicators."
        />
        <link rel="canonical" href="https://genesisengine.org/lesson-plans" />
        <meta name="robots" content="index,follow,max-image-preview:large" />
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

      <header className="lesson-plans-nav">
        <Link to="/" className="lesson-plans-brand" aria-label="Genesis OS home">
          Genesis OS
        </Link>
        <Link to="/plan" className="lesson-plans-primary-action">
          Generate a lesson plan
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </header>

      <main>
        <section className="lesson-plans-hero">
          <div className="lesson-plans-eyebrow">
            <GraduationCap size={17} aria-hidden="true" />
            Built for Ghanaian classrooms
          </div>
          <h1>NaCCA lesson plans for every Ghanaian classroom</h1>
          <p>
            Create weekly lesson plans, learner notes and teaching documents grounded in the
            official curriculum indicators used in Ghanaian Basic Schools.
          </p>
          <Link to="/plan" className="lesson-plans-primary-action lesson-plans-hero-action">
            Open the lesson plan studio
            <ArrowRight size={19} aria-hidden="true" />
          </Link>
        </section>

        <section className="lesson-plans-proof" aria-label="Planner benefits">
          <article>
            <CheckCircle2 size={22} aria-hidden="true" />
            <div>
              <h2>Curriculum grounded</h2>
              <p>Select an official subject, level, strand, sub-strand and learning indicator.</p>
            </div>
          </article>
          <article>
            <BookOpen size={22} aria-hidden="true" />
            <div>
              <h2>Ready for teaching</h2>
              <p>Plan activities, assessment, resources, differentiation and learner outcomes.</p>
            </div>
          </article>
          <article>
            <GraduationCap size={22} aria-hidden="true" />
            <div>
              <h2>Designed for Ghana</h2>
              <p>Support Basic School and JHS lessons with Ghana-aware classroom contexts.</p>
            </div>
          </article>
        </section>

        <section className="lesson-plans-catalog">
          <div>
            <span>Curriculum catalogue</span>
            <h2>Start with a subject</h2>
          </div>

          {!catalog && !failed && (
            <div className="lesson-plans-loading" role="status">
              <LoaderCircle size={22} aria-hidden="true" />
              Loading curriculum subjects
            </div>
          )}

          {failed && (
            <p className="lesson-plans-loading">The curriculum catalogue is temporarily unavailable.</p>
          )}

          {catalog && (
            <>
              <div className="lesson-plans-curriculum-grid" aria-label="Available curriculum sets">
                {pairs.map((pair) => (
                  <Link
                    key={`${pair.level}-${pair.subject}`}
                    to={`/lesson-plans/${curriculumSlug(pair.level)}/${curriculumSlug(pair.subject)}`}
                    className="lesson-plans-curriculum-card"
                  >
                    <span>{pair.level}</span>
                    <strong>{pair.subject}</strong>
                    <small>{pair.meta?.indicators_count ?? 0} curriculum indicators</small>
                    <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                ))}
              </div>
              <p className="lesson-plans-levels">
                Available levels: {levels.length ? levels.join(', ') : 'Basic and JHS curriculum'}
              </p>
            </>
          )}

          <Link to="/plan" className="lesson-plans-secondary-action">
            Explore the curriculum in the planner
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </section>
      </main>
    </div>
  );
}
