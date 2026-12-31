import { useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SINGLE_STAGES, DEPARTMENTS } from './constants';

export function useQuestionGeneratorNav({
  batch,
  setProjecting,
  setStep,
  mode,
  setMode,
  singleStage,
  setSingleStage,
  setSubject,
  setLevel,
  setDepartment,
  setStrandId,
  setSubStrandId,
  setStandardId,
  setIndicator,
  setSelectedIds,
  setWholeStrandIds,
  playNavigate,
  setError,
  suggestedQuantity,
  quantityEdited,
  setQuantity,
  recordQuestionEvent,
}) {
  const [searchParams, rawSetSearchParams] = useSearchParams();
  const rawSetSearchParamsRef = useRef(rawSetSearchParams);
  const prevRouterSearchRef = useRef(searchParams.toString());
  const latestSearchParamsRef = useRef(new URLSearchParams(searchParams));

  useEffect(() => {
    rawSetSearchParamsRef.current = rawSetSearchParams;
  }, [rawSetSearchParams]);

  const currentRouterSearch = searchParams.toString();
  useEffect(() => {
    if (prevRouterSearchRef.current !== currentRouterSearch) {
      prevRouterSearchRef.current = currentRouterSearch;
      latestSearchParamsRef.current = new URLSearchParams(currentRouterSearch);
    }
  }, [currentRouterSearch]);

  const setSearchParams = useCallback((nextInit, navigateOptions) => {
    const base = new URLSearchParams(latestSearchParamsRef.current);
    const resolved = typeof nextInit === 'function' ? nextInit(base) : nextInit;
    if (resolved == null) return;
    const next = new URLSearchParams(resolved);
    if (next.toString() === latestSearchParamsRef.current.toString()) {
      return;
    }
    latestSearchParamsRef.current = next;
    rawSetSearchParamsRef.current(next, navigateOptions);
  }, []);

  // Phase 1: Projection URL Sync
  const isProjectionRequested = searchParams.get('view') === 'projection';
  const hasBatch = Boolean(batch);

  useEffect(() => {
    const nextProjecting = isProjectionRequested && hasBatch;
    setProjecting((current) => (current === nextProjecting ? current : nextProjecting));
  }, [isProjectionRequested, hasBatch, setProjecting]);

  const handleOpenProjection = useCallback(() => {
    // Android fullscreen hides browser/system navigation and can make the page
    // difficult to leave. Keep projection in its CSS full-viewport layout there.
    if (!/Android/i.test(navigator.userAgent)
      && !document.fullscreenElement
      && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    if (batch?.generation_id && recordQuestionEvent) {
      recordQuestionEvent(batch.generation_id, 'launched_projection');
    }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('view', 'projection');
      return next;
    });
    setProjecting(true);
    playNavigate?.();
  }, [batch, setSearchParams, setProjecting, playNavigate, recordQuestionEvent]);

  const handleCloseProjection = useCallback(() => {
    setSearchParams((prev) => {
      if (prev.get('view') !== 'projection') return null;
      const next = new URLSearchParams(prev);
      next.delete('view');
      return next;
    });
    setProjecting(false);
    playNavigate?.();
  }, [setSearchParams, setProjecting, playNavigate]);

  // Phase 2: Step History Sync
  useEffect(() => {
    const rawStep = searchParams.get('step');
    const paramStep = rawStep ? Number(rawStep) : 1;
    const targetStep = paramStep >= 1 && paramStep <= 4 ? paramStep : 1;
    const safeStep = targetStep === 4 && !hasBatch ? 1 : targetStep;
    setStep((current) => (current === safeStep ? current : safeStep));
  }, [searchParams, hasBatch, setStep]);

  // Phase 3: Mode & SingleStage Sync
  useEffect(() => {
    const paramMode = searchParams.get('mode');
    const safeMode =
      paramMode === 'single' || paramMode === 'mock' || paramMode === 'upload'
        ? paramMode
        : null;
    setMode((current) => (current === safeMode ? current : safeMode));

    const paramStage = searchParams.get('stage');
    if (safeMode === 'single') {
      const safeStage = paramStage && SINGLE_STAGES.includes(paramStage) ? paramStage : 'subject';
      setSingleStage((current) => (current === safeStage ? current : safeStage));
    }
  }, [searchParams, setMode, setSingleStage]);

  const switchMode = useCallback((newMode, { replace = false } = {}) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (newMode) {
        next.set('mode', newMode);
        if (newMode === 'single') {
          next.set('stage', singleStage || 'subject');
        } else {
          next.delete('stage');
        }
      } else {
        next.delete('mode');
        next.delete('stage');
      }
      next.delete('step');
      next.delete('coverage_step');
      return next;
    }, { replace });
  }, [singleStage, setSearchParams]);

  const advanceSingleStage = useCallback((nextStage, { replace = false } = {}) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('mode', 'single');
      next.set('stage', nextStage);
      next.delete('coverage_step');
      return next;
    }, { replace });
    setSingleStage(nextStage);
  }, [setSearchParams, setSingleStage]);

  // Phase 4: Curriculum Params Sync
  useEffect(() => {
    const paramMode = searchParams.get('mode');
    if (paramMode === 'upload') {
      return;
    }

    const paramSubject = searchParams.get('subject') || '';
    setSubject((current) => (current === paramSubject ? current : paramSubject));

    const paramLevel = searchParams.get('level') || '';
    setLevel((current) => (current === paramLevel ? current : paramLevel));

    const paramDept = searchParams.get('department') || '';
    const nextDept = paramDept
      ? paramDept
      : paramLevel
        ? DEPARTMENTS.find((item) => item.levels.includes(paramLevel))?.name || ''
        : '';
    setDepartment((current) => (current === nextDept ? current : nextDept));

    const paramStrand = searchParams.get('strand') || '';
    setStrandId((current) => (current === paramStrand ? current : paramStrand));

    const paramSubStrand = searchParams.get('sub_strand') || '';
    setSubStrandId((current) => (current === paramSubStrand ? current : paramSubStrand));

    const paramStandard = searchParams.get('standard') || '';
    setStandardId((current) => (current === paramStandard ? current : paramStandard));

    const rawStep = searchParams.get('step');
    const paramStep = rawStep ? Number(rawStep) : 1;
    const paramIndicator = searchParams.get('indicator');
    if (!paramIndicator && paramStep === 1) {
      setIndicator((current) => (current ? null : current));
    }

    if (paramMode === 'mock') {
      if (setSelectedIds) {
        const nextSelectedIds = (searchParams.get('selected_ids') || '')
          .split(',')
          .map((id) => id.trim())
          .map((id) => (/^\d+$/.test(id) ? Number(id) : id))
          .filter(Boolean);
        setSelectedIds((current) => {
          const prevList = Array.isArray(current) ? current : [];
          return prevList.join(',') === nextSelectedIds.join(',') ? current : nextSelectedIds;
        });
      }
      if (setWholeStrandIds) {
        const nextWholeStrandIds = (searchParams.get('strands') || '')
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean);
        setWholeStrandIds((current) => {
          const prevList = Array.isArray(current) ? current : [];
          return prevList.join(',') === nextWholeStrandIds.join(',') ? current : nextWholeStrandIds;
        });
      }
    }
  }, [
    searchParams,
    setSubject,
    setLevel,
    setDepartment,
    setStrandId,
    setSubStrandId,
    setStandardId,
    setIndicator,
    setSelectedIds,
    setWholeStrandIds,
  ]);

  const moveTo = useCallback((nextStep, { replace = false, params = {} } = {}) => {
    playNavigate?.();
    setError?.('');
    if (nextStep === 2 && mode === 'mock' && !quantityEdited && setQuantity) {
      setQuantity(suggestedQuantity);
    }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (nextStep === 1) {
        next.delete('step');
      } else {
        next.set('step', String(nextStep));
      }
      Object.entries(params).forEach(([key, value]) => {
        if (value === null || value === undefined) {
          next.delete(key);
        } else {
          next.set(key, String(value));
        }
      });
      return next;
    }, { replace });
  }, [mode, quantityEdited, suggestedQuantity, setQuantity, setSearchParams, playNavigate, setError]);

  return {
    searchParams,
    setSearchParams,
    isProjectionRequested,
    handleOpenProjection,
    handleCloseProjection,
    switchMode,
    advanceSingleStage,
    moveTo,
  };
}
