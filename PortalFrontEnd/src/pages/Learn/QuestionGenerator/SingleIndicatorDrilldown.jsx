
import React, { useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  LoaderCircle,
  RefreshCw,
  Target,
} from 'lucide-react';

import { choiceFlashStyle, SINGLE_STAGES } from './constants';

import { smartScrollTo } from '../../../utils/scrollUtils';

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
  const orderedChoices = singleStage === 'subject'
    ? subjectGroups.flatMap((group) => group.choices)
    : filteredChoices;
  const choiceOrder = new Map(orderedChoices.map((item, index) => [item.value, index]));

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
    <div ref={stageContainerRef}>
      <div className="public-questions-section-heading public-questions-heading-with-action public-questions-single-heading">
        <div className="public-questions-heading-lead">
          <div className="public-questions-kicker-row">
            <span className="public-questions-stage-badge">
              <Target size={13} aria-hidden="true" />
              <span>
                {`Stage ${singleStageIndex + 1} of ${SINGLE_STAGES.length}`}
              </span>
            </span>
          </div>

          <h2 ref={headingRef} tabIndex={-1}>
            {`Choose ${
              singleStage === 'indicator'
                ? 'an'
                : singleStage === 'department'
                ? 'your'
                : 'a'
            } ${
              singleStage === 'department'
                ? 'school section'
                : singleStage
            }`}
          </h2>

          {(singleStage === 'department' || singleStage === 'class') && (
            <p className="public-questions-subtext">
              {singleStage === 'department'
                ? 'Choose the school section for your learners.'
                : 'Choose the class you are preparing questions for.'}
            </p>
          )}
        </div>

      </div>

      <>
          {catalogError && (
            <div className="public-questions-notice public-questions-notice--error" role="alert">
              <AlertCircle size={19} aria-hidden="true" />
              {catalogError}
              <button
                type="button"
                onClick={() =>
                  setCatalogAttempt((value) => value + 1)
                }
              >
                <RefreshCw size={16} aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {!catalog && !catalogError && (
            <p className="public-questions-state" role="status">
              <LoaderCircle
                size={18}
                className="public-questions-spinner"
                aria-hidden="true"
              />
              Loading subjects…
            </p>
          )}

          {singleStageIndex >= 3 && !tree && !treeError && (
            <p className="public-questions-state" role="status">
              <LoaderCircle
                size={18}
                className="public-questions-spinner"
                aria-hidden="true"
              />
              Loading curriculum…
            </p>
          )}

          {singleStageIndex >= 3 && treeError && (
            <div className="public-questions-notice public-questions-notice--error" role="alert">
              <AlertCircle size={19} aria-hidden="true" />
              <span>{treeError}</span>

              <button
                type="button"
                onClick={() => {
                  setTreeError('');
                  setTree(null);
                  setTreeAttempt((value) => value + 1);
                }}
              >
                <RefreshCw size={16} aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {catalog &&
            singleStage !== 'indicator' &&
            (singleStageIndex < 3 || tree) && (
              <>
                {filteredChoices.length > 0 &&
                singleStage === 'subject' ? (
                  <div className="public-questions-subject-groups">
                    {subjectGroups.map((group) => (
                      <section
                        key={group.label}
                        className="public-questions-subject-group"
                        aria-label={group.label}
                      >
                        <h3>{group.label}</h3>

                        <div className="public-questions-single-choices public-questions-single-choices--subject">
                          {group.choices.map((item) => (
                            <button
                              type="button"
                              key={`${singleStage}:${item.value}`}
                              className="public-questions-choice-flash"
                              style={choiceFlashStyle(choiceOrder.get(item.value))}
                              onClick={() =>
                                chooseSingleStage(
                                  singleStage,
                                  item.value
                                )
                              }
                            >
                              <span>{item.title}</span>
                              <ArrowRight
                                size={17}
                                aria-hidden="true"
                              />
                            </button>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                ) : filteredChoices.length > 0 ? (
                  <div
                    className={`public-questions-single-choices public-questions-single-choices--${singleStage.replace(
                      ' ',
                      '-'
                    )}`}
                  >
                    {filteredChoices.map((item, index) => (
                      <button
                        type="button"
                        key={`${singleStage}:${item.value}`}
                        className="public-questions-choice-flash"
                        style={choiceFlashStyle(index)}
                        onClick={() =>
                          chooseSingleStage(singleStage, item.value)
                        }
                      >
                        <span>
                          <strong>{item.title}</strong>
                          {item.detail && <small>{item.detail}</small>}
                        </span>

                        <ArrowRight
                          size={20}
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="public-questions-empty">
                    <strong>
                      {`No ${singleStage} available`}
                    </strong>
                    <p>
                      Go back and choose another option.
                    </p>
                  </div>
                )}
              </>
            )}

          {singleStage === 'indicator' && tree && (
            <>
              {standard?.indicators.length ? (
                <div className="public-questions-single-indicators">
                  {standard.indicators.map((item, index) => (
                    <button
                      type="button"
                      className={`public-questions-indicator public-questions-choice-flash${
                        indicator?.id === item.id ? ' selected' : ''
                      }`}
                      key={item.id}
                      style={choiceFlashStyle(index)}
                      onClick={() => {
                        const fullInd = allIndicators.find(
                          (entry) => entry.id === item.id
                        );

                        setIndicator(fullInd);

                        setSearchParams?.((prev) => {
                          const next = new URLSearchParams(prev);

                          if (item.code) {
                            next.set('indicator', item.code);
                          }

                          return next;
                        });

                        playSelect?.();
                      }}
                      aria-pressed={indicator?.id === item.id}
                    >
                      <span className="public-questions-indicator-copy">
                        <strong>{item.code}</strong>
                        <span>{item.description}</span>
                      </span>

                      <span
                        className="public-questions-select-mark"
                        aria-hidden="true"
                      >
                        {indicator?.id === item.id && (
                          <Check size={16} />
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="public-questions-empty">
                  <strong>No indicators available</strong>
                  <p>Go back and choose another content standard.</p>
                </div>
              )}
            </>
          )}
        </>
    </div>
  );
}
