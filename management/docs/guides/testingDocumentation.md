PROMPT:

Improve the UI/UX of the Academic Year and Academic Term relationship in the system.

Academic Terms must be treated strictly as a child resource of Academic Years and should always be accessed within the context of a specific Academic Year.

Requirements:
On the Academic Years listing page:
Each Academic Year should have action buttons such as:
“View Terms”
“Edit Terms”
When a user clicks on either “View Terms” or “Edit Terms”:
Do NOT navigate to a global Academic Terms page.
Instead, navigate to a dedicated page showing only the terms for that selected Academic Year.

Implement a nested route structure to suit this. 

On the Academic Terms page:
Display only terms associated with the selected Academic Year.
Clearly indicate the Academic Year context (e.g., “Terms for 2024/2025”).
Remove or avoid any UI that displays all Academic Terms across multiple Academic Years in a single table.
Goal:

Ensure Academic Terms are always viewed and managed within the context of their parent Academic Year, improving clarity, reducing user errors, and creating a more intuitive user experience.