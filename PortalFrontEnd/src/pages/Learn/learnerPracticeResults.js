export function practiceIllustrationTier(correctCount, answeredCount) {
  if (!answeredCount) return null;
  if (correctCount / answeredCount < 0.5) return 'keep-going';
  return correctCount / answeredCount > 0.7 ? 'well-done' : 'making-progress';
}

export function filterPracticeAnswers(results, filter) {
  if (filter === 'correct') return results.answers.filter((item) => item.correct);
  if (filter === 'missed') return results.missed;
  if (filter === 'answered') return results.answers;
  throw new Error('Unknown practice review filter.');
}

export function summarizePractice(session) {
  const answers = session.questions.flatMap((question, index) => {
    const answer = session.answers[index];
    return answer?.revealed && question.options && Object.hasOwn(question.options, answer.choice)
      ? [{ question, answer, index, correct: answer.choice === question.correct_answer }]
      : [];
  });
  const missed = answers.filter((item) => !item.correct);
  const recommendation = missed.length
    ? 'A short guided lesson can help you work on these ideas.'
    : session.goal === 'exam'
      ? 'You answered every question correctly. Practise more whenever you are ready to prepare for your exam.'
      : session.goal === 'understand'
        ? 'You answered every question correctly. See the explanations or choose another topic.'
        : 'You answered every question correctly. Continue with a guided lesson or choose another topic.';

  return {
    answers,
    missed,
    correctCount: answers.length - missed.length,
    hasMissingAnswers: answers.length !== session.questions.length,
    recommendation,
  };
}
