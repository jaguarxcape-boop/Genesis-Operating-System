import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  FileText,
  History,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Sparkles,
  Target,
  UploadCloud,
} from 'lucide-react';
import QuickStartBanner from './QuickStartBanner';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { fadeSlideUp, staggerContainer, staggerItem } from '../../../motion/presets';
import { cn } from '../../../lib/utils';

export default function QuestionGeneratorLanding({
  questionFormat = 'multiple_choice',
  headingRef,
  recentClasses,
  jumpToRecentClass,
  switchMode,
  advanceSingleStage,
  setScope,
  setSearch,
  setPage,
  playNavigate,
  sampleInfo,
  showQuickStart = true,
  onApplySample,
  onBrowseTopics,
  onDismissQuickStart,
  onRestoreQuickStart,
  historyCount = 0,
  onOpenHistory,
}) {
  const choiceGridRef = useRef(null);
  const [recentClassesOpen, setRecentClassesOpen] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(min-width: 1025px)').matches
  );

  const handleScrollToChoiceGrid = () => {
    if (onBrowseTopics) {
      onBrowseTopics();
    } else {
      choiceGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto w-full max-w-5xl space-y-6"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-xl font-bold tracking-tight text-fg-primary focus:outline-none sm:text-2xl"
        >
          {questionFormat === 'subjective'
            ? 'Choose topics for your written-response paper'
            : 'How would you like to create questions?'}
        </h2>

        {!showQuickStart && questionFormat !== 'subjective' && (
          <Button
            variant="soft"
            size="sm"
            onClick={onRestoreQuickStart}
            aria-label="Try a sample topic"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Try a sample topic</span>
          </Button>
        )}
      </div>

      {/* Shortcuts & Recent Classes */}
      <aside
        aria-label="Question shortcuts"
        className="rounded-[var(--radius-lg)] border border-border-subtle bg-surface p-3.5 shadow-surface"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="min-h-[44px]"
              aria-label={`Recent classes (${recentClasses.length})`}
              aria-expanded={recentClasses.length > 0 && recentClassesOpen}
              aria-controls={
                recentClasses.length > 0 && recentClassesOpen
                  ? 'public-questions-recent-list'
                  : undefined
              }
              disabled={!recentClasses.length}
              onClick={() => setRecentClassesOpen((open) => !open)}
              title={recentClasses.length ? 'Recent classes' : 'No recent classes yet'}
            >
              {recentClassesOpen && recentClasses.length > 0 ? (
                <PanelRightClose className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Recent classes</span>
              {recentClasses.length > 0 && (
                <Badge variant="accent" className="ml-0.5 px-1.5 py-0 text-[11px]">
                  {recentClasses.length}
                </Badge>
              )}
            </Button>

            <Button
              variant="secondary"
              size="sm"
              className="min-h-[44px]"
              onClick={onOpenHistory}
              aria-label={`Question history (${historyCount} saved)`}
              title="Question history"
            >
              <History className="h-4 w-4" aria-hidden="true" />
              <span>Question history</span>
              {historyCount > 0 && (
                <Badge variant="accent" className="ml-0.5 px-1.5 py-0 text-[11px]">
                  {historyCount}
                </Badge>
              )}
            </Button>
          </div>
        </div>

        {recentClasses.length > 0 && recentClassesOpen && (
          <div
            id="public-questions-recent-list"
            className="mt-3 border-t border-border-subtle pt-3"
          >
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-fg-muted">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pick up where you left off</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {recentClasses.map((rc, idx) => (
                <button
                  key={`${rc.subject}-${rc.level}-${idx}`}
                  type="button"
                  onClick={() => {
                    playNavigate?.();
                    jumpToRecentClass(rc);
                  }}
                  title={`Fast-track to ${rc.subject} for ${rc.level}`}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border-subtle bg-surface-raised px-3 py-1.5 text-xs text-fg-secondary transition-colors hover:border-accent hover:bg-accent-soft hover:text-fg-primary focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <strong className="font-semibold text-fg-primary">{rc.subject}</strong>
                  <span aria-hidden="true" className="text-fg-muted">·</span>
                  <span>{rc.level}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      {/* Main Choice Area */}
      <div className="space-y-6">
        {showQuickStart && questionFormat !== 'subjective' && (
          <QuickStartBanner
            sampleInfo={sampleInfo}
            onApplySample={onApplySample}
            onBrowseTopics={handleScrollToChoiceGrid}
            onDismiss={onDismissQuickStart}
          />
        )}

        <motion.div
          ref={choiceGridRef}
          variants={staggerContainer}
          initial="initial"
          animate="animate"
          className="grid grid-cols-1 gap-4 md:grid-cols-3"
        >
          <motion.button
            type="button"
            variants={staggerItem}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.985 }}
            onClick={() => {
              switchMode('single');
              advanceSingleStage('subject');
              setScope('all');
              setSearch('');
              setPage(1);
              playNavigate?.();
            }}
            className={cn(
              'group flex flex-col items-start gap-3 rounded-[var(--radius-xl)] border border-border-subtle bg-surface p-6 text-left shadow-surface transition-colors hover:border-accent hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-accent'
            )}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-lg)] bg-accent-soft text-accent transition-transform group-hover:scale-105">
              <Target className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <strong className="block font-display text-lg font-semibold text-fg-primary">
                Single-topic questions
              </strong>
              <p className="text-sm text-fg-secondary">
                Generate focused questions from one NaCCA indicator.
              </p>
              <p className="text-xs text-fg-muted">
                <strong className="font-semibold text-fg-secondary">Good for:</strong> class checks,
                homework, and revision.
              </p>
            </div>
            <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-semibold text-accent">
              Choose a topic
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </span>
          </motion.button>

          <motion.button
            type="button"
            variants={staggerItem}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.985 }}
            onClick={() => {
              switchMode('mock');
              setScope('all');
              setSearch('');
              setPage(1);
              playNavigate?.();
            }}
            className={cn(
              'group flex flex-col items-start gap-3 rounded-[var(--radius-xl)] border border-border-subtle bg-surface p-6 text-left shadow-surface transition-colors hover:border-accent hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-accent'
            )}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-lg)] bg-gold-soft text-gold transition-transform group-hover:scale-105">
              <FileText className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <strong className="block font-display text-lg font-semibold text-fg-primary">
                Multi-topic test
              </strong>
              <p className="text-sm text-fg-secondary">
                Combine multiple indicators from one class and subject into a single test.
              </p>
              <p className="text-xs text-fg-muted">
                <strong className="font-semibold text-fg-secondary">Good for:</strong> topic tests,
                mock exams, and end-of-term revision.
              </p>
            </div>
            <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-semibold text-accent">
              Choose topics
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </span>
          </motion.button>

          <motion.button
            type="button"
            variants={staggerItem}
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.98, y: 1 }}
            onClick={() => {
              switchMode('upload');
              setScope('all');
              setSearch('');
              setPage(1);
              playNavigate?.();
            }}
            className={cn(
              'group flex flex-col items-start gap-3 rounded-[var(--radius-xl)] border-2 border-b-4 border-border-subtle bg-surface p-6 text-left shadow-surface transition-colors hover:border-accent hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-accent'
            )}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-lg)] bg-accent-soft text-accent transition-transform group-hover:scale-105">
                <UploadCloud className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <Badge variant="accent" className="px-2.5 py-0.5 text-[11px] font-bold">
                PDF + Photos
              </Badge>
            </div>
            <div className="space-y-1.5">
              <strong className="block font-display text-lg font-semibold text-fg-primary">
                Questions from your materials
              </strong>
              <p className="text-sm text-fg-secondary">
                Upload PDFs or photos of notes, textbooks, or worksheets.
              </p>
              <p className="text-xs text-fg-muted">
                <strong className="font-semibold text-fg-secondary">Good for:</strong> custom notes,
                handouts, and class readings.
              </p>
            </div>
            <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-semibold text-accent">
              Upload materials
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </span>
          </motion.button>
        </motion.div>
      </div>
    </motion.div>
  );
}
