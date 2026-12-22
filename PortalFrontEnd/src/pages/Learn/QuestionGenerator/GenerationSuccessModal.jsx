import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  Presentation,
  RefreshCw,
} from 'lucide-react';
import BottomSheet from '../../../components/ui/BottomSheet';
import { Button } from '../../../components/ui/Button';

export default function GenerationSuccessModal({
  open,
  batch,
  exporting,
  exportError,
  onClose,
  onReview,
  onInteractive,
  onDownload,
  onGenerateRemainder,
  generatingRemainder,
}) {
  const prefersReducedMotion = useReducedMotion();
  const deliveredCount = batch?.delivered_count ?? batch?.questions?.length ?? 0;
  const requestedCount = batch?.requested_count ?? batch?.quantity ?? deliveredCount;
  const remainingCount = Math.max(0, requestedCount - deliveredCount);
  const isPartial = remainingCount > 0 || batch?.generation_status === 'partial';
  const title = isPartial ? 'Questions generated with gaps' : 'Questions are ready';

  const actionVariants = prefersReducedMotion
    ? {}
    : {
        hidden: { opacity: 0, y: 10 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.24, ease: [0.16, 1, 0.3, 1] } },
      };

  return (
    <BottomSheet
      isOpen={open}
      onClose={onClose}
      presentation="responsive"
      title={title}
      description={
        isPartial
          ? `${deliveredCount} of ${requestedCount} questions are ready.`
          : deliveredCount === 1
            ? '1 question is ready to review.'
            : `${deliveredCount} questions are ready to review.`
      }
      className="generation-success-modal sm:max-w-xl"
      footer={
        <div className="flex w-full gap-2">
          <Button type="button" variant="ghost" className="flex-1" onClick={onReview}>
            Review questions
          </Button>
          <Button type="button" className="flex-1" onClick={onInteractive}>
            <Presentation className="h-4 w-4" aria-hidden="true" />
            Answer interactively
          </Button>
        </div>
      }
    >
      <div className="generation-success-content" aria-live="polite">
        <motion.div
          className="generation-success-icon"
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.72, rotate: -8 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={prefersReducedMotion ? { duration: 0.1 } : { type: 'spring', stiffness: 360, damping: 24, delay: 0.08 }}
          aria-hidden="true"
        >
          <CheckCircle2 className="h-8 w-8" strokeWidth={2} />
        </motion.div>

        <motion.div
          className="generation-success-grid"
          initial={prefersReducedMotion ? false : 'hidden'}
          animate="visible"
          variants={{
            visible: { transition: { staggerChildren: prefersReducedMotion ? 0 : 0.055, delayChildren: 0.12 } },
          }}
        >
          {isPartial && remainingCount > 0 && (
            <motion.button
              type="button"
              className="generation-success-action"
              variants={actionVariants}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
              onClick={onGenerateRemainder}
              disabled={generatingRemainder}
            >
              <span className="generation-success-action-icon">
                <RefreshCw className={`h-5 w-5 ${generatingRemainder ? 'animate-spin' : ''}`} aria-hidden="true" />
              </span>
              <span>
                <strong>{generatingRemainder ? 'Generating remaining questions' : `Generate ${remainingCount} remaining`}</strong>
                <small>Complete this question set</small>
              </span>
              <ArrowRight className="generation-success-action-arrow" size={18} aria-hidden="true" />
            </motion.button>
          )}

          <motion.button
            type="button"
            className="generation-success-action"
            variants={actionVariants}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
            onClick={onDownload}
            disabled={exporting}
          >
            <span className="generation-success-action-icon">
              <Download className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <strong>{exporting ? 'Preparing Word document' : 'Download questions'}</strong>
              <small>{exporting ? 'This will only take a moment' : 'Save a printable Word file'}</small>
            </span>
            <ArrowRight className="generation-success-action-arrow" size={18} aria-hidden="true" />
          </motion.button>

        </motion.div>

        {exportError && (
          <p className="generation-success-error" role="alert">{exportError}</p>
        )}
      </div>
    </BottomSheet>
  );
}
