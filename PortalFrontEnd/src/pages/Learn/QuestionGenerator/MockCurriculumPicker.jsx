import { smartScrollTo } from '../../../utils/scrollUtils';
import React, { useEffect, useRef } from 'react';
import {
  AlertCircle, Check, ChevronDown, ChevronLeft, ChevronRight, Lightbulb, LoaderCircle, RefreshCw, Search,
} from 'lucide-react';
import { SCOPES } from './constants';
import { indicatorIdsForStrand, indicatorIdsForSubStrand, updateIndicatorsForStrand } from '../questionCoverage';

export default function MockCurriculumPicker({
  headingRef,
  switchMode,
  catalog,
  catalogError,
  setCatalogAttempt,
  subject,
  setSubject,
  level,
  setLevel,
  subjects,
  levels,
  indicator,
  selectedIds,
  setSelectedIds,
  setCoverageMode,
  setWholeStrandIds,
  setIndicator,
  setTree,
  setTreeError,
  setStrandId,
  setSubStrandId,
  setStandardId,
  setPage,
  setSearchParams,
  tree,
  treeError,
  setTreeAttempt,
  coverageMode,
  wholeStrandIds,
  wholeStrands,
  selectedIndicators,
  scope,
  setScope,
  strandId,
  strand,
  subStrandId,
  subStrand,
  standardId,
  search,
  setSearch,
  availableIndicators,
  visibleIndicators,
  page,
  playSelect,
  playClick,
  playNavigate,
}) {
  const coverageModeRef = useRef(null);
  const strandRef = useRef(null);
  const subStrandRef = useRef(null);
  const standardRef = useRef(null);
  const indicatorsRef = useRef(null);

  // Trigger 1: When subject and level are selected and tree loads, scroll to coverage mode
  useEffect(() => {
    if (!subject || !level || !tree) return;
    const frame = window.requestAnimationFrame(() => {
      smartScrollTo(coverageModeRef.current, {
        offset: 88,
        align: 'start',
        behavior: 'smooth',
        focusTarget: true,
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [subject, level, tree]);

  // Trigger 2: When whole strands mode is selected, scroll to strand checklist
  useEffect(() => {
    if (coverageMode !== 'strand') return;
    const frame = window.requestAnimationFrame(() => {
      smartScrollTo(strandRef.current, {
        offset: 88,
        align: 'start',
        behavior: 'smooth',
        focusTarget: true,
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [coverageMode]);

  // Trigger 3: When sub-strands are revealed after selecting a strand, scroll to refine section
  useEffect(() => {
    if (coverageMode !== 'strand' || !Array.isArray(wholeStrands) || wholeStrands.length === 0) return;
    const frame = window.requestAnimationFrame(() => {
      smartScrollTo(subStrandRef.current, {
        offset: 88,
        align: 'start',
        behavior: 'smooth',
        focusTarget: true,
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [coverageMode, wholeStrands]);

  // Trigger 4: When specific topics mode is selected, scroll to content standard
  useEffect(() => {
    if (coverageMode !== 'topics') return;
    const frame = window.requestAnimationFrame(() => {
      smartScrollTo(standardRef.current, {
        offset: 88,
        align: 'start',
        behavior: 'smooth',
        focusTarget: true,
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [coverageMode]);

  // Trigger 5: When content standard is selected, scroll to indicators
  useEffect(() => {
    if (!standardId) return;
    const frame = window.requestAnimationFrame(() => {
      smartScrollTo(indicatorsRef.current, {
        offset: 88,
        align: 'start',
        behavior: 'smooth',
        focusTarget: true,
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [standardId]);

  const safeSelectedIds = Array.isArray(selectedIds) ? selectedIds : [];
  const safeSelectedIndicators = Array.isArray(selectedIndicators) ? selectedIndicators : [];
  const safeSubjects = Array.isArray(subjects) ? subjects : [];
  const safeLevels = Array.isArray(levels) ? levels : [];
  const safeStrands = Array.isArray(tree?.strands) ? tree.strands : [];
  const safeWholeStrands = Array.isArray(wholeStrands) ? wholeStrands : [];
  const safeAvailableIndicators = Array.isArray(availableIndicators) ? availableIndicators : [];
  const safeVisibleIndicators = Array.isArray(visibleIndicators) ? visibleIndicators : [];
  const safeWholeStrandIds = Array.isArray(wholeStrandIds) ? wholeStrandIds.map(String) : [];
  const currentPage = Number.isFinite(Number(page)) && Number(page) > 0 ? Number(page) : 1;
  const totalPages = Math.max(1, Math.ceil(safeAvailableIndicators.length / 25));

  return (
    <>
      <div className="public-questions-section-heading public-questions-heading-with-action">
        <div>
          <p className="public-questions-kicker">STEP 1 OF 3</p>
          <h2 ref={headingRef} tabIndex={-1}>Choose what to assess</h2>
          <p>Choose your subject, then your class, and select indicators from one or more topics.</p>
        </div>
        <button
          type="button"
          className="public-questions-text-button"
          onClick={() => {
            switchMode(null);
            playNavigate?.();
          }}
        >
          Change question type
        </button>
      </div>

      <div className="public-questions-fields">
        <div>
          <label htmlFor="question-subject">Subject</label>
          <select
            id="question-subject"
            value={subject}
            disabled={!catalog}
            onChange={(event) => {
              const val = event.target.value;
              setSubject(val);
              setLevel('');
              setCoverageMode(null);
              setWholeStrandIds([]);
              setIndicator(null);
              setTree(null);
              setTreeError('');
              setStrandId('');
              setSubStrandId('');
              setStandardId('');
              setSelectedIds([]);
              setPage(1);
              setSearchParams?.((prev) => {
                const next = new URLSearchParams(prev);
                next.set('mode', 'mock');
                if (val) next.set('subject', val);
                else next.delete('subject');
                next.delete('level');
                return next;
              });
              playSelect?.();
            }}
          >
            <option value="">Choose a subject</option>
            {safeSubjects.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="question-level">Class level</label>
          <select
            id="question-level"
            value={level}
            disabled={!catalog || !subject}
            onChange={(event) => {
              const val = event.target.value;
              setLevel(val);
              setCoverageMode(null);
              setWholeStrandIds([]);
              setIndicator(null);
              setTree(null);
              setTreeError('');
              setStrandId('');
              setSubStrandId('');
              setStandardId('');
              setSelectedIds([]);
              setPage(1);
              setSearchParams?.((prev) => {
                const next = new URLSearchParams(prev);
                next.set('mode', 'mock');
                if (val) next.set('level', val);
                else next.delete('level');
                return next;
              });
              playSelect?.();
            }}
          >
            <option value="">Choose a class</option>
            {safeLevels.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </div>
      </div>

      {(indicator || safeSelectedIds.length > 0) && (
        <p className="public-questions-helper">Changing the class or subject clears your indicator choices.</p>
      )}

      {catalogError && (
        <p className="public-questions-notice" role="status">
          {catalogError}{' '}
          <button type="button" className="public-questions-text-button" onClick={() => setCatalogAttempt((value) => value + 1)}>
            Retry
          </button>
        </p>
      )}

      {!level || !subject ? (
        <div className="public-questions-tip">
          <Lightbulb size={20} aria-hidden="true" />
          <p>Choose a subject and class first to browse the curriculum.</p>
        </div>
      ) : null}

      <>
        {level && subject && !tree && !treeError && (
          <p className="public-questions-state" role="status">
            <LoaderCircle size={18} aria-hidden="true" /> Loading curriculum…
          </p>
        )}
        {treeError && level && subject && (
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
              <RefreshCw size={16} aria-hidden="true" /> Retry
            </button>
          </div>
        )}
        {tree && level && subject && (
          <>
            {safeStrands.length === 0 ? (
              <div className="public-questions-empty">
                <strong>No curriculum found</strong>
                <p>Try another class or subject.</p>
              </div>
            ) : (
              <>
                <div ref={coverageModeRef} className="public-questions-coverage">
                  <strong>How would you like to choose coverage?</strong>
                  <div className="public-questions-coverage-modes" role="group" aria-label="Choose assessment coverage">
                    <button
                      type="button"
                      className={coverageMode === 'strand' ? 'selected' : ''}
                      aria-pressed={coverageMode === 'strand'}
                      onClick={() => {
                        if (coverageMode !== 'strand') {
                          setCoverageMode('strand');
                          setWholeStrandIds([]);
                        }
                        playSelect?.();
                      }}
                    >
                      <span>
                        <strong>Whole strands</strong>
                        <small>Include every indicator, then remove any you do not need.</small>
                      </span>
                      <Check size={18} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={coverageMode === 'topics' ? 'selected' : ''}
                      aria-pressed={coverageMode === 'topics'}
                      onClick={() => {
                        setCoverageMode('topics');
                        setWholeStrandIds([]);
                        playSelect?.();
                      }}
                    >
                      <span>
                        <strong>Choose specific topics</strong>
                        <small>Pick indicators across one or more areas.</small>
                      </span>
                      <Check size={18} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {coverageMode === 'strand' && (
                  <div ref={strandRef} className="public-questions-coverage">
                    <fieldset className="public-questions-strand-picker">
                      <legend>Choose one or more strands</legend>
                      {safeStrands.map((item) => {
                        const id = String(item.id);
                        const ids = indicatorIdsForStrand(item);
                        return (
                          <label key={item.id} className={`public-questions-coverage-item${safeWholeStrandIds.includes(id) ? ' selected' : ''}`}>
                            <input
                              type="checkbox"
                              checked={safeWholeStrandIds.includes(id)}
                              onChange={(event) => {
                                const checked = event.target.checked;
                                setWholeStrandIds((current) => checked
                                  ? (current.includes(id) ? current : [...current, id])
                                  : current.filter((value) => value !== id));
                                setSelectedIds((current) => updateIndicatorsForStrand(
                                  current, ids, checked, safeWholeStrandIds.length === 0,
                                ));
                                playSelect?.();
                              }}
                            />
                            <span>
                              <strong>{item.code} · {item.name}</strong>
                              <small>{ids.length} indicator{ids.length === 1 ? '' : 's'}</small>
                            </span>
                          </label>
                        );
                      })}
                    </fieldset>
                    {safeWholeStrands.length === 0 && safeSelectedIds.length > 0 && (
                      <p>Choosing the first strand replaces your current indicator selection. Your selection is retained if you return to specific topics.</p>
                    )}
                    {safeWholeStrands.length > 0 && (
                      <>
                        <div className="public-questions-results-heading" aria-live="polite">
                          <div>
                            <strong>Refine your strands</strong>
                            <p>Expand a sub-strand to remove or restore indicators.</p>
                          </div>
                          <span>{safeSelectedIndicators.length} selected</span>
                        </div>
                        {safeSelectedIndicators.length > 40 && (
                          <div className="public-questions-notice" role="status">
                            <AlertCircle size={19} aria-hidden="true" />
                            <span>Remove {safeSelectedIndicators.length - 40} indicator{safeSelectedIndicators.length - 40 === 1 ? '' : 's'} to reach the 40-indicator limit.</span>
                          </div>
                        )}
                        <div ref={subStrandRef} className="public-questions-strand-groups">
                          {safeWholeStrands.map((selectedStrand) => (
                            <section key={selectedStrand.id} className="public-questions-strand-section">
                              <h3>{selectedStrand.code} · {selectedStrand.name}</h3>
                              {(Array.isArray(selectedStrand.sub_strands) ? selectedStrand.sub_strands : []).map((sub) => {
                                const ids = indicatorIdsForSubStrand(sub);
                                const selectedCount = ids.filter((id) => safeSelectedIds.includes(id)).length;
                                const wouldExceedLimit = selectedCount < ids.length
                                  && safeSelectedIds.length + (ids.length - selectedCount) > 40;
                                return (
                                  <details key={sub.id} className="public-questions-strand-group">
                                    <summary>
                                      <span>
                                        <strong>{sub.code} · {sub.name}</strong>
                                        <small>{selectedCount} of {ids.length} selected</small>
                                      </span>
                                      <ChevronDown size={20} aria-hidden="true" />
                                    </summary>
                                    <div className="public-questions-strand-group-content">
                                      {ids.length > 0 && (
                                        <button
                                          type="button"
                                          disabled={wouldExceedLimit}
                                          onClick={() => {
                                            setSelectedIds((current) => selectedCount === ids.length ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])]);
                                            playSelect?.();
                                          }}
                                        >
                                          {selectedCount === ids.length ? 'Remove sub-strand' : 'Include entire sub-strand'}
                                        </button>
                                      )}
                                      {(Array.isArray(sub.content_standards) ? sub.content_standards : []).map((itemStandard) => (
                                        <div key={itemStandard.id} className="public-questions-strand-standard">
                                          <strong>{itemStandard.code} · {itemStandard.description}</strong>
                                          {(Array.isArray(itemStandard.indicators) ? itemStandard.indicators : []).map((item) => (
                                            <label key={item.id} className={`public-questions-coverage-item${safeSelectedIds.includes(item.id) ? ' selected' : ''}`}>
                                              <input
                                                type="checkbox"
                                                checked={safeSelectedIds.includes(item.id)}
                                                disabled={!safeSelectedIds.includes(item.id) && safeSelectedIds.length >= 40}
                                                onChange={(event) => {
                                                  setSelectedIds((current) => event.target.checked
                                                    ? (current.includes(item.id) ? current : [...current, item.id])
                                                    : current.filter((id) => id !== item.id));
                                                  playSelect?.();
                                                }}
                                              />
                                              <span>
                                                <strong>{item.code}</strong>
                                                <span>{item.description}</span>
                                              </span>
                                            </label>
                                          ))}
                                        </div>
                                      ))}
                                      {ids.length === 0 && <p>No indicators available in this sub-strand.</p>}
                                    </div>
                                  </details>
                                );
                              })}
                            </section>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {coverageMode === 'topics' && (
                  <>
                    {safeSelectedIndicators.length > 40 && (
                      <div className="public-questions-notice" role="status">
                        <AlertCircle size={19} aria-hidden="true" />
                        <span>Remove {safeSelectedIndicators.length - 40} indicator{safeSelectedIndicators.length - 40 === 1 ? '' : 's'} to reach the 40-indicator limit.</span>
                      </div>
                    )}
                    <div className="public-questions-coverage">
                      <strong>Browse by curriculum area</strong>
                      <div className="public-questions-scope" role="group" aria-label="Browse curriculum">
                        {SCOPES.map((item) => (
                          <button
                            key={item.value}
                            type="button"
                            aria-pressed={scope === item.value}
                            className={scope === item.value ? 'selected' : ''}
                            onClick={() => {
                              setScope(item.value);
                              setPage(1);
                              playSelect?.();
                            }}
                          >
                            {item.label}
                            {scope === item.value && <Check size={16} aria-hidden="true" />}
                          </button>
                        ))}
                      </div>
                    </div>
                    {scope !== 'all' && (
                      <div ref={standardRef} className="public-questions-hierarchy">
                        <div>
                          <label htmlFor="question-strand">Strand</label>
                          <select
                            id="question-strand"
                            value={strandId}
                            onChange={(event) => {
                              setStrandId(event.target.value);
                              setSubStrandId('');
                              setStandardId('');
                              setPage(1);
                              playSelect?.();
                            }}
                          >
                            <option value="">Select a strand</option>
                            {safeStrands.map((item) => (
                              <option key={item.id} value={item.id}>{item.code} · {item.name}</option>
                            ))}
                          </select>
                        </div>
                        {scope !== 'strand' && strand && (
                          <div>
                            <label htmlFor="question-sub-strand">Sub-strand</label>
                            <select
                              id="question-sub-strand"
                              value={subStrandId}
                              onChange={(event) => {
                                setSubStrandId(event.target.value);
                                setStandardId('');
                                setPage(1);
                                playSelect?.();
                              }}
                            >
                              <option value="">Select a sub-strand</option>
                              {(Array.isArray(strand.sub_strands) ? strand.sub_strands : []).map((item) => (
                                <option key={item.id} value={item.id}>{item.code} · {item.name}</option>
                              ))}
                            </select>
                          </div>
                        )}
                        {scope === 'content_standard' && subStrand && (
                          <div>
                            <label htmlFor="question-standard">Content standard</label>
                            <select
                              id="question-standard"
                              value={standardId}
                              onChange={(event) => {
                                setStandardId(event.target.value);
                                setPage(1);
                                playSelect?.();
                              }}
                            >
                              <option value="">Select a content standard</option>
                              {(Array.isArray(subStrand.content_standards) ? subStrand.content_standards : []).map((item) => (
                                <option key={item.id} value={item.id}>{item.code} · {item.description}</option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    )}
                    <div ref={indicatorsRef} className="public-questions-coverage">
                      <div className="public-questions-search">
                        <label htmlFor="question-indicator-search">Search indicators</label>
                        <div className="public-questions-search-input">
                          <Search size={19} aria-hidden="true" />
                          <input
                            id="question-indicator-search"
                            value={search}
                            onChange={(event) => {
                              setSearch(event.target.value);
                              setPage(1);
                            }}
                            placeholder="Try a topic or indicator code"
                          />
                        </div>
                      </div>
                      <div className="public-questions-results-heading">
                        <div>
                          <strong>Choose indicators to include</strong>
                          <p>Select what you want the questions to cover.</p>
                        </div>
                        <span>{safeSelectedIndicators.length} selected</span>
                      </div>
                      {safeSelectedIndicators.length > 0 && (
                        <details className="public-questions-selected-list">
                          <summary>View selected indicators ({safeSelectedIndicators.length})</summary>
                          <ul>
                            {safeSelectedIndicators.map((item) => (
                              <li key={item.id}>
                                <span>{item.code} · {item.description}</span>
                                <button
                                  type="button"
                                  aria-label={`Remove ${item.code}`}
                                  onClick={() => {
                                    setSelectedIds((current) => current.filter((id) => id !== item.id));
                                    playSelect?.();
                                  }}
                                >
                                  Remove
                                </button>
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                      <div className="public-questions-coverage-actions">
                        <button
                          type="button"
                          disabled={!safeVisibleIndicators.some((item) => !safeSelectedIds.includes(item.id))
                            || safeSelectedIds.length + safeVisibleIndicators.filter((item) => !safeSelectedIds.includes(item.id)).length > 40}
                          onClick={() => {
                            setSelectedIds((current) => [...new Set([...current, ...safeVisibleIndicators.map((item) => item.id)])]);
                            playSelect?.();
                          }}
                        >
                          Select shown
                        </button>
                        <button
                          type="button"
                          disabled={!safeSelectedIds.length}
                          onClick={() => {
                            setSelectedIds([]);
                            playClick?.();
                          }}
                        >
                          Clear selection
                        </button>
                      </div>
                      <p>Choose up to 40 indicators. Your choices stay selected when you browse another topic.</p>
                      {safeSelectedIds.length + safeVisibleIndicators.filter((item) => !safeSelectedIds.includes(item.id)).length > 40 && (
                        <p>Narrow the topic or search to select all shown, or select indicators individually.</p>
                      )}
                      {safeAvailableIndicators.length === 0 ? (
                        <p>No indicators match. Choose a curriculum area or try another search.</p>
                      ) : (
                        <>
                          <div className="public-questions-indicators">
                            {safeVisibleIndicators.map((item) => (
                              <label key={item.id} className={`public-questions-coverage-item${safeSelectedIds.includes(item.id) ? ' selected' : ''}`}>
                                <input
                                  type="checkbox"
                                  checked={safeSelectedIds.includes(item.id)}
                                  disabled={!safeSelectedIds.includes(item.id) && safeSelectedIds.length >= 40}
                                  onChange={(event) => {
                                    setSelectedIds((current) => event.target.checked
                                      ? (current.includes(item.id) ? current : [...current, item.id])
                                      : current.filter((id) => id !== item.id));
                                    playSelect?.();
                                  }}
                                />
                                <span>
                                  <strong>{item.code}</strong>
                                  <span>{item.description}</span>
                                  <small>{item.strand}</small>
                                </span>
                              </label>
                            ))}
                          </div>
                          <div className="public-questions-pagination">
                            <button
                              type="button"
                              disabled={currentPage === 1}
                              onClick={() => {
                                setPage(Math.max(1, currentPage - 1));
                                playClick?.();
                              }}
                            >
                              <ChevronLeft size={17} aria-hidden="true" /> Previous
                            </button>
                            <span>Page {Math.min(currentPage, totalPages)} of {totalPages}</span>
                            <button
                              type="button"
                              disabled={currentPage * 25 >= safeAvailableIndicators.length}
                              onClick={() => {
                                setPage(Math.min(totalPages, currentPage + 1));
                                playClick?.();
                              }}
                            >
                              Next <ChevronRight size={17} aria-hidden="true" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </>
        )}
      </>
    </>
  );
}
