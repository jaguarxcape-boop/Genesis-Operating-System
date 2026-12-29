import React from 'react';
import { motion } from 'framer-motion';
import { School, ArrowLeft, PlusCircle } from 'lucide-react';
import { getPlatformRootUrl } from '../../api/config';
import { PATHS } from '../../routes/paths';
import { fadeSlideUp } from '../../motion/presets';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';

/**
 * UnknownSchool Page
 * Rendered when a user accesses a subdomain that is not registered in our database.
 */
export default function UnknownSchool() {
  const handleGoHome = () => {
    window.location.href = getPlatformRootUrl();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <motion.div
        variants={fadeSlideUp}
        initial="initial"
        animate="animate"
        className="w-full max-w-lg"
      >
        <Card className="border-border-subtle bg-surface shadow-overlay">
          <CardContent className="flex flex-col items-center gap-5 p-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-danger-soft text-danger">
              <School className="h-8 w-8" strokeWidth={1.75} aria-hidden="true" />
            </div>

            <div className="space-y-2">
              <h1 className="font-display text-2xl font-bold tracking-tight text-fg-primary">
                Institution Not Found
              </h1>
              <p className="text-sm leading-relaxed text-fg-secondary">
                The school or institution you are looking for is not currently registered on the{' '}
                <strong className="font-semibold text-fg-primary">GenesisOs Platform</strong>.
              </p>
            </div>

            <div className="w-full rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken/70 p-4 text-left">
              <h2 className="!m-0 text-xs font-bold uppercase tracking-wider text-fg-muted">
                Common Reasons
              </h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm text-fg-secondary">
                <li>Typo in the school&apos;s subdomain URL</li>
                <li>Institutional account has not been activated yet</li>
                <li>School registration is pending approval</li>
              </ul>
            </div>

            <div className="flex w-full flex-col gap-2.5 sm:flex-row">
              <Button className="flex-1" onClick={handleGoHome}>
                <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                Return to Home
              </Button>
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  window.location.href = `${getPlatformRootUrl()}#request-access`;
                }}
              >
                <PlusCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                Register My School
              </Button>
            </div>

            <p className="text-xs text-fg-muted">
              Need help?{' '}
              <a
                href={PATHS.EXTERNAL.SUPPORT_EMAIL}
                className="font-medium text-accent underline-offset-4 hover:underline"
              >
                Contact Genesis Support
              </a>
            </p>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
