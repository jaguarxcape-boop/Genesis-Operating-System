import React from 'react';
import Template1Sheet from './Template1Sheet';
import './templateStyles.css';

/**
 * Dispatches lesson plan sheet rendering to the selected template.
 * Returns `null` when `templateId === 'classic'` so `LessonPlanView`
 * renders its built-in classic layout unchanged.
 */
export default function LessonPlanTemplateRenderer({
  templateId,
  planData,
  editor,
  isBlankTemplate = false,
  weeklyPlanMode = false,
  weeklyPlanView = 'detailed',
  coverageRetry,
}) {
  if (templateId === 'template_1') {
    return (
      <Template1Sheet
        planData={planData}
        editor={editor}
        isBlankTemplate={isBlankTemplate}
        weeklyPlanMode={weeklyPlanMode}
        weeklyPlanView={weeklyPlanView}
        coverageRetry={coverageRetry}
      />
    );
  }

  return null;
}
