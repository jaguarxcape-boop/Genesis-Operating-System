# Learn Practice Gamification: Build Plan

**Status:** Ready to build — Phase 1 defines the first release.  
**Date:** 2026-12-19  
**Scope:** The learner-facing Practice component of the Learn workspace (`learn.genesisengine.org/practice`).  
**Related:** [genesis-intelligent-learning-platform.md](./genesis-intelligent-learning-platform.md) (strategic roadmap), [question-projection-improvement-plan.md](../../question-projection-improvement-plan.md) (teacher projection).

## 1. Goal

Make answering practice questions feel like a short, rewarding learning game in the spirit of Duolingo: clear progress, active responses, immediate feedback, encouragement after mistakes, and a satisfying finish that invites another round.

The first release improves the existing five-question practice session. It does not require a topic map, streaks, daily quests, badges, cosmetics, new question formats, or changes to AI generation. Learning content and the current child-safety and privacy constraints remain in place.

## 2. Current experience and reusable parts

The current learner flow is in `src/pages/Learn/LearnerPractice.jsx`. It has a setup wizard, a question view with multiple-choice answers and explanation, lesson-objective review, and a results view. Practice generation currently returns five questions. The current request and content contracts are unchanged by Phase 1.

Existing pieces to reuse where practical:

- `useLearnerTapFeedback`, sound cues, speech/read-aloud, music, and request hooks.
- `QuestionVisual` and generated question visuals.
- Existing focus management and `aria-live` announcements.
- Existing guest/browser storage and goal history. Keep the existing keys and shapes compatible; add a versioned key only if the implementation needs to persist the in-progress game state separately.

These are the plan's starting assumptions. During implementation, verify relevant current interfaces in code before wiring to them.

## 3. Experience principles

1. **Practice is the game.** Rewards support answering and understanding questions; extra taps and decorative systems are not goals.
2. **Keep the existing question meaning.** In Phase 1, every generated question stays in its provided format. Do not infer match, ordering, cloze, or other activities from MCQ text/options.
3. **Mistakes teach, they do not punish.** No hearts, lives, loss of earned rewards, or blocked content. A learner can continue after an incorrect answer and see a helpful explanation.
4. **Rewards are honest.** Celebrate participation and correctness without calling a short quiz “mastery.”
5. **No pressure mechanics.** No timer, leaderboard, social comparison, purchasable currency, random reward, or guilt-based streak copy.
6. **Accessible and usable on low-end devices.** Keyboard and touch support, reduced-motion support, sound and vibration controls, and no meaning conveyed by color alone.
7. **Guest data stays local.** No learner name or account requirement. Do not introduce new telemetry or server-side learner profiles in Phase 1.

## 4. Phase 1: the gamified practice loop

### 4.1 Entry and setup

Keep the current setup choices and generation behavior for the first release. Improve only the transition into the session: show a simple “Your practice” introduction with the chosen topic and the clear promise “5 questions.” Do not replace the six-step wizard or add a new map/picker in this phase.

### 4.2 Question flow

Each generated question is presented as one focused step:

1. Show progress such as “Question 2 of 5” and a five-part progress track.
2. Make the question and any supplied visual prominent. Answers are large, touch-friendly selectable cards; retain keyboard operation and a clear selected state.
3. Before checking, the learner may change their selection. The check action is explicit and disabled until an answer is selected.
4. After checking, lock the answer for that question and show immediate, calm feedback. Correct answers receive a small celebration and points. Incorrect answers receive encouraging copy, the correct answer, and the explanation. No answer is removed and no points already earned are taken away.
5. Keep the explanation available after every response. Present a short explanation first when available and allow the learner to expand the full explanation. If no safe short version exists, show the supplied explanation as-is; do not invent one in the client.
6. Provide a clear Continue action. Do not auto-advance; this gives learners time to read and use read-aloud.

The learner may not retry an already checked question in this first release. The correct answer and explanation are revealed after a wrong response. This keeps scoring understandable and avoids repeated guessing becoming a reward strategy. Replay is available from results as a new practice attempt.

### 4.3 Scoring and feedback

Use a simple, fully explained score for the five-question session:

- **10 points** for each correct first submitted answer; **0 points** for an incorrect answer.
- No streak/combo multiplier, speed bonus, or penalty.
- Show the running points only as a secondary cue; keep question progress primary.
- Results show “X of 5 correct” and the points earned. Use a positive completion message for every completed session, regardless of score.
- Do not label a point total as a level, skill rating, or mastery claim.

Sound and vibration use existing learner preferences and remain optional. Animations are brief, skippable through interaction, and disabled or reduced when `prefers-reduced-motion` is active. Feedback always has a text equivalent.

### 4.4 Results and replay

At the end of question five, show:

- A brief completion celebration.
- Correct answers out of five and points earned.
- A concise review of missed questions with their explanation.
- Two primary next actions: **Practise this topic again** and **Choose another topic**. Keep the existing guided-lesson action if it is already available and relevant to the session.

Replay uses the existing generation flow and clearly starts a new attempt. Do not claim it will reuse the same question set. Preserve existing clear-data controls and saved-browser-data messaging.

## 5. Implementation shape

Build the game presentation as a small layer around the current practice data and request behavior. Keep the existing component as the source of truth for setup and generation unless implementation inspection shows a safe extraction is needed. Avoid a parallel rewrite of the whole 1,893-line flow.

Suggested boundaries (adapt to the current component structure):

- `PracticeQuestion`: question, selectable answers, submit state, feedback, explanation.
- `PracticeProgress`: question count and progress track.
- `PracticeResults`: completion, score, missed-question review, next actions.
- Small pure scoring helper if it reduces component complexity; scoring must have a single source of truth.

The feature can be introduced behind a runtime/build flag if that fits existing project conventions. With the flag off, existing behavior must remain available. Do not add a flag system if the project has no suitable convention without first checking with the maintainer.

### State and persistence

- Keep the existing active-session storage behavior compatible.
- Persist enough state to resume an in-progress session after reload only if the current storage already supports it without changing its schema. Otherwise, preserve existing reload behavior and document it; do not add a second conflicting session store.
- Store only what is needed for the current guest experience. No profile, streak, badge, cosmetic, or daily quest records in Phase 1.
- Handle malformed or unavailable local storage consistently with current learner storage behavior.

## 6. Acceptance criteria

Phase 1 is ready when:

1. A learner can finish the existing setup/generation flow and answer all five questions in sequence.
2. Progress clearly reflects the current question and updates after Continue.
3. Answers can be selected and changed before submission; after submission, the response and feedback are stable.
4. Correct and incorrect answers both provide immediate, understandable feedback; incorrect answers show the correct answer and supplied explanation.
5. Points follow the stated rule exactly and never decrease.
6. Results accurately report the five responses, points, and missed-question explanations; replay and topic selection work.
7. Read-aloud, keyboard navigation, focus movement, screen-reader announcements, sound/vibration settings, and reduced-motion behavior work throughout the new states.
8. The layout works on narrow mobile screens and maintains at least 44×44 px touch targets.
9. Existing lesson actions, data-clear controls, privacy messaging, and classic flow behavior remain intact.
10. No API contract, generated question meaning, learner identity model, or server-side storage changes are introduced.

## 7. Later phases (not required to start Phase 1)

Only consider these after reviewing the first release with learners and educators:

- **Phase 2 — Return motivation:** optional topic progress, streaks with non-punitive copy, finite deterministic badges. No daily quest until repeatable question-set behavior is explicitly designed.
- **Phase 3 — Lesson presentation:** card-based guided lessons and direct lesson-to-practice transitions.
- **Phase 4 — New question interactions:** hints or formats such as ordering/matching only when backed by explicit structured content and reviewed examples. Any new generation contract requires educator review.
- Topic maps, mascot customization, and broader XP/level systems require a separate product decision; they are not prerequisites for a Duolingo-style practice loop.

## 8. Evaluation

Before rollout, capture the existing practice completion baseline if the current telemetry already supports it. For a limited rollout, compare session completion and abandonment with the baseline, and review learner/educator feedback about clarity, enjoyment, and explanations. Treat replay and return visits as engagement signals, not evidence of learning. Any learning claim requires an appropriate assessment design.

Do not add telemetry solely to satisfy this plan. If existing anonymous events are insufficient for evaluation, define the minimum event schema, retention, and privacy review separately before adding collection.

## 9. Build order

1. Inspect current practice state transitions, storage, and accessibility hooks; confirm the reusable interfaces.
2. Implement progress and answer-card interaction on the existing five-question session.
3. Implement submitted-answer feedback, explanation disclosure, and point scoring.
4. Implement the results/review/replay actions.
5. Apply responsive, keyboard, screen-reader, and reduced-motion behavior across the full loop.
6. Verify the acceptance criteria and confirm existing setup, lesson, storage, and clear-data flows still work.

This plan is ready to guide Phase 1 implementation. Later progression features should be planned after the core loop is experienced in the product.
