import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { ArrowRight, CheckCircle2, LoaderCircle } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { fetchCurriculumIndicator } from '../../../api/public/lessons';
import './LessonPlansLanding.css';
import CurriculumTrustNotice from './CurriculumTrustNotice';

const values = (value) => Array.isArray(value)
  ? value.filter((item) => typeof item === 'string' && item.trim())
  : [];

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
    <div className="lesson-plans-page curriculum-detail-page">
      <Helmet>
        <title>{title}</title>
        <meta
          name="description"
          content={`${display.subject ?? ''} ${display.level ?? ''} lesson plan for NaCCA indicator ${code}: ${indicator.description ?? ''}`}
        />
        <link rel="canonical" href={canonical} />
        <meta name="robots" content="index,follow,max-image-preview:large" />
        <meta property="og:type" content="article" />
        <meta property="og:url" content={canonical} />
        <meta property="og:title" content={title} />
      </Helmet>

      <header className="lesson-plans-nav">
        <Link to="/lesson-plans" className="lesson-plans-brand">Ghana Lesson Plans</Link>
        <Link to="/plan" className="lesson-plans-primary-action">
          Generate a plan <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </header>

      <main>
        <section className="curriculum-detail-hero indicator-detail-hero">
          <div className="lesson-plans-eyebrow">
            NaCCA indicator {code}
          </div>
          <h1>{display.subject ?? 'Ghana'} lesson plan for {code}</h1>
          {indicator.description && <p>{indicator.description}</p>}
          <Link to="/plan" className="lesson-plans-primary-action">
            Create this lesson plan <ArrowRight size={19} aria-hidden="true" />
          </Link>
        </section>

        {!data && !failed && (
          <section className="indicator-detail-section">
            <div className="lesson-plans-loading" role="status">
              <LoaderCircle size={22} aria-hidden="true" />
              Loading curriculum indicator
            </div>
          </section>
        )}

        {failed && (
          <section className="indicator-detail-section">
            <p className="curriculum-detail-empty">This curriculum indicator is unavailable.</p>
          </section>
        )}

        {data && (
          <>
            <section className="indicator-detail-section">
              <span>Curriculum context</span>
              <dl>
                <div><dt>Subject</dt><dd>{display.subject}</dd></div>
                <div><dt>Level</dt><dd>{display.level}</dd></div>
                <div><dt>Content standard</dt><dd>{display.content_standard?.code}</dd></div>
              </dl>
              <p>{display.content_standard?.description}</p>
            </section>

            {exemplars.length > 0 && (
              <section className="indicator-detail-section">
                <span>Suggested classroom coverage</span>
                <h2>Teaching activities to consider</h2>
                <ul className="indicator-detail-list">
                  {exemplars.map((item, index) => (
                    <li key={`${item}-${index}`}>
                      <CheckCircle2 size={18} aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {(competencies.length > 0 || practices.length > 0) && (
              <section className="indicator-detail-section">
                <span>Expected development</span>
                <div className="indicator-detail-columns">
                  <div>
                    <h2>Core competencies</h2>
                    <ul>{competencies.map((item) => <li key={item}>{item}</li>)}</ul>
                  </div>
                  <div>
                    <h2>Subject practices</h2>
                    <ul>{practices.map((item) => <li key={item}>{item}</li>)}</ul>
                  </div>
                </div>
              </section>
            )}
            <CurriculumTrustNotice subject={display.subject} level={display.level} />
          </>
        )}
      </main>
    </div>
  );
}
