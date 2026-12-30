import { API_BASE_URL } from '../../../api/config';
import { streamStudyNotes, streamWeeklyLessonStep } from '../../../api/lessonsStream';
import { streamPublicQuestions } from '../../../api/questionsStream';
import { savePublicPlan } from '../../../utils/publicLessonStorage';
import { saveQuestionHistoryBatch } from '../../../utils/publicQuestionHistory';
import { getPublicLessonVisitorId } from '../../../utils/publicLessonAnalytics';

async function fetchIndicatorDetails(pack, signal) {
  const params = new URLSearchParams({
    subject: pack.subject,
    level: pack.level,
  });
  const response = await fetch(
    `${API_BASE_URL}/lessons/indicators/${encodeURIComponent(pack.indicatorCode)}/?${params.toString()}`,
    { signal },
  );
  if (!response.ok) {
    throw new Error(`Could not load NaCCA indicator ${pack.indicatorCode}.`);
  }
  return response.json();
}

export async function runOneClickLessonPlan({ pack, onProgress, signal }) {
  onProgress?.({ stage: 'Preparing NaCCA lesson plan…', previewText: '' });
  let previewText = '';
  const complete = await streamWeeklyLessonStep(
    {
      step: 'lesson',
      mode: 'lesson_plan',
      subject: pack.subject,
      level: pack.level,
      indicator_code: pack.indicatorCode,
      indicator_codes: [pack.indicatorCode],
      duration_minutes: 60,
      class_size: 35,
      lesson_number: 1,
      lesson_title: pack.indicatorTitle,
    },
    {
      isPublic: true,
      signal,
      onEvent: ({ event, data }) => {
        if (event === 'thinking' && data?.label) {
          onProgress?.({ stage: data.label, previewText });
        } else if (event === 'delta' && data?.text) {
          previewText += data.text;
          onProgress?.({ stage: 'Writing your lesson plan…', previewText });
        }
      },
    },
  );

  const planData = complete?.plan_data || complete?.lesson_plan || complete;
  const saved = savePublicPlan({
    ...planData,
    id: complete?.plan_id ? `orient-plan-${complete.plan_id}` : `orient-plan-${Date.now()}`,
    doc_type: 'lesson_plan',
    subject: pack.subject,
    level: pack.level,
    indicator_code: pack.indicatorCode,
    title: planData?.title || `${pack.level} ${pack.subject}: ${pack.indicatorTitle}`,
    created_at: new Date().toISOString(),
  });

  return {
    artifactRef: saved?.id || `plan-${Date.now()}`,
    title: saved?.title || `${pack.level} ${pack.subject} Lesson Plan`,
    plan: saved,
    previewText,
  };
}

export async function runOneClickStudyNote({ pack, onProgress, signal }) {
  onProgress?.({ stage: 'Preparing NaCCA study notes…', previewText: '' });
  let previewText = '';
  const complete = await streamStudyNotes(
    {
      subject: pack.subject,
      level: pack.level,
      indicator_code: pack.indicatorCode,
      doc_type: 'learner_notes',
      tone: 'friendly',
    },
    {
      isPublic: true,
      signal,
      onEvent: ({ event, data }) => {
        if (event === 'thinking' && data?.label) {
          onProgress?.({ stage: data.label, previewText });
        } else if (event === 'delta' && data?.text) {
          previewText += data.text;
          onProgress?.({ stage: 'Writing clear study notes…', previewText });
        }
      },
    },
  );

  const planData = complete?.plan_data || complete;
  const saved = savePublicPlan({
    ...planData,
    id: complete?.plan_id ? `orient-note-${complete.plan_id}` : `orient-note-${Date.now()}`,
    doc_type: 'learner_notes',
    subject: pack.subject,
    level: pack.level,
    indicator_code: pack.indicatorCode,
    title: planData?.title || `${pack.level} ${pack.subject} Study Notes`,
    created_at: new Date().toISOString(),
  });

  return {
    artifactRef: saved?.id || `note-${Date.now()}`,
    title: saved?.title || `${pack.level} ${pack.subject} Study Notes`,
    note: saved,
    previewText,
  };
}

/**
 * Generate 5 Science questions with diagrams using the NORMAL question
 * generation streaming route (`public/generate/stream/`), never the lab route.
 */
export async function runOneClickScienceAssessment({ pack, onProgress, signal }) {
  onProgress?.({ stage: `Loading ${pack.indicatorCode}…`, questions: [] });
  const detail = await fetchIndicatorDetails(pack, signal);
  const indicatorId = detail?.indicator?.id;
  if (!indicatorId) {
    throw new Error(`Could not resolve indicator ID for ${pack.indicatorCode}.`);
  }

  const questions = [];
  let generationId = null;

  const complete = await streamPublicQuestions(
    {
      visitor_id: getPublicLessonVisitorId(),
      indicator: indicatorId,
      quantity: pack.assessmentQuantity || 5,
      bloom_level: 3,
      difficulty_level: 'core',
      question_format: 'multiple_choice',
      visual_mode: pack.assessmentVisualMode || 'more',
    },
    {
      signal,
      onEvent: ({ event, data }) => {
        if (event === 'thinking' && data?.label) {
          onProgress?.({ stage: data.label, questions: [...questions] });
        } else if (event === 'question' && data?.question) {
          questions.push(data.question);
          onProgress?.({
            stage: `Generated ${questions.length} of ${pack.assessmentQuantity || 5} questions…`,
            questions: [...questions],
          });
        } else if (event === 'complete' && data?.generation_id) {
          generationId = data.generation_id;
        }
      },
    },
  );

  const finalQuestions = questions.length > 0
    ? questions
    : (Array.isArray(complete?.questions) ? complete.questions : []);
  const finalGenerationId = generationId || complete?.generation_id || `orient-quiz-${Date.now()}`;
  const visualCount = finalQuestions.filter((q) => Boolean(q?.visual)).length;

  let historyId = finalGenerationId;
  try {
    const saved = await saveQuestionHistoryBatch({
      generationId: finalGenerationId,
      mode: 'single',
      subject: pack.subject,
      level: pack.level,
      indicatorCode: pack.indicatorCode,
      indicatorDescription: detail?.indicator?.description || pack.indicatorTitle,
      quantity: finalQuestions.length,
      questions: finalQuestions,
      createdAt: new Date().toISOString(),
    });
    if (saved?.historyId) historyId = saved.historyId;
  } catch {
    // Non-fatal if IndexedDB history save fails.
  }

  return {
    artifactRef: String(historyId),
    title: `${pack.level} ${pack.subject} (${finalQuestions.length} Diagram Questions)`,
    questions: finalQuestions,
    visualCount,
  };
}
