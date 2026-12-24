import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Check,
  LineChart,
  LoaderCircle,
  RefreshCw,
  Shapes,
  Table2,
  Target,
} from 'lucide-react';
import { SINGLE_STAGES, getIndicatorVisualTag } from './constants';
import { smartScrollTo } from '../../../utils/scrollUtils';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { EmptyState } from '../../../components/ui/EmptyState';
import { fadeSlideUp, staggerContainer, staggerItem } from '../../../motion/presets';
import { cn } from '../../../lib/utils';

export default function SingleIndicatorDrilldown({
  headingRef,
  singleStage,
  singleStageIndex,
  catalog,
  catalogError,
  setCatalogAttempt,
  tree,
  treeError,
  setTreeError,
  setTree,
  setTreeAttempt,
  filteredChoices,
  subjectGroups,
  chooseSingleStage,
  standard,
  indicator,
  setIndicator,
  allIndicators,
  setSearchParams,
  playSelect,
}) {
  const stageContainerRef = useRef(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      smartScrollTo(stageContainerRef.current, {
        offset: 88,
        align: 'start',
        behavior: 'smooth',
        focusTarget: true,
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [singleStage]);

  return (
    <motion.div
      ref={stageContainerRef}
      key={singleStage}
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="space-y-6"
    >
      <div className="space-y-2">
        <Badge variant="accent">
          <Target className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{`Topic ${singleStageIndex + 1} of ${SINGLE_STAGES.length}`}</span>
        </Badge>

        <h2
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-xl font-bold tracking-tight text-fg-primary focus:outline-none sm:text-2xl"
        >
          {`Choose ${
            singleStage === 'indicator'
              ? 'an'
              : singleStage === 'department'
              ? 'your'
              : 'a'
          } ${singleStage === 'department' ? 'school section' : singleStage}`}
        </h2>

        {(singleStage === 'department' || singleStage === 'class') && (
          <p className="text-sm text-fg-muted">
            {singleStage === 'department'
              ? 'Choose the school section for your learners.'
              : 'Choose the class you are preparing questions for.'}
          </p>
        )}
      </div>

      {catalogError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{catalogError}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCatalogAttempt((value) => value + 1)}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {!catalog && !catalogError && (
        <p className="flex items-center gap-2 text-sm text-fg-muted" role="status">
          <LoaderCircle className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
          <span>Loading subjects…</span>
        </p>
      )}

      {singleStageIndex >= 3 && !tree && !treeError && (
        <p className="flex items-center gap-2 text-sm text-fg-muted" role="status">
          <LoaderCircle className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
          <span>Loading curriculum…</span>
        </p>
      )}

      {singleStageIndex >= 3 && treeError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{treeError}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setTreeError('');
              setTree(null);
              setTreeAttempt((value) => value + 1);
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {catalog && singleStage !== 'indicator' && (singleStageIndex < 3 || tree) && (
        <>
          {filteredChoices.length > 0 && singleStage === 'subject' ? (
            <div className="space-y-6">
              {subjectGroups.map((group) => (
                <section key={group.label} className="space-y-3" aria-label={group.label}>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-fg-muted">
                    {group.label}
                  </h3>
                  <motion.div
                    variants={staggerContainer}
                    initial="initial"
                    animate="animate"
                    className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
                  >
                    {group.choices.map((item) => (
                      <motion.button
                        key={`${singleStage}:${item.value}`}
                        type="button"
                        variants={staggerItem}
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.985 }}
                        onClick={() => chooseSingleStage(singleStage, item.value)}
                        className="group flex min-h-12 items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-border-subtle bg-surface px-4 py-3 text-left text-sm font-semibold text-fg-primary shadow-surface transition-colors hover:border-accent hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        <span>{item.title}</span>
                        <ArrowRight
                          className="h-4 w-4 shrink-0 text-fg-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                          aria-hidden="true"
                        />
                      </motion.button>
                    ))}
                  </motion.div>
                </section>
              ))}
            </div>
          ) : filteredChoices.length > 0 ? (
            <motion.div
              variants={staggerContainer}
              initial="initial"
              animate="animate"
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
            >
              {filteredChoices.map((item) => (
                <motion.button
                  key={`${singleStage}:${item.value}`}
                  type="button"
                  variants={staggerItem}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.985 }}
                  onClick={() => chooseSingleStage(singleStage, item.value)}
                  className="group flex min-h-14 items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-border-subtle bg-surface px-4 py-3.5 text-left shadow-surface transition-colors hover:border-accent hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <span className="min-w-0 space-y-0.5">
                    <strong className="block text-sm font-semibold text-fg-primary">
                      {item.title}
                    </strong>
                    {item.detail && (
                      <small className="block text-xs text-fg-muted">{item.detail}</small>
                    )}
                  </span>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-fg-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                    aria-hidden="true"
                  />
                </motion.button>
              ))}
            </motion.div>
          ) : (
            <EmptyState
              title={`No ${singleStage} available`}
              description="Go back and choose another option."
            />
          )}
        </>
      )}

      {singleStage === 'indicator' && tree && (
        <>
          {standard?.indicators.length ? (
            <motion.div
              variants={staggerContainer}
              initial="initial"
              animate="animate"
              className="space-y-2.5"
            >
              {standard.indicators.map((item) => {
                const isSelected = indicator?.id === item.id;
                const visualTag = getIndicatorVisualTag(item);
                const VisualIcon = visualTag?.kind === 'table'
                  ? Table2
                  : visualTag?.kind === 'chart'
                  ? LineChart
                  : Shapes;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    variants={staggerItem}
                    whileTap={{ scale: 0.99 }}
                    aria-pressed={isSelected}
                    onClick={() => {
                      const fullInd = allIndicators.find((entry) => entry.id === item.id);
                      setIndicator(fullInd);
                      setSearchParams?.((prev) => {
                        const next = new URLSearchParams(prev);
                        if (item.code) next.set('indicator', item.code);
                        return next;
                      });
                      playSelect?.();
                    }}
                    className={cn(
                      'flex w-full items-start justify-between gap-4 rounded-[var(--radius-lg)] border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent',
                      isSelected
                        ? 'border-accent bg-accent-soft shadow-surface'
                        : 'border-border-subtle bg-surface hover:border-border-strong hover:bg-surface-raised'
                    )}
                  >
                    <span className="min-w-0 space-y-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <strong className="font-mono text-xs font-bold text-accent">
                          {item.code}
                        </strong>
                        {visualTag && (
                          <span
                            title={visualTag.title}
                            className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-sunken px-2 py-0.5 text-[11px] font-medium text-fg-muted"
                          >
                            <VisualIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{visualTag.label}</span>
                          </span>
                        )}
                      </span>
                      <span className="block text-sm leading-relaxed text-fg-primary">
                        {item.description}
                      </span>
                    </span>

                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors',
                        isSelected
                          ? 'border-accent bg-accent text-fg-inverse'
                          : 'border-border-strong bg-surface-sunken'
                      )}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                    </span>
                  </motion.button>
                );
              })}
            </motion.div>
          ) : (
            <EmptyState
              title="No indicators available"
              description="Go back and choose another content standard."
            />
          )}
        </>
      )}
    </motion.div>
  );
}
