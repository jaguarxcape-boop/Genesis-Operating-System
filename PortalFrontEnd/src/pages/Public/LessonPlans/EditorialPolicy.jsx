import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import './LessonPlansLanding.css';

export default function EditorialPolicy() {
  return (
    <div className="lesson-plans-page editorial-policy-page">
      <Helmet>
        <title>Curriculum Review and Corrections Policy | Genesis OS</title>
        <meta
          name="description"
          content="Learn how Genesis OS organises Ghana curriculum data, treats AI-generated plans and handles corrections."
        />
        <link rel="canonical" href="https://genesisengine.org/lesson-plans/editorial-policy" />
        <meta name="robots" content="index,follow" />
      </Helmet>

      <main className="editorial-policy-content">
        <Link to="/lesson-plans">Back to Ghana lesson plans</Link>
        <div className="lesson-plans-eyebrow">Trust and editorial policy</div>
        <h1>How Genesis OS maintains curriculum information</h1>

        <section>
          <h2>Curriculum source</h2>
          <p>
            Curriculum pages identify Ghana subject, level, strand, sub-strand, content-standard
            and indicator data supplied to Genesis OS. The curriculum remains a teacher planning
            reference and should be compared with the latest official NaCCA and Ghana Education
            Service publications.
          </p>
        </section>

        <section>
          <h2>AI-generated lesson plans</h2>
          <p>
            AI can draft structure and classroom suggestions, but generated plans are planning aids
            rather than authoritative curriculum documents. Teachers remain responsible for
            suitability, safety, learner needs, class duration and school-specific requirements.
          </p>
        </section>

        <section>
          <h2>Review status</h2>
          <p>
            A curriculum record is not presented as an approved teacher-reviewed plan unless that
            review has been recorded and attributed in the platform. Genesis OS will clearly identify
            changes in curriculum data and generated content that have been reviewed.
          </p>
        </section>

        <section>
          <h2>Corrections</h2>
          <p>
            Report a wrong curriculum code, description, subject-level placement or misleading
            classroom suggestion using the support channel in the Genesis OS portal. Corrections
            should include the affected URL and the official source supporting the change.
          </p>
          <a href="mailto:support@genesisengine.org">support@genesisengine.org</a>
        </section>
      </main>
    </div>
  );
}
