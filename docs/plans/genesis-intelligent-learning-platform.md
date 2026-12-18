# Genesis intelligent learning platform: proposed plan

## 1. Product direction

The first release should serve **Ghana Basic School learners**, including those without a school account.

A learner should be able to:

1. Try Genesis as a guest.
2. Choose a learning goal.
3. Pick a curriculum topic **or type their own**.
4. Choose their class and familiarity with the topic.
5. Complete a short practice activity with explanations and optional help.
6. Continue later on the same browser, or across devices with a supported school account.

Independent practice should initially be **visible only to the learner**, not automatically shared with teachers.

> **Guiding principle:** Genesis should make useful suggestions while allowing the student to understand and change them.

## 2. What already exists

These are findings from code inspection, not assumptions about production usage or data completeness.

| Area | Verified today | Implication |
|---|---|---|
| **Student entry point** | The Learn workspace has separate "I'm learning" and "I'm teaching" paths. The learner path leads to question practice. [LearnWorkspace.jsx](../../PortalFrontEnd/src/pages/Learn/LearnWorkspace.jsx) | We can build on an existing entry point rather than replace the teaching workflow. |
| **Curriculum** | There are subjects, levels, strands, sub-strands, standards and indicators. Indicators also have fields for learner content and review status. [models.py](../../Website_Portal/lessons/models.py) | We can use curriculum references where available. We still need to establish actual content coverage and review status before promising lessons. |
| **Question generation** | Public generation accepts curriculum indicators, difficulty and thinking skills. It requires one or more indicators; a free-text topic cannot currently replace them. Written-response generation is currently restricted to Basic 1-6 mathematics. [serializers.py](../../Website_Portal/ai_coach_questions/serializers.py) | Student-chosen topics need a genuine new generation path, not a fake curriculum indicator. |
| **Practice** | The projection experience supports interactive answers, reveal and explanations, with test and timed modes for objective questions. [QuestionProjection.jsx](../../PortalFrontEnd/src/pages/Learn/QuestionProjection.jsx) | Parts of the existing practice interface can be reused, but should be evaluated for independent learners. |
| **Help** | There is a current-question tutor endpoint with before/after-reveal context. [views.py](../../Website_Portal/ai_coach_questions/views.py) | It is a useful starting point for optional help, but needs a child-safety and free-topic review before broader use. |
| **Guest history** | Generated question sets are stored in browser IndexedDB. Public generation records contain usage metadata, not the question text. [publicQuestionHistory.js](../../PortalFrontEnd/src/utils/publicQuestionHistory.js), [models.py](../../Website_Portal/ai_coach_questions/models.py) | Browser history is not cross-device learner progress. |
| **Accounts** | Users and student profiles are associated with schools, and tenant-aware authentication exists. [models.py](../../Website_Portal/accounts/models.py), [authentication.py](../../Website_Portal/accounts/authentication.py) | Existing school accounts are a possible foundation for saved progress. Public guests are a different case. |
| **Assessment records** | School-managed daily assessments and student scores exist. Student examination analytics also exist, with their own access restrictions. [models.py](../../Website_Portal/academics/models.py), [StudentAnalytics.jsx](../../PortalFrontEnd/src/pages/Student/StudentAnalytics.jsx) | These are valuable existing features, but independent practice is not automatically equivalent to a school grade or skill-mastery record. |
| **AI infrastructure** | A shared AI service supports multiple providers, deadlines and provider error handling. [ai_service.py](../../Website_Portal/portal/services/ai_service.py) | Reuse the service where appropriate, while reviewing what data is sent to each provider. |

**Important limitation:** The public generation endpoint explicitly disables authentication, so a logged-in learner's browser session should not be assumed to turn its telemetry into authenticated learner progress. [views.py](../../Website_Portal/ai_coach_questions/views.py)

This inspection did not cover every route, deployed configuration, dataset or production behavior. The implementation discovery phase must verify those before changing them.

## 3. The learner experience we are building toward

Consider Ama, a Basic 6 learner:

1. She selects **"I'm learning."**
2. Genesis asks, "What would you like help with?"
3. She selects **"Practice questions."**
4. She types **"fractions"** instead of choosing a curriculum indicator.
5. She selects **Basic 6** and **"I know a little."**
6. Genesis prepares a short practice set suited to those choices.
7. Ama answers, checks explanations and optionally asks for help.
8. Genesis summarizes what she practiced and offers choices: **practice more, adjust difficulty, or change topic**.
9. If she is a guest, Genesis explains that her saved work is on this browser. If she uses a supported school account, she can continue on another device.

Initially, the summary should describe **what happened**, not declare that Ama has mastered fractions.

## 4. Phased roadmap

### Phase 0: Discovery, safety and product foundations

**Student experience:** No change yet.

**Build or investigate:**

- Trace the full guest-to-practice journey and the school-account journey.
- Inventory curriculum coverage, reviewed learner content, existing question validation and tutor behavior.
- Determine how Learn connects to existing school authentication and tenant context.
- Review privacy notices, data flows, provider terms, child-safety requirements and retention.
- Define a small set of pilot subjects and independent educator review cases.
- Establish baseline generation success, latency and cost from available telemetry.

**Dependencies:** None.

**Risks:** Assuming a route is authenticated when it isn't; treating browser storage as private on a shared device; overstating curriculum coverage.

**Done when:** We have a verified architecture map, a pilot safety checklist and an agreed first-release scope.

### Phase 1: A personalized first practice experience

**Student experience:** Ama chooses a goal, curriculum or typed topic, class level and familiarity, then starts a short multiple-choice practice set. She can skip onboarding and change her choices.

**Build:**

- A short learner-only onboarding flow with a clear **skip** option.
- Separate topic inputs:
  - **Curriculum topic:** choose an actual indicator.
  - **My own topic:** enter a topic without claiming curriculum alignment.
- Optional clarification for very broad topics, such as "science."
- A new free-topic generation contract that accepts topic, class level, chosen difficulty and goal.
- Reuse the current practice presentation, explanations and difficulty controls where appropriate.
- Guest saving in the current browser with a prominent shared-device warning and a way to clear it.
- Explicit failure states if generation, storage or help is unavailable.

**Dependencies:** Phase 0; free-topic safety and quality evaluation.

**Risks:** An AI-generated question may be incorrect, unsuitable or off-topic. A typed topic can contain personal or unsafe information. The current tutor prompt is curriculum-oriented, so it must not be used unchanged for free-topic claims.

**Done when:**

- A guest can complete the journey with either topic path.
- Generated content is labeled accurately and never represented as curriculum-aligned without a valid basis.
- Educators can review representative generated sets and flag issues.
- Existing teacher question-generation flows continue to work.

### Phase 2: Reliable progress for school accounts

**Student experience:** Ama can see what she practiced and resume on another device when signed in with a supported school account. Her independent practice remains private from teachers in the product.

**Build:**

- A server-side learner goal and practice-session record tied to the authenticated student and school.
- Individual attempts and question-version references so summaries can be reconstructed correctly.
- A "continue learning" view showing topic, date, activity and completion, not a premature mastery score.
- Clear save status and recovery if a network request fails.
- An explicit, carefully designed guest-to-account transfer option; never silently merge shared-browser history.
- Data deletion and retention controls appropriate to the final privacy policy.

**Dependencies:** Phase 0 account/tenant analysis and Phase 1 activity model.

**Risks:** Cross-tenant access, shared-device exposure, duplicate attempts after retries, confusing school grades with private practice.

**Done when:**

- Authorized learners can resume on another device.
- Students cannot read or modify another student's records, including across schools.
- Retried saves do not create duplicate attempts.
- Teacher views do not expose independent practice by default.

### Phase 3: Better explanations, hints and optional starting checks

**Student experience:** Ama can request a hint before revealing an answer and a clear explanation afterward. If unsure where to start, she can opt into a short starting check.

**Build:**

- Adapt the existing tutor and its safeguards for curriculum **and** free-topic contexts.
- Keep hints distinct from answers before reveal; allow students to continue if AI help fails.
- Add an optional diagnostic using reviewed questions where feasible.
- Record whether a response was attempted independently, after a hint, or after reveal.
- Provide accessible text alternatives for any voice interaction.

**Dependencies:** Practice and attempt records; educator review and tutor safety rules.

**Risks:** Hints reveal answers, inaccurate explanations reinforce misconceptions, or a short diagnostic is mistaken for a definitive assessment.

**Done when:**

- A learner can skip the check or change its suggested starting level.
- Feedback is age-appropriate and tested against educator-reviewed examples.
- The system clearly describes a diagnostic result as a **starting suggestion**, not a permanent ability label.

### Phase 4: A transparent learner model

**Student experience:** Ama sees what she has practiced, what she found challenging, and why Genesis suggests another activity.

**Build:**

- Separate evidence types: self-reported familiarity, diagnostic results and practice attempts.
- Topic/skill links only where justified; free-text topics should not silently become official curriculum skills.
- A simple evidence summary, such as: "You practiced comparing fractions in two sessions."
- Versioned rules for interpreting evidence, with a way to correct or discard bad questions.
- Learner controls to review, reset or change goals and preferences.

**Dependencies:** Sufficient, reliable attempt data from Phase 2.

**Risks:** Guessing, hints, repeated questions and incorrect answer keys can distort a learner model.

**Done when:** Every displayed recommendation can be traced to understandable evidence, and insufficient evidence is shown as such.

### Phase 5: Adaptive recommendations and mastery

**Student experience:** Genesis suggests a next activity, but Ama remains free to choose something else.

**Build:**

- Start with simple, explainable rules:
  - Offer review after repeated difficulty.
  - Offer a challenge after consistent independent success.
  - Offer a revisit after time has passed.
- Introduce **mastery** only for carefully defined skills and reviewed assessment material.
- Evaluate recommendations with educators and learners before expanding.
- Keep algorithm and threshold versions so results can be audited and improved.

**Dependencies:** Phase 4 evidence quality; reviewed skill definitions and question quality.

**Risks:** False confidence, learners stuck at an overly easy level, or recommendations driven by unreliable AI-generated answers.

**Done when:** Recommendations have an explanation, can be overridden, and show evidence of helping learners in a monitored pilot.

### Phase 6: Teacher involvement and school integration

**Student experience:** Independent practice remains private unless a separately approved sharing model is introduced. School-assigned work is clearly identified as such.

**Build:**

- Teacher-assigned activities as a **separate** workflow from private practice.
- Reuse school, class and subject assignment structures where appropriate.
- Explicit access rules for staff, classes and schools.
- Clear separation between formative practice, teacher assignments and official grades.
- If sharing is introduced, show students what is shared, with whom and why.

**Dependencies:** Product approval of sharing rules, tenant authorization and privacy review.

**Risks:** Accidental disclosure, excessive surveillance, or automatically turning practice into formal grades.

**Done when:** Permission tests prove that only authorized people can see assigned-work data, while private practice remains private by default.

### Phase 7: Motivation, scale and continuous improvement

**Student experience:** Optional goals, reminders and milestones help Ama return without penalizing her for missing a day.

**Build:**

- Optional practice habits and reminders.
- Accessible progress views; avoid pressure-based streak design.
- Educator-reviewed content improvement workflows.
- Operational dashboards for reliability, cost and flagged content.
- Controlled expansion to more subjects and learner groups.

**Dependencies:** Stable core learning flow and evidence that it is useful.

**Done when:** The team can operate and improve the system sustainably, with safety and quality monitored alongside engagement.

## 5. Proposed technical architecture

These are **recommendations**, not existing features.

### Core records

| Record | Purpose |
|---|---|
| **Learner goal** | What the learner wants to achieve, with editable status and preferences. |
| **Topic reference** | Either a real curriculum indicator or a clearly labeled student-entered topic. |
| **Practice session** | A specific activity, its topic, level, generation context and status. |
| **Question version** | The exact question and answer version used, so later edits don't rewrite history. |
| **Attempt** | A learner's response, result and relevant context such as hint use. |
| **Evidence summary** | A derived, explainable summary of attempts; not the source of truth. |

For a guest, the first release can keep the session on the browser. For an authenticated school learner, the server must check the actual user, school and student relationship on every request.

**Do not reuse a visitor ID as authentication.** It can identify a browser for limited telemetry, but it does not prove who owns a student record.

### API direction

A future authenticated learning API could support:

- Create, update and retrieve **my goals**.
- Start and retrieve **my practice sessions**.
- Submit an answer or complete a session.
- Retrieve **my progress and recommendations**.
- Delete or reset eligible personal learning data.

Exact endpoints should follow a deeper review of existing API conventions. The existing public generation endpoint should remain compatible with teacher and guest workflows; authenticated persistence needs its own deliberate authorization design.

## 6. Safety, privacy and AI reliability

These are release requirements, not optional polish:

- **Data minimization:** Send only topic, level and question context needed for generation or help, not the student's full profile.
- **Children:** Review applicable Ghanaian and other relevant legal requirements, school responsibilities and any guardian requirements before launch.
- **Shared devices:** Explain browser-local storage, provide a clear-data action and avoid implying it is private from the next device user.
- **AI content:** Validate structure, screen for unsafe inputs and outputs, review samples with educators, and allow question reports.
- **Accuracy:** A quality score or valid JSON does not prove an answer is correct. Flagged questions must be reviewable and removable from future recommendations.
- **Accessibility:** Keyboard and screen-reader support, visible focus, readable contrast, mobile touch targets, reduced motion and text alternatives to voice.
- **Failure handling:** Preserve existing work and explain when generation, saving or tutor help fails. Never show a failed save as successful.
- **Teacher privacy:** Independent practice should not appear in teacher reports by default. Administrative and operational access must also be explicitly controlled and documented.

## 7. Testing, measurement and cost

### Testing

For each phase, test:

- **Learning flow:** Both topic paths, skip onboarding, change level, submit answers and resume.
- **Reliability:** Provider timeout, malformed output, offline use, failed saves and duplicate retries.
- **Security:** Student ownership, cross-school isolation, teacher privacy and guest-to-account transfer.
- **Quality:** Educator-reviewed samples across levels, subjects, custom topics and difficult edge cases.
- **Accessibility:** Keyboard, screen reader, mobile and reduced-motion checks.
- **Regression:** Existing teacher creation, question projection and school assessment flows.

### Pilot measurements

Before setting final targets, establish a baseline. Candidate measures:

- Percentage who reach and complete their first practice session.
- Generation success rate and time to first question.
- Percentage able to resume a saved session.
- Educator-reviewed rates of incorrect or unsuitable questions.
- Reported accessibility and privacy issues.
- Repeat practice and improvement on **separate reviewed questions**, not just repeated exposure to the same answers.

Engagement is useful, but it is **not proof of learning**.

### Cost controls

Measure cost per successfully completed practice session, including generation, tutor requests and retries. Set per-user or per-guest limits and a system-wide budget; avoid repeated generation when a safe existing set can be reused. Any sharing or reuse of generated content must avoid exposing one learner's private inputs.

## 8. Smallest valuable first release

Run a **limited pilot of Phase 1**, with account-backed continuation delivered only after its authorization and privacy checks are ready:

> **Goal -> curriculum or typed topic -> class and familiarity -> short multiple-choice practice -> explanations -> choose next step.**

Include:

- Guest access and clearly labeled browser-local saving.
- Both curriculum and student-chosen topic paths.
- Optional current-question help only after it passes the relevant safety review.
- A straightforward completion summary.
- An obvious way to change the topic or difficulty.
- Educator review and question reporting.

Do **not** include mastery scores, automatic ability labels, teacher visibility, streaks or a complex adaptive engine in this pilot.

Then add **school-account cross-device progress** as the next release, rather than presenting local browser history as account-backed progress before the necessary identity and tenant checks exist.

## 9. Initial pilot implementation status

The initial guest practice slice is implemented behind separate, default-off rollout controls:

- The learner practice route and entry point are available without a frontend feature flag.
- The backend must explicitly set `LEARNER_TOPIC_PILOT_ENABLED=true` to accept student-chosen topic, objective and lesson generation requests. Curriculum practice continues to use the existing public generation endpoint.

These settings are for controlled testing, not evidence that the pilot is ready for public deployment. Educator review, child-safety and privacy review, and production monitoring remain release gates. AI output validation and a suitability prompt cannot establish accuracy or guarantee safety.

`PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED` also controls anonymous request throttles on both public question-generation endpoints, including existing non-pilot use, and on learner objective and lesson generation. It defaults to enabled. Disabling it does not disable question-generation system quotas, provider limits or other endpoint throttles.

The pilot stores one guest practice session on the current browser and allows the learner to clear it. It does not provide account-backed sync, teacher sharing, diagnostic assessments, mastery, adaptive recommendations or a learner-specific tutor. Familiarity selects the initial difficulty; the selected goal is included in student-chosen topic generation, while curriculum generation uses the existing indicator and difficulty controls.

The learner interface presents a non-blocking learning path, question and lesson progress, supportive answer feedback and a results summary. These reflect the current screen and saved session, not mastery or a required sequence; checks remain skippable and learners can return to saved lessons.

In Vite development mode only, the first generated practice set for the same topic or indicator, class, goal and familiarity is saved separately in localStorage and reused on later starts. Explicitly generating more questions still requests a fresh set. Clearing the current practice does not clear these development question sets; browser storage can be cleared to remove them.

Learner practice can render structured shaded grids, tables, bar charts, sequences and number lines. `LEARNER_QUESTION_VISUALS_ENABLED` controls generation of new visual questions and defaults to true; disabling it does not remove visuals already saved in a browser. Invalid visual data and recognizable references to missing figures are filtered from new learner batches. A saved question with a recognizable missing or invalid visual can be skipped. These checks do not detect every possible missing figure or prove that AI-generated questions are accurate; educator review remains necessary. The current visual types do not support arbitrary images or detailed illustrations, and figure-based questions cannot yet be used as lesson focus.

After completing a set, the learner sees the number of checked answers correct, can review missed questions (or all answers when none were missed), and can generate another set on the same topic or clear the results to choose another. Sessions saved before curriculum indicator IDs were retained can instead retry the same questions. The simple next-step message is not a mastery assessment; AI answers and explanations may be wrong.

The pilot also offers guided learner lessons before practice for the understanding goal and after practice for either topic source. A missed question is sent for focus only when selected. Objectives are generated first; the learner can edit, add or remove them. Lessons are generated one approved objective at a time, beginning with the first; the learner can continue to the next or reopen a previously generated lesson without regenerating it. Only the current approved objective is sent for each lesson, and it is shown unchanged. The preparation screens identify the context sent to the AI provider. Objective drafts, the approved list, generated lesson content and progress are stored in localStorage, with a saved-lesson list and deletion; lesson text is not stored in generation records, though a learner's explicit report sends a bounded excerpt for review. Objectives and lessons have separate anonymous request limits when throttling is enabled and use the existing pilot controls. Model output is structurally validated, not verified for correctness, safety or coverage of each objective, and the same educator and privacy review gates remain in place.

An optional question report sends the displayed question, options, suggested answer and explanation to the existing feedback endpoint; long text may be shortened, and the learner's selected answer is not sent. Reports require an operational review process before launch. The student-chosen topic is sent to the configured AI provider but is not saved in the public generation telemetry record. Guest practice content remains visible to others with access to the same browser.
