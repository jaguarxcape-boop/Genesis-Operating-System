import { useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SINGLE_STAGES, DEPARTMENTS } from './constants';

export function useQuestionGeneratorNav({
  batch,
  projecting,
  setProjecting,
  step,
  setStep,
  mode,
  setMode,
  singleStage,
  setSingleStage,
  subject,
  setSubject,
  level,
  setLevel,
  department,
  setDepartment,
  strandId,
  setStrandId,
  subStrandId,
  setSubStrandId,
  standardId,
  setStandardId,
  indicator,
  setIndicator,
  playNavigate,
  setError,
  suggestedQuantity,
  quantityEdited,
  setQuantity,
  recordQuestionEvent,
}) {
  const [searchParams, setSearchParams] = useSearchParams();

  // Phase 1: Projection URL Sync
  const isProjectionRequested = searchParams.get('view') === 'projection';

  useEffect(() => {
    if (isProjectionRequested && batch && !projecting) {
      setProjecting(true);
    } else if (!isProjectionRequested && projecting) {
      setProjecting(false);
    }
  }, [isProjectionRequested, batch, projecting, setProjecting]);

  const handleOpenProjection = useCallback(() => {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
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
    if (searchParams.get('view') === 'projection') {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('view');
        return next;
      });
    }
    setProjecting(false);
    playNavigate?.();
  }, [searchParams, setSearchParams, setProjecting, playNavigate]);

  // Phase 2: Step History Sync
  useEffect(() => {
    const rawStep = searchParams.get('step');
    const paramStep = rawStep ? Number(rawStep) : 1;
    const targetStep = paramStep >= 1 && paramStep <= 4 ? paramStep : 1;
    const safeStep = targetStep === 4 && !batch ? 1 : targetStep;
    if (safeStep !== step) {
      setStep(safeStep);
    }
  }, [searchParams, batch, step, setStep]);

  // Phase 3: Mode & SingleStage Sync
  useEffect(() => {
    const paramMode = searchParams.get('mode');
    const safeMode =
      paramMode === 'single' || paramMode === 'mock' || paramMode === 'upload'
        ? paramMode
        : null;
    if (safeMode !== mode) {
      setMode(safeMode);
    }

    const paramStage = searchParams.get('stage');
    if (safeMode === 'single') {
      const safeStage = paramStage && SINGLE_STAGES.includes(paramStage) ? paramStage : 'subject';
      if (safeStage !== singleStage) {
        setSingleStage(safeStage);
      }
    }
  }, [searchParams, mode, singleStage, setMode, setSingleStage]);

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
      next.delete('coverage_step');
      return next;
    }, { replace });
    setMode(newMode);
  }, [singleStage, setSearchParams, setMode]);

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
    if (searchParams.get('mode') === 'upload' || mode === 'upload') {
      return;
    }

    const paramSubject = searchParams.get('subject') || '';
    if (paramSubject !== subject) {
      setSubject(paramSubject);
    }

    const paramLevel = searchParams.get('level') || '';
    if (paramLevel !== level) {
      setLevel(paramLevel);
    }

    const paramDept = searchParams.get('department') || '';
    if (paramDept !== department) {
      if (paramDept) {
        setDepartment(paramDept);
      } else if (paramLevel) {
        const autoDept = DEPARTMENTS.find((item) => item.levels.includes(paramLevel))?.name || '';
        setDepartment(autoDept);
      } else {
        setDepartment('');
      }
    }

    const paramStrand = searchParams.get('strand') || '';
    if (paramStrand !== strandId) {
      setStrandId(paramStrand);
    }

    const paramSubStrand = searchParams.get('sub_strand') || '';
    if (paramSubStrand !== subStrandId) {
      setSubStrandId(paramSubStrand);
    }

    const paramStandard = searchParams.get('standard') || '';
    if (paramStandard !== standardId) {
      setStandardId(paramStandard);
    }

    const paramIndicator = searchParams.get('indicator');
    if (!paramIndicator && indicator && step === 1) {
      setIndicator(null);
    }
  }, [searchParams, subject, level, department, strandId, subStrandId, standardId, indicator, step, setSubject, setLevel, setDepartment, setStrandId, setSubStrandId, setStandardId, setIndicator]);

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
