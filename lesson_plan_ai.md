### Task: Implement NaCCA Curriculum Models & Seed Management Command

We are building the NaCCA Curriculum database layer for Genesis OS. 
We have extracted the official NaCCA Basic 5 Science curriculum into a structured JSON file at `Website_Portal/lessons/data/basic_5_science.json`.

#### 1. Backend Models (inside `lessons/models.py` or new `curriculum` app)
Create Django models to hold curriculum taxonomy:
- `CurriculumSubject` (e.g., Science)
- `CurriculumLevel` (e.g., Basic 5)
- `CurriculumStrand` (code, name, subject, level)
- `CurriculumSubStrand` (code, name, strand)
- `CurriculumContentStandard` (code, description, sub_strand)
- `CurriculumIndicator` (code, description, content_standard, core_competencies JSON, subject_specific_practices JSON, exemplars JSON)

#### 2. Seed Command
Write a custom Django management command `seed_basic_5_science` that reads `basic_5_science.json` and populates/updates these models safely using `get_or_create` or `update_or_create`.

#### 3. AI Prompt Guardrail Wiring (`AILessonPlanView`)
Update the `AILessonPlanView` prompt so that when generating a lesson note for Basic 5 Science, it injects the authoritative `description`, `core_competencies`, and `exemplars` fetched from the `CurriculumIndicator` model directly into the system prompt. Instruct the AI to generate weekly teaching activities structured strictly around this official NaCCA data without hallucinating new indicator codes.