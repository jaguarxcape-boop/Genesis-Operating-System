import { useCallback, useEffect, useMemo, useState } from 'react';
import { playSound } from '../../../utils/soundEngine';

export function useProjectionTestSession({
  mode,
  questions,
  handleNavigate,
}) {
  const [testAnswers, setTestAnswers] = useState({});
  const [testSkipped, setTestSkipped] = useState({});
  const [isTestSubmitted, setIsTestSubmitted] = useState(false);
  const [isReviewMode, setIsReviewMode] = useState(false);
  const [testElapsedSeconds, setTestElapsedSeconds] = useState(0);
  const [unansweredHighlightIndices, setUnansweredHighlightIndices] = useState(new Set());
  const [incompleteToast, setIncompleteToast] = useState(null);

  const unresolvedQuestions = useMemo(
    () => questions
      .map((_, index) => index)
      .filter((index) => !testAnswers[index] && !testSkipped[index]),
    [questions, testAnswers, testSkipped],
  );

  const canSubmitTest = unresolvedQuestions.length === 0 && questions.length > 0;

  useEffect(() => {
    if (mode !== 'test' || isTestSubmitted || isReviewMode) return undefined;
    const interval = window.setInterval(() => {
      setTestElapsedSeconds((seconds) => seconds + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [mode, isTestSubmitted, isReviewMode]);

  const submitTest = useCallback(() => {
    if (mode !== 'test' || isReviewMode) return;

    if (unresolvedQuestions.length > 0) {
      setUnansweredHighlightIndices(new Set(unresolvedQuestions));
      setIncompleteToast(
        `Please answer or skip all questions before submitting. (${unresolvedQuestions.length} remaining: ${unresolvedQuestions.map((item) => `Q${item + 1}`).join(', ')})`,
      );
      playSound('error');
      handleNavigate(unresolvedQuestions[0]);

      window.setTimeout(() => setIncompleteToast(null), 4500);
      return;
    }

    setIsTestSubmitted(true);
    playSound('success');
  }, [mode, isReviewMode, unresolvedQuestions, handleNavigate]);

  const startReview = useCallback((targetIndex = 0) => {
    setIsTestSubmitted(false);
    setIsReviewMode(true);
    handleNavigate(targetIndex);
    playSound('navigate');
  }, [handleNavigate]);

  const exitReview = useCallback(() => {
    setIsReviewMode(false);
    setIsTestSubmitted(true);
  }, []);

  const retakeTest = useCallback(() => {
    setTestAnswers({});
    setTestSkipped({});
    setIsTestSubmitted(false);
    setIsReviewMode(false);
    setTestElapsedSeconds(0);
    setUnansweredHighlightIndices(new Set());
    handleNavigate(0);
    playSound('generate');
  }, [handleNavigate]);

  const resetTest = useCallback(() => {
    setTestAnswers({});
    setTestSkipped({});
    setIsTestSubmitted(false);
    setIsReviewMode(false);
    setTestElapsedSeconds(0);
    setUnansweredHighlightIndices(new Set());
    setIncompleteToast(null);
  }, []);

  return {
    testAnswers,
    setTestAnswers,
    testSkipped,
    setTestSkipped,
    isTestSubmitted,
    setIsTestSubmitted,
    isReviewMode,
    setIsReviewMode,
    testElapsedSeconds,
    unansweredHighlightIndices,
    setUnansweredHighlightIndices,
    incompleteToast,
    setIncompleteToast,
    unresolvedQuestions,
    canSubmitTest,
    submitTest,
    startReview,
    exitReview,
    retakeTest,
    resetTest,
  };
}
