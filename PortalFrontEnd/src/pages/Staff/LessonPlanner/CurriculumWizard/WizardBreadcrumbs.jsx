import React, { useEffect, useMemo, useRef } from 'react';

const MATERIAL_TYPE_LABELS = {
  lesson_plan: 'Weekly Lesson Plan',
  learner_notes: 'Study Notes & Exercises',
  coverage_plan: 'Indicator-Based Lesson',
};

export default function WizardBreadcrumbs({
  activeStep,
  canGoToStep,
  classSize,
  currentStrand,
  currentSubStrand,
  docType,
  durationMinutes,
  goToStep,
  isExemplarCoveragePlan,
  isLearnerNotes,
  levelOptions,
  rightSlot = null,
  selectedIndicatorCodes,
  selectedLevel,
  selectedSubject,
  subjectOptions,
  weekNumber,
}) {
  const navRef = useRef(null);

  const items = useMemo(() => {
    const breadcrumbItems = [];
    if (activeStep > 1 && docType) {
      breadcrumbItems.push({
        id: 'material-type',
        label: docType === 'coverage_plan' && isExemplarCoveragePlan
          ? 'Full Exemplar Coverage'
          : MATERIAL_TYPE_LABELS[docType],
        step: 1,
        canClick: canGoToStep(1),
      });
    }

    const levelLabel = levelOptions.find((option) => option.value === selectedLevel)?.label || selectedLevel;
    const subjectLabel = subjectOptions.find((option) => option.value === selectedSubject)?.label || selectedSubject;
    if (selectedLevel) breadcrumbItems.push({ id: 'level', label: levelLabel, step: 2, canClick: canGoToStep(2) });
    if (selectedSubject) breadcrumbItems.push({ id: 'subject', label: subjectLabel, step: 2, canClick: canGoToStep(2) });

    if (currentStrand?.name) breadcrumbItems.push({ id: 'strand', label: currentStrand.name, step: 5, canClick: canGoToStep(5) });
    if (currentSubStrand?.name) breadcrumbItems.push({ id: 'substrand', label: currentSubStrand.name, step: 5, canClick: canGoToStep(5) });

    const contentStandard = currentSubStrand?.content_standards?.find((standard) =>
      standard.indicators?.some((indicator) => selectedIndicatorCodes.includes(indicator.code))
    );
    if (contentStandard) {
      breadcrumbItems.push({
        id: 'content-standard',
        label: contentStandard.description || contentStandard.name || contentStandard.code,
        step: 6,
        canClick: canGoToStep(6),
      });
    }

    const indicators = (currentSubStrand?.content_standards || [])
      .flatMap((standard) => standard.indicators || [])
      .filter((indicator) => selectedIndicatorCodes.includes(indicator.code));
    const indicatorLabels = indicators
      .map((indicator) => indicator.description || indicator.name || indicator.code)
      .filter(Boolean);
    if (indicatorLabels.length > 0) {
      breadcrumbItems.push({
        id: 'indicators',
        label: indicatorLabels.length === 1 ? indicatorLabels[0] : `${indicatorLabels.length} indicators`,
        step: 6,
        canClick: canGoToStep(6),
      });
    }

    if (!isLearnerNotes) {
      if (activeStep >= 4 && weekNumber) {
        breadcrumbItems.push({ id: 'academic-week', label: `Week ${weekNumber}`, step: 3, canClick: canGoToStep(3) });
      }
      if (activeStep >= 8 && durationMinutes) {
        breadcrumbItems.push({ id: 'teaching-time', label: `${durationMinutes} min`, step: 7, canClick: canGoToStep(7) });
      }
      if (activeStep >= 9 && classSize) {
        breadcrumbItems.push({
          id: 'class-details',
          label: `${classSize} learners`,
          step: 8,
          canClick: canGoToStep(8),
        });
      }
    }

    breadcrumbItems.push({
      id: 'review',
      label: isLearnerNotes ? 'Review Learner Notes' : 'Review & Generate',
      step: 9,
      canClick: canGoToStep(9),
    });

    const activeIndex = breadcrumbItems.map((item) => item.step).lastIndexOf(activeStep);
    if (activeIndex >= 0) breadcrumbItems[activeIndex].isActive = true;
    return breadcrumbItems;
  }, [
    activeStep, canGoToStep, classSize, currentStrand, currentSubStrand,
    docType, durationMinutes, isLearnerNotes, levelOptions, selectedIndicatorCodes,
    selectedLevel, selectedSubject, subjectOptions, weekNumber,
  ]);

  useEffect(() => {
    const nav = navRef.current;
    const activeItem = nav?.querySelector('[aria-current="step"]');
    if (!nav || !activeItem) return;
    const navRect = nav.getBoundingClientRect();
    const activeRect = activeItem.getBoundingClientRect();
    if (activeRect.left < navRect.left || activeRect.right > navRect.right) {
      nav.scrollTo({
        left: nav.scrollLeft + activeRect.left - navRect.left - 16,
        behavior: 'smooth',
      });
    }
  }, [items]);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return undefined;

    const updateHeight = () => {
      nav.closest('.learner-plan-wizard')?.style.setProperty(
        '--wizard-breadcrumb-height',
        `${Math.ceil(nav.getBoundingClientRect().height)}px`
      );
    };

    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(nav);
    window.addEventListener('resize', updateHeight);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateHeight);
    };
  }, []);

  const materialItem = items.find((item) => item.id === 'material-type');
  const hierarchyItems = items.filter((item) =>
    ['level', 'subject', 'strand', 'substrand', 'content-standard'].includes(item.id)
  );
  const visibleHierarchyItems = activeStep === 1
    ? hierarchyItems.filter((item) => ['level', 'subject', 'strand'].includes(item.id))
    : hierarchyItems;
  const summaryItems = items.filter((item) =>
    ['indicators', 'academic-week', 'teaching-time', 'class-details', 'review'].includes(item.id)
  );
  const visibleSummaryItems = summaryItems.filter((item) => item.id !== 'review');

  const renderItem = (item, variant = 'text') => {
    const content = <span className="breadcrumb-text">{item.label}</span>;
    if (item.canClick && !item.isActive) {
      return (
        <button
          type="button"
          className={variant === 'chip' ? 'breadcrumb-chip breadcrumb-chip-btn' : 'breadcrumb-btn'}
          onClick={() => goToStep(item.step)}
          title={`Jump to ${item.label}`}
          aria-label={`Jump to ${item.label}`}
        >
          {content}
        </button>
      );
    }
    return (
      <span
        className={`${variant === 'chip' ? 'breadcrumb-chip' : 'breadcrumb-segment'}${item.isActive ? ' breadcrumb-segment--active' : ''}`}
        aria-current={item.isActive ? 'step' : undefined}
        title={item.label}
      >
        {content}
      </span>
    );
  };

  const hasPathContent = visibleHierarchyItems.length > 0 || activeStep === 1 || visibleSummaryItems.length > 0;

  return (
    <nav className="wizard-breadcrumbs" ref={navRef} aria-label="Curriculum path">
      {(materialItem || rightSlot) && (
        <div className="breadcrumb-header-row">
          {materialItem ? (
            <div className="breadcrumb-title-row">
              {renderItem(materialItem)}
            </div>
          ) : <span />}
          {rightSlot && (
            <div className="breadcrumb-right-slot">
              {rightSlot}
            </div>
          )}
        </div>
      )}
      {hasPathContent && (
        <div className="breadcrumb-path-row">
          {visibleHierarchyItems.length > 0 && (
            <div className="breadcrumb-hierarchy-row">
              {visibleHierarchyItems.map((item, index) => (
                <React.Fragment key={item.id}>
                  {index > 0 && <span className="breadcrumb-separator" aria-hidden="true">/</span>}
                  {renderItem(item)}
                </React.Fragment>
              ))}
              {activeStep === 1 && (
                <>
                  {visibleHierarchyItems.length > 0 && <span className="breadcrumb-separator" aria-hidden="true">/</span>}
                  <span className="breadcrumb-current-location" aria-current="step">Create material</span>
                </>
              )}
            </div>
          )}
          {activeStep === 1 && visibleHierarchyItems.length === 0 && (
            <div className="breadcrumb-hierarchy-row">
              <span className="breadcrumb-current-location" aria-current="step">Create material</span>
            </div>
          )}
          {visibleSummaryItems.length > 0 && (
            <div className="breadcrumb-summary-row">
              {visibleSummaryItems.map((item) => (
                <React.Fragment key={item.id}>{renderItem(item, 'chip')}</React.Fragment>
              ))}
            </div>
          )}
        </div>
      )}
    </nav>
  );
}
