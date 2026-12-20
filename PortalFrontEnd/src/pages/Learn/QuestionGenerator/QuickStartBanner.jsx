import React from 'react';
import { motion } from 'framer-motion';
import { ArrowDown, AlertCircle, RefreshCw, Sparkles, X } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { fadeSlideUp } from '../../../motion/presets';

export default function QuickStartBanner({
  sampleInfo,
  onApplySample,
  onBrowseTopics,
  onDismiss,
}) {
  const {
    subject = 'Social Studies',
    level = 'JHS 2',
    code = 'B8.1.1.1.1',
    description = 'Examine water pollution as an environmental challenge',
    loading = false,
    error = null,
    onRetry = null,
  } = sampleInfo || {};

  return (
    <motion.section
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      aria-label="Quick start guide"
      className="rounded-[var(--radius-xl)] border border-[var(--accent-primary-border)] bg-surface p-5 shadow-surface sm:p-6"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="accent">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>QUICK START</span>
          </Badge>
          <span className="text-xs font-medium text-fg-muted">
            Prepared Ghanaian Curriculum Example
          </span>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss quick start banner"
          title="Dismiss banner"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] text-fg-muted transition-colors hover:bg-surface-raised hover:text-fg-primary focus-visible:outline-2 focus-visible:outline-accent"
        >
          <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="font-display text-lg font-semibold text-fg-primary">
            Want to see how questions are generated?
          </h3>
          <p className="text-sm text-fg-secondary">
            Test the generator with a sample topic from the NaCCA curriculum, or browse all topics
            to pick your own class.
          </p>
        </div>

        {error ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            {onRetry && (
              <Button
                variant="outline"
                size="sm"
                onClick={onRetry}
                disabled={loading}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Retry</span>
              </Button>
            )}
          </div>
        ) : (
          <div className="rounded-[var(--radius-lg)] border border-border-subtle bg-surface-sunken/70 p-4">
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <Badge variant="default">{level}</Badge>
              <Badge variant="accent">{subject}</Badge>
              <Badge variant="gold" className="font-mono">
                {code}
              </Badge>
            </div>
            <p className="text-sm font-medium text-fg-primary">{description}</p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            onClick={onApplySample}
            loading={loading}
            disabled={loading}
          >
            <span>{loading ? 'Loading topic…' : 'Use this sample topic'}</span>
          </Button>

          <Button variant="secondary" onClick={onBrowseTopics}>
            <span>Browse all topics</span>
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </motion.section>
  );
}
