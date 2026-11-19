
import React, { useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Target,
} from 'lucide-react';

import CurriculumSearchEngine from '../CurriculumSearchEngine';
import { SINGLE_STAGES } from './constants';

import { smartScrollTo } from '../../../utils/scrollUtils';

export default function SingleIndicatorDrilldown({
  headingRef,
  singleSearchMode,
  setSingleSearchMode,
  singleStage,
  singleStageIndex,
  switchMode,
  handleSelectIndicatorFromSearch,
  catalog,
  catalogError,
  setCatalogAttempt,
  tree,
  treeError,
  setTreeError,
  setTree,
  setTreeAttempt,
  recentClasses,
  jumpToRecentClass,
  searchableStage,
  singleSearch,
  setSingleSearch,
  filteredChoices,
  subjectGroups,
  chooseSingleStage,
  standard,
  indicator,
  setIndicator,
  allIndicators,
  setSearchParams,
  playSelect,
  playClick,
  playNavigate,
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
    <div ref={stageContainerRef}>
      <div className="public-questions-section-heading public-questions-heading-with-action public-questions-single-heading">
        <div>
          <p className="public-questions-kicker public-questions-stage-label">
            <Target size={15} aria-hidden="true" />
            <span>Indicator selection</span>
            <span>
              {singleSearchMode
                ? 'Direct Search'
                : `${singleStageIndex + 1} of ${SINGLE_STAGES.length}`}
            </span>
          </p>

          {!singleSearchMode && (
            <div
              className="public-questions-stage-progress"
              role="progressbar"
              aria-label="Indicator selection progress"
              aria-valuemin={1}
              aria-valuemax={SINGLE_STAGES.length}
              aria-valuenow={singleStageIndex + 1}
            >
              <span
                style={{
                  width: `${((singleStageIndex + 1) / SINGLE_STAGES.length) * 100}%`,
                }}
              />
            </div>
          )}

          <h2 ref={headingRef} tabIndex={-1}>
            {singleSearchMode
              ? 'Search any curriculum indicator'
              : `Choose ${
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

          <p>
            {singleSearchMode
              ? 'Find and select any indicator across all classes and subjects instantly.'
              : singleStage === 'department'
              ? 'Choose the school section for your learners.'
              : singleStage === 'class'
              ? 'Choose the class you are preparing questions for.'
              : ''}
          </p>
        </div>

        <div className="public-questions-heading-actions">
          <button
            type="button"
            className="public-questions-text-button"
            onClick={() => {
              setSingleSearchMode(!singleSearchMode);
              playClick?.();
            }}
          >
            {singleSearchMode
              ? 'Step-by-step browse'
              : 'Quick topic search'}
          </button>

          <button
            type="button"
            className="public-questions-text-button public-questions-change-type"
            aria-label="Change question type"
            onClick={() => {
              switchMode(null);
              playNavigate?.();
            }}
          >
            <span className="public-questions-change-type-full">
              Change question type
            </span>
            <span
              className="public-questions-change-type-short"
              aria-hidden="true"
            >
              Change type
            </span>
          </button>
        </div>
      </div>

      {singleSearchMode ? (
        <CurriculumSearchEngine
          mode="single"
          onSelectIndicator={handleSelectIndicatorFromSearch}
          autoFocus={true}
        />
      ) : (
        <>
          {catalogError && (
            <div className="public-questions-notice" role="alert">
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
            <div className="public-questions-notice" role="alert">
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
                {recentClasses.length > 0 &&
                  singleStage === 'subject' && (
                    <div
                      className="public-questions-recent-strip"
                      aria-label="Recent Teaching Classes"
                    >
                      <span className="public-questions-recent-label">
                        <RotateCcw size={13} aria-hidden="true" />
                        <span>Recent classes:</span>
                      </span>

                      <div className="public-questions-recent-pills">
                        {recentClasses.map((rc, idx) => (
                          <button
                            key={`${rc.subject}-${rc.level}-${idx}`}
                            type="button"
                            className="public-questions-recent-pill"
                            onClick={() => jumpToRecentClass(rc)}
                            title={`Fast-track to ${rc.subject} for ${rc.level}`}
                          >
                            <strong>{rc.subject}</strong>
                            <span>·</span>
                            <span>{rc.level}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                {searchableStage && (
                  <div className="public-questions-search public-questions-single-search">
                    <div className="public-questions-search-input">
                      <Search size={19} aria-hidden="true" />

                      <input
                        id="question-single-search"
                        aria-label={
                          singleStage === 'subject'
                            ? 'Search subjects'
                            : 'Search strands'
                        }
                        value={singleSearch}
                        onChange={(event) =>
                          setSingleSearch(event.target.value)
                        }
                        placeholder={
                          singleStage === 'subject'
                            ? 'Choose or search subjects'
                            : 'Search strands or codes'
                        }
                      />
                    </div>
                  </div>
                )}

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
                              key={item.value}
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
                    {filteredChoices.map((item) => (
                      <button
                        type="button"
                        key={item.value}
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
                      {singleSearch.trim()
                        ? `No matching ${singleStage}s`
                        : `No ${singleStage} available`}
                    </strong>
                    <p>
                      {singleSearch.trim()
                        ? 'Try another search.'
                        : 'Go back and choose another option.'}
                    </p>
                  </div>
                )}
              </>
            )}

          {singleStage === 'indicator' && tree && (
            <>
              {standard?.indicators.length ? (
                <div className="public-questions-single-indicators">
                  {standard.indicators.map((item) => (
                    <button
                      type="button"
                      className={`public-questions-indicator${
                        indicator?.id === item.id ? ' selected' : ''
                      }`}
                      key={item.id}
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
      )}
    </div>
  );
}
