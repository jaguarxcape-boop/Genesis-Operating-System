import React from 'react';
import { Layers, BookOpen, X, ChevronRight } from 'lucide-react';

export default function UnitRoadmapDrawer({
  isOpen,
  onClose,
  currentPlanData,
  currentPlanId,
  savedPlans = [],
  onOpenSavedPlan,
  onOpenSelector
}) {
  if (!isOpen) return null;

  const strandCode = currentPlanData?.curriculum_metadata?.strand_code || 'B5.1';
  const subStrandName = currentPlanData?.curriculum_metadata?.sub_strand_name || 'Sub-Strand Units';
  const currentIndicatorCode = currentPlanData?.curriculum_metadata?.indicator_code || 'UNIT 1';
  const currentTopic = currentPlanData?.lesson_overview?.topic || currentPlanData?.study_notes?.topic || 'Active Lesson Unit';

  return (
    <div className="roadmap-drawer-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label="Module Roadmap">
      <div className="roadmap-drawer-content" onClick={(e) => e.stopPropagation()}>
        <div className="bottom-sheet-handle-bar">
          <div className="bottom-sheet-handle" />
        </div>

        <div className="bottom-sheet-header">
          <div className="bottom-sheet-title">
            <Layers size={20} className="text-gold" />
            <span>{strandCode} Module Units</span>
          </div>
          <button type="button" className="bottom-sheet-close" onClick={onClose} aria-label="Close Roadmap">
            <X size={20} />
          </button>
        </div>

        <div className="bottom-sheet-body">
          <p className="roadmap-drawer-subtitle">{subStrandName}</p>

          <div className="unit-roadmap-list mt-3">
            {/* Active Unit Card */}
            <div className="unit-roadmap-card is-active">
              <span className="unit-code-badge">{currentIndicatorCode}</span>
              <span className="unit-topic-title">{currentTopic}</span>
              <div className="unit-badges-row">
                <span className="unit-tag-pill is-ready">Active Plan</span>
              </div>
            </div>

            {/* Saved Plans */}
            {savedPlans.filter((p) => p.id !== currentPlanId).slice(0, 5).map((plan) => (
              <button
                type="button"
                key={plan.id}
                className="unit-roadmap-card"
                onClick={() => {
                  onOpenSavedPlan(plan.id);
                  onClose();
                }}
              >
                <span className="unit-code-badge">{plan.indicator_code}</span>
                <span className="unit-topic-title">{plan.topic}</span>
                <div className="unit-badges-row">
                  <span className="unit-tag-pill">
                    {plan.doc_type === 'learner_notes' ? 'Learner Notes' : 'GES Plan'}
                  </span>
                  <ChevronRight size={14} className="text-muted" />
                </div>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn-drawer-add-unit mt-4"
            onClick={() => {
              onOpenSelector();
              onClose();
            }}
          >
            <BookOpen size={16} />
            <span>+ Create / Select New Unit</span>
          </button>
        </div>
      </div>
    </div>
  );
}
