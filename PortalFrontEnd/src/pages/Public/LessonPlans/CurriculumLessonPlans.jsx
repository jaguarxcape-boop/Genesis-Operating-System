import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { ArrowRight, BookOpen, LoaderCircle } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { fetchCurriculumCatalog, fetchCurriculumTree } from '../../../api/public/lessons';
import './LessonPlansLanding.css';
import CurriculumTrustNotice from './CurriculumTrustNotice';

const unslug = (value) => String(value)
  .split('-')
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join(' ');

const slug = (value) => String(value)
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
    return catalog.pairs.find((item) =>
      slug(item.level) === level && slug(item.subject) === subject
    );
  }, [catalog, level, subject]);

  useEffect(() => {
    let active = true;

    fetchCurriculumCatalog()
      .then((data) => {
        if (!active) return;
        setCatalog(data);
        const match = data.pairs?.find((item) =>
          slug(item.level) === level && slug(item.subject) === subject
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
    <div className="lesson-plans-page curriculum-lesson-plans-page">
      <Helmet>
        <title>{title}</title>
        <meta
          name="description"
          content={`Create NaCCA-aligned ${displaySubject} lesson plans for ${displayLevel} Ghanaian classrooms. Browse curriculum strands and learning indicators.`}
        />
        <link rel="canonical" href={canonical} />
        <meta name="robots" content="index,follow,max-image-preview:large" />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={canonical} />
        <meta property="og:title" content={title} />
      </Helmet>

      <header className="lesson-plans-nav">
        <Link to="/lesson-plans" className="lesson-plans-brand">
          Ghana Lesson Plans
        </Link>
        <Link to="/plan" className="lesson-plans-primary-action">
          Generate a plan
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </header>

      <main>
        <section className="curriculum-detail-hero">
          <div className="lesson-plans-eyebrow">{displayLevel} curriculum</div>
          <h1>{displaySubject} lesson plans for {displayLevel}</h1>
          <p>
            Build Ghana NaCCA-aligned weekly lesson plans using the official strands and
            learning indicators available for {displayLevel} {displaySubject}.
          </p>
          <Link to="/plan" className="lesson-plans-primary-action">
            Create a {displaySubject} lesson plan
            <ArrowRight size={19} aria-hidden="true" />
          </Link>
        </section>

        <section className="curriculum-detail-summary" aria-label="Curriculum summary">
          <div>
            <strong>{strands.length || pair?.meta?.strands_count || 0}</strong>
            <span>Curriculum strands</span>
          </div>
          <div>
            <strong>{indicatorCount}</strong>
            <span>Learning indicators</span>
          </div>
          <div>
            <strong>{tree?.meta?.sub_strands_count ?? pair?.meta?.sub_strands_count ?? 0}</strong>
            <span>Sub-strands</span>
          </div>
        </section>

        <section className="curriculum-detail-content">
          <div className="curriculum-detail-heading">
            <span>Curriculum coverage</span>
            <h2>Available teaching areas</h2>
          </div>

          {!tree && !failed && (
            <div className="lesson-plans-loading" role="status">
              <LoaderCircle size={22} aria-hidden="true" />
              Loading curriculum indicators
            </div>
          )}

          {failed && (
            <p className="curriculum-detail-empty">This curriculum page is temporarily unavailable.</p>
          )}

          {tree && strands.length === 0 && (
            <p className="curriculum-detail-empty">
              This subject and level are available, but curriculum content has not been published yet.
            </p>
          )}

          {strands.map((strand) => (
            <article key={strand.code || strand.id} className="curriculum-strand">
              <div className="curriculum-strand-title">
                <BookOpen size={20} aria-hidden="true" />
                <div>
                  <span>{strand.code}</span>
                  <h3>{strand.name}</h3>
                </div>
              </div>
              <div className="curriculum-sub-strands">
                {strand.sub_strands.map((subStrand) => (
                  <div key={subStrand.code || subStrand.id}>
                    <strong>{subStrand.code}</strong>
                    <span>{subStrand.name}</span>
                    <small>
                      {subStrand.content_standards.reduce(
                        (count, standard) => count + standard.indicators.length,
                        0
                      )} indicators
                    </small>
                    <div className="curriculum-indicator-links">
                      {subStrand.content_standards.flatMap((standard) => standard.indicators).map((indicator) => (
                        <Link
                          key={indicator.code}
                          to={`/lesson-plans/${level}/${subject}/${indicator.code.replace(/\./g, '_')}`}
                        >
                          {indicator.code}
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </section>
        <CurriculumTrustNotice subject={displaySubject} level={displayLevel} />
      </main>
    </div>
  );
}
