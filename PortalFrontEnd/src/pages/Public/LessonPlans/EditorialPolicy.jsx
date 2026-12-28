import React from 'react';
import { Helmet } from 'react-helmet-async';
import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { isStagingNoIndexHostname } from '../../../api/config';
import { Card, CardContent } from '../../../components/ui/Card';
import { fadeSlideUp } from '../../../motion/presets';

export default function EditorialPolicy() {
  return (
    <div className="min-h-dvh bg-canvas px-4 py-10 text-fg-primary sm:px-6">
      <Helmet>
        <title>Curriculum Review and Corrections Policy | Genesis OS</title>
        <meta
          name="description"
          content="Learn how Genesis OS organises Ghana curriculum data, treats AI-generated plans and handles corrections."
        />
        <link rel="canonical" href="https://genesisengine.org/lesson-plans/editorial-policy" />
        <meta name="robots" content={isStagingNoIndexHostname() ? 'noindex,nofollow' : 'index,follow'} />
      </Helmet>

      <motion.main
        variants={fadeSlideUp}
        initial="initial"
        animate="animate"
        className="mx-auto max-w-3xl space-y-6"
      >
        <Link
          to="/lesson-plans"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-accent underline-offset-4 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Ghana lesson plans</span>
        </Link>

        <div className="space-y-2">
          <Badge variant="accent">Trust and editorial policy</Badge>
          <h1 className="font-display text-3xl font-bold tracking-tight text-fg-primary">
            How Genesis OS maintains curriculum information
          </h1>
        </div>

        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-2 p-6">
              <h2 className="font-display text-lg font-semibold text-fg-primary">
                Curriculum source
              </h2>
              <p className="text-sm leading-relaxed text-fg-secondary">
                Curriculum pages identify Ghana subject, level, strand, sub-strand,
                content-standard and indicator data supplied to Genesis OS. The curriculum remains
                a teacher planning reference and should be compared with the latest official NaCCA
                and Ghana Education Service publications.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-2 p-6">
              <h2 className="font-display text-lg font-semibold text-fg-primary">
                AI-generated lesson plans
              </h2>
              <p className="text-sm leading-relaxed text-fg-secondary">
                AI can draft structure and classroom suggestions, but generated plans are planning
                aids rather than authoritative curriculum documents. Teachers remain responsible for
                suitability, safety, learner needs, class duration and school-specific requirements.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-2 p-6">
              <h2 className="font-display text-lg font-semibold text-fg-primary">Review status</h2>
              <p className="text-sm leading-relaxed text-fg-secondary">
                A curriculum record is not presented as an approved teacher-reviewed plan unless
                that review has been recorded and attributed in the platform. Genesis OS will clearly
                identify changes in curriculum data and generated content that have been reviewed.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-2 p-6">
              <h2 className="font-display text-lg font-semibold text-fg-primary">Corrections</h2>
              <p className="text-sm leading-relaxed text-fg-secondary">
                Report a wrong curriculum code, description, subject-level placement or misleading
                classroom suggestion using the support channel in the Genesis OS portal. Corrections
                should include the affected URL and the official source supporting the change.
              </p>
              <a
                href="mailto:support@genesisengine.org"
                className="inline-block text-sm font-semibold text-accent underline-offset-4 hover:underline"
              >
                support@genesisengine.org
              </a>
            </CardContent>
          </Card>
        </div>
      </motion.main>
    </div>
  );
}
