# Learner Plan Weekly Flow Audit

This document audits the current learner-plan experience as implemented across
the Django `lessons` app and the staff/public lesson planner frontend.

In the current UI, "learner plan" is used as a general action label, but the
system actually generates two different artifacts:

- **GES 3-Phase Lesson Plan**: teacher-facing weekly plan. This is the only mode
  that supports selecting multiple indicators and producing one multi-lesson
  document for the week.
- **Learner Notes & Exercises**: learner-facing study or revision notes. This
  mode is constrained to one indicator at a time and does not currently produce
  a weekly multi-indicator learner handout.

## Logical Flow

1. **Teacher opens Staff > Lesson Planner.**
   The React shell starts in the selector view and loads saved plan history in
   the background.

2. **Teacher chooses subject and level.**
   The selector calls `GET /api/lessons/catalog/` for valid subject/level pairs,
   then `GET /api/lessons/tree/?subject=&level=` for the NaCCA hierarchy.
   Creative Arts is registered for Basic 4, Basic 5, and Basic 6 in the
   curriculum index, so it is available when seeded.

3. **Teacher chooses strand and sub-strand.**
   In lesson-plan mode, the selector automatically preselects all indicators in
   the chosen sub-strand. In learner-notes mode, it keeps only the first
   indicator because learner notes are single-indicator.

4. **Teacher reviews the selected indicators.**
   Lesson-plan mode allows 1-8 selected indicators. Learner-notes mode requires
   exactly one indicator and an accepted objective before continuing.

5. **Teacher chooses document type and pacing.**
   The default document type is `lesson_plan`. The teacher sets available
   minutes per lesson, academic week number, class size, and optional guidance.

6. **Teacher clicks Generate Learner Plan.**
   In lesson-plan mode, the frontend submits a weekly payload:

   ```json
   {
     "weekly_plan": true,
     "mode": "lesson_plan",
     "indicator_code": "first selected code",
     "indicator_codes": ["selected codes"],
     "subject": "Creative Arts",
     "level": "Basic 5",
     "week_number": 1,
     "duration_minutes": 60,
     "class_size": 35,
     "teacher_notes": ""
   }
   ```

7. **Backend validates scope.**
   The weekly endpoint rejects missing or duplicate indicators, more than 8
   indicators, invalid week/duration/class size, teacher notes over 1,000
   characters, and indicators outside the same subject, level, and sub-strand.

8. **Backend creates a weekly outline.**
   The first AI step returns a concise outline of 1-5 lessons. Each lesson must
   name the selected indicators it covers and include measurable performance
   indicators.

9. **Frontend generates each lesson separately.**
   The UI calls the backend once per outlined lesson. Completed lessons are kept
   in `sessionStorage`, so refresh or retry can resume without losing successful
   steps.

10. **Incomplete phases are retried before finalization.**
    If a lesson is missing Phase 1, Phase 2, or Phase 3, the UI shows the
    partial lesson and offers phase-level retry. Finalization is blocked until
    all phases pass validation.

11. **Backend finalizes without another AI call.**
    The final step revalidates the outline, lesson count, phase completeness,
    pacing, and indicator coverage. If valid, it saves one `GeneratedLessonPlan`
    record with `weekly_plan: true` and a `teaching_days` array.

12. **Teacher receives one weekly document.**
    The document renders as `GES Weekly Lesson Plan`, with a schedule table,
    per-lesson sections, board notes, class exercises, assessment, weekday
    assignment controls, copy, Word export, share, print/PDF, and smartboard
    mode.

## Does It Support One Weekly Creative Arts Document?

**Yes, for teacher-facing lesson plans.** If a teacher selects Creative Arts,
chooses a level, selects a sub-strand/indicators, and keeps the document type as
`GES 3-Phase Lesson Plan`, the system can produce one document containing the
week's planned lessons. The backend groups selected indicators into 1-5 complete
lessons, stores them under `teaching_days`, and the viewer/exporter prints them
as one weekly document.

**No, not for learner-facing notes across the whole week.** `Learner Notes &
Exercises` supports one indicator at a time. A teacher who expects "learner plan"
to mean "one weekly learner handout for Creative Arts" will not get that artifact
from the current flow.

**Partially, for timetable-shaped planning.** The plan lets a teacher assign
weekday names after generation, but it does not ask for actual timetable slots,
class stream, term, school period labels, double periods, or number of Creative
Arts periods before generation. The AI decides how many lessons are needed, not
the teacher's real weekly timetable.

## UX Audit: First-Time Low-Confidence Teacher

### High Friction

| Issue | User impact | Evidence | Recommendation |
|---|---|---|---|
| The primary CTA says **Generate Learner Plan** even when generating a teacher-facing GES lesson plan. | A first-time teacher may expect learner notes, not a weekly lesson plan, and may mistrust the tool when the output looks different. | Selector sends `mode: lesson_plan` and `weekly_plan: true` for lesson plans, while the CTA still says "Generate Learner Plan". | Rename dynamically: "Generate Weekly Lesson Plan" for lesson-plan mode and "Generate Learner Notes" for notes mode. |
| Document type is chosen late, after indicators. | The teacher has to understand indicators before knowing whether they are planning lessons or notes. | The selector chooses indicators before the document-type cards. | Move document type earlier, or make Step 3 explicitly say "Weekly lesson plan mode" before indicator selection. |
| The system auto-selects every indicator in a sub-strand for weekly lesson plans. | A low-confidence teacher may not know they can unselect items, may generate too broad a week, or may hit the 8-indicator cap immediately. | `handleSubStrandChange` selects all available indicator codes for lesson-plan mode. | Add "Select all / clear all" controls and a sentence explaining that the teacher should keep only what they will actually teach this week. |
| Weekly generation can feel long and fragile. | The user sees many AI steps, phase retries, and finalization. That is technically robust but emotionally heavy for a first run. | The frontend performs outline, per-lesson generation, phase retry, and final validation. | Add a plain progress promise before generation: "This may take a few minutes. You can retry without losing completed lessons." |
| "Learner plan", "lesson plan", "learner notes", "coverage plan", and "teaching sessions" are all present in the feature language. | The mental model is muddy; a teacher may not know which artifact they are creating. | Labels differ across selector, viewer, exports, and navigation. | Standardize around three names: "Weekly Lesson Plan", "Learner Notes", and "One-Indicator Coverage Plan". |

### Medium Friction

| Issue | User impact | Evidence | Recommendation |
|---|---|---|---|
| Weekday assignment happens after generation. | A teacher planning the week naturally starts from Monday/Tuesday periods; here they must first generate, then fit lessons into days. | `weekday` defaults to empty and is edited in the viewer. | Ask "Which days do you teach this subject this week?" before generation, then pass those day labels into the outline step. |
| The AI chooses the number of lessons. | This is useful, but teachers usually know how many Creative Arts periods they have. | UI copy says the AI will decide the number of complete lessons. | Let the teacher choose "I have 1/2/3/4/5 lessons this week" with "Let AI decide" as an option. |
| There is no term or class stream in the weekly document setup. | The exported document may need manual cleanup before it is staff-room ready. | The rendered sheet leaves Academic Term blank and uses class level, not a specific class/stream. | Add optional term, class/stream, and date-range fields before generation or in the document header. |
| Learner notes are not weekly. | A teacher expecting one learner-facing Creative Arts handout for the week must generate notes repeatedly. | Learner-notes validation requires exactly one selected indicator. | Decide whether weekly learner notes are a product requirement; if yes, add `weekly_learner_notes` as a separate mode rather than overloading lesson plans. |
| Public mode has no edit persistence to server. | A public visitor can generate and export, but edits are browser-bound and less confidence-building. | Public generation uses local storage and blocks PATCH editing. | Make the distinction visible before generation: "Sign in to save edits to your school account." |

## Teacher Mental Model Assessment

For a teacher who mostly plans weekly lessons, the current system is close to the
right model but still asks them to think like the curriculum database first and a
weekly teacher second.

What works:

- Subject/level/curriculum grounding is strong.
- A weekly lesson plan is persisted as one document.
- Each lesson has its own GES three-phase structure.
- The exported document can be printed, copied, or downloaded as Word.
- Weekly generation is resumable and validates coverage before saving.

What does not yet feel natural:

- The user starts with strand/sub-strand/indicator mechanics instead of "I teach
  Creative Arts three times this week."
- The teacher cannot state the number of real periods before AI planning.
- Weekday assignment is after-the-fact rather than part of the planning brief.
- The CTA and feature name make lesson plans and learner notes sound like one
  thing.
- Learner notes are single-indicator, so the "one document for the week" promise
  only applies to teacher-facing lesson plans.

## Product Verdict

The current system **does support one weekly Creative Arts lesson-plan document**
when the teacher uses `GES 3-Phase Lesson Plan` mode. It does **not fully support
one weekly learner-notes document**. The underlying backend logic is robust enough
for weekly teacher planning, but the UI and naming are not yet simple enough for a
first-time, low-confidence user.

The next best product improvement is not a new backend engine; it is a clearer
setup flow:

1. Choose document: Weekly Lesson Plan or Learner Notes.
2. Choose subject/class/week.
3. Choose actual teaching days or number of periods.
4. Choose curriculum indicators for that week.
5. Generate, with clear progress and retry language.
6. Review one document, assign weekdays if not already supplied, export to
   Word/PDF.

