# Skill Template (User → Assistant Guide)

Use this template when giving tasks so the assistant follows your preferred workflow.

---

## 1) Task Block

```xml
<task>
[Describe exactly what you want done]
</task>
```

### Include:
- **Goal**: the final outcome you want
- **Scope**: files/folders/features included
- **Constraints**: what not to change
- **Acceptance criteria**: how success is verified

---

## 2) Preferred Execution Policy

Copy/paste this block when you want strict process control:

```md
Execution policy:
1. Understand my task first by analyzing it.
2. If a relevant skill exists in <available_skills>, invoke `skill` tool first.
3. Use `search_files` to locate relevant files (especially in large repos).
4. Use `read_file` to deeply inspect candidate files before proposing edits.
5. Present a clear implementation plan and wait for my approval.
6. After approval, implement in small steps.
7. Update a TODO tracker file as steps are completed.
8. Run verification checks/tests where applicable.
9. Summarize exactly what changed and why.
```

---

## 3) Planning Format (Assistant must provide before edits)

```md
Information Gathered:
- [What was discovered in codebase and why it matters]

Plan:
- [File-level planned edits]
- [Behavioral impact]

Dependent Files to be edited:
- [List all direct/indirect files]

Follow-up Steps:
- [Tests, lint, migration, run commands]

Please confirm if I should proceed with this plan.
```

---

## 4) Edit Rules

```md
Edit rules:
- Do not edit files until plan is approved.
- Read files before editing.
- Prefer minimal, targeted changes.
- Preserve existing architecture and coding style.
- If assumptions are needed, state them explicitly.
- If ambiguity blocks progress, ask exactly one focused follow-up question.
```

---

## 5) Output Format You Can Require

```md
Output format:
1. Summary of changes
2. Files changed
3. Diff-level explanation
4. Verification performed (commands/tests/results)
5. Risks / follow-up recommendations
```

---

## 6) Quick Task Prompt Template (Copy/Paste)

```md
<task>
[Your request]

Context:
- Project area: [e.g., Website_Portal/accounts]
- Related files (if known): [file paths]
- Constraints: [do not touch X, keep API stable, etc.]
- Acceptance criteria:
  - [ ] Criterion 1
  - [ ] Criterion 2
</task>

Execution policy:
1) Analyze task first
2) Use skill if relevant
3) search_files
4) read_file
5) plan + approval
6) implement
7) verify
8) final summary
```

---

## 7) Example Filled Prompt

```md
<task>
Add tenant-level rate limiting for login endpoint.

Context:
- Project area: Website_Portal/accounts
- Related files: accounts/views.py, accounts/urls.py, portal/middleware.py
- Constraints: keep existing response schema unchanged
- Acceptance criteria:
  - [ ] Rate limit triggers after configured threshold
  - [ ] Existing successful login flow remains unchanged
  - [ ] Automated tests added/updated
</task>

Execution policy:
1) Analyze task first
2) Use skill if relevant
3) search_files
4) read_file
5) plan + approval
6) implement
7) verify
8) final summary
```

---

## 8) Optional Strict Mode Add-on

```md
Strict mode:
- No code edits before explicit approval.
- One tool action at a time with confirmation after each.
- No broad refactors unless explicitly requested.
- If any command output is unclear, request pasted output.
```

---

This template is designed to guide the assistant with predictable, high-signal execution and controlled edits.
