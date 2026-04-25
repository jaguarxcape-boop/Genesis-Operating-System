# Institutional Setup Roadmap: The Genesis Sequence

This document outlines the sequential steps a Headmaster must take to transition a new school instance into a fully operational digital environment.

## Phase 1: Institutional Genesis (Visual & Legal)
*   **Action**: Set school Motto, Mission Statement, and upload the official Logo.
*   **Why**: Establishes the institutional presence on all official reports and the login portal.
*   **Target**: `/admin/setup-wizard` (Step 1)

## Phase 2: Portal Skinning (Branding)
*   **Action**: Define Primary (Corporate) and Secondary (Accent) colors.
*   **Why**: Standardizes the UI across Teacher, Student, and Parent portals to reflect the school's brand identity.
*   **Target**: `/admin/setup-wizard` (Step 2)

## Phase 3: Temporal Foundation (The Academic Clock)
*   **Action**: Initialize the current Academic Year and Active Term.
*   **Why**: All attendance, grading, and billing records are anchored to these time blocks. Without them, the system cannot process records.
*   **Target**: `/admin/academics`

## Phase 4: Academic Architecture (Structural Tree)
*   **Action**: Create Departments (e.g., JHS, Primary) and Forms (Classes e.g., Basic 7A).
*   **Why**: Defines the containers for students and faculty. This must exist before subjects or fees can be assigned.
*   **Target**: `/admin/academics`

## Phase 5: Human Capital (Faculty Onboarding)
*   **Action**: Bulk-onboard Staff and appoint Department Heads/Form Teachers.
*   **Why**: Teachers cannot log in to manage grades or attendance until they are registered and assigned to their respective classes.
*   **Target**: `/admin/people` (Staff Tab)

## Phase 6: Financial Architecture (Revenue Model)
*   **Action**: Define Fee Categories (Tuition, PTA, etc.) and create Fee Structures per Form.
*   **Why**: Establishes the billing logic. Must be done before students are enrolled to ensure automatic ledger generation.
*   **Target**: `/admin/finance`

## Phase 7: The Population Phase (Life Support)
*   **Action**: Enroll Students into their respective Forms.
*   **Why**: The final step. Students inherit the academic structure, teacher assignments, and billing models defined in previous phases.
*   **Target**: `/admin/people` (Student Tab)
