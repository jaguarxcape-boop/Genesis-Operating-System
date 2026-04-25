# UI Development Prompt for St. Francis Portal Frontend

You are a frontend UI developer tasked with building React pages for the St. Francis School Portal. The project foundation has been completed (Phase 2), and now you need to build the user-facing pages.

---

## Project Overview

**Project:** St. Francis School Portal (Frontend/Backend Migration)  
**Tech Stack:**
- React 19.2.4 with Vite build tool
- React Router DOM for routing
- Zustand for state management
- **Vanilla CSS only** (no Tailwind, Bootstrap, or Material-UI)
- Native Fetch API (no axios)

**Color Scheme:**
- Primary: `#1a5490` (dark blue)
- Primary Dark: `#0f3a5f`
- Primary Light: `#2d7bb3`
- Secondary: `#f5823a` (orange)
- Success: `#4caf50`
- Danger: `#d32f2f`
- Text: `#333`
- Background: `#f9f9f9`

See `PortalFrontEnd/src/styles/variables.css` for complete CSS variable definitions.

---

## Current Project Structure

```
PortalFrontEnd/src/
├── api/
│   ├── client.js           # Fetch HTTP client wrapper
│   ├── auth.js             # Auth endpoints
│   ├── student.js          # Student API calls
│   └── teacher.js          # Teacher API calls
├── store/
│   └── authStore.js        # Zustand auth store (login, logout, tokens)
├── hooks/
│   └── useAuth.js          # Hook to access auth state
├── pages/
│   └── Login.jsx           # ✅ COMPLETE - Login form
├── components/
│   ├── Layout/
│   │   ├── ProtectedRoute.jsx    # ✅ COMPLETE - Route guard
│   │   ├── Navbar.jsx            # TODO: Build navigation bar
│   │   ├── Sidebar.jsx           # TODO: Build collapsible sidebar
│   │   └── Layout.jsx            # TODO: Main layout wrapper
│   ├── Student/
│   │   ├── StudentDashboard.jsx  # TODO: Main student dashboard
│   │   ├── GradeCard.jsx         # TODO: Grade display component
│   │   ├── AttendanceWidget.jsx  # TODO: Attendance summary
│   │   └── [more components]
│   ├── Teacher/
│   │   ├── TeacherDashboard.jsx  # TODO: Main teacher dashboard
│   │   ├── ClassList.jsx         # TODO: List of assigned classes
│   │   ├── StudentRoster.jsx     # TODO: Roster for a class
│   │   ├── GradeEntry.jsx        # TODO: Grade entry form
│   │   └── [more components]
│   └── Common/
│       ├── Button.jsx            # TODO: Reusable button
│       ├── Modal.jsx             # TODO: Modal dialog
│       ├── Loading.jsx           # TODO: Loading spinner
│       └── [more shared]
├── styles/
│   └── variables.css       # ✅ COMPLETE - Global CSS vars
├── App.jsx                 # ✅ COMPLETE - Router setup
├── App.css                 # ✅ COMPLETE - Global reset styles
└── main.jsx
```

---

## Pages to Build (Priority Order)

### 1. **Layout Components** (Foundation - build first)

#### 1.1 Navbar.jsx + Navbar.css
- Fixed/sticky header across all pages
- Left: School logo/name
- Right: User name → Profile link
- Right: Logout button
- Show user role (Student / Teacher / Admin)
- Mobile: Hamburger button to toggle sidebar
- **Responsive:** Side-by-side on desktop, stacked on mobile

#### 1.2 Sidebar.jsx + Sidebar.css
- Left navigation panel
- Desktop: Always visible, 250px wide
- Mobile: Slide-out drawer (toggle with navbar hamburger)
- Navigation links based on user role:
  - **STUDENT:** Dashboard, Grades, Profile, Report Card, Settings
  - **TEACHER:** Dashboard, Classes, Marks, Attendance, Remarks, Settings
  - **ADMIN:** Dashboard, Users, Academic Setup, Promotions, Settings
- Active link highlighting
- Collapsible groups (optional)

#### 1.3 Layout.jsx
- Wrapper component: Navbar + Sidebar + main content area
- Accept children (page content)
- Show/hide sidebar on mobile
- Responsive grid: sidebar side-by-side with content on desktop

---

### 2. **Student Pages** (High Priority - more users)

#### 2.1 StudentDashboard.jsx + StudentDashboard.css
**API Call:** `GET /api/student/dashboard/`

**Display:**
- Welcome greeting: "Hello, [Student Name]"
- Current form/class (e.g., "Form 1A")
- Form teacher name
- Quick stats cards (horizontal row):
  - Average grade (large number, green if >70)
  - Attendance % (large number, green if >80)
  - Subjects completed (e.g., "6 of 8")
  - Pending remarks (count)
- Recent grades table (last 5 subjects):
  - Subject name | CA | Exam | Final | Grade
  - Sortable by grade or subject
- Attendance summary (bar chart or percent)
- Current term remark (if available)
- Action buttons:
  - "View All Grades" → StudentGrades page
  - "Download Report Card" → link
  - "My Profile" → StudentProfile page

---

#### 2.2 StudentGrades.jsx + StudentGrades.css
**API Call:** `GET /api/student/grades/?term_id={optional}`

**Display:**
- Term selector dropdown (academic year + term)
- Full grades table/list:
  - Subject | Teacher | CA | Exam | Final Score | Grade | Status
- Filter options:
  - By subject name (search)
  - By grade (A1, A2, B1, etc.)
- Sorting: by subject, by grade (desc), by score (desc)
- Empty state if no grades
- Print button (generate PDF)
- Navigation: "← Back to Dashboard"

---

#### 2.3 StudentProfile.jsx + StudentProfile.css
**API Call:** `GET /api/student/profile/`

**Display:**
- Student photo (placeholder if not available)
- Basic info (read-only):
  - Student ID, Full name, Date of birth
  - Current form, School form, Enrollment date
- Enrollment history:
  - Table: Academic Year | Form | Enrollment Date
- Form teacher contact info:
  - Name, Email, Phone (if available)
- Settings section:
  - Change password button → ChangePassword modal
  - Email preferences

---

#### 2.4 StudentReportCard.jsx + StudentReportCard.css
**API Call:** `GET /api/student/report-card/?year_id={id}&term_id={id}`

**Display:**
- Year/term selector dropdowns
- Report card (printable format):
  - Student name, ID, form, date printed
  - All grades for selected term in table
  - Attendance summary
  - Term remarks
  - Form teacher signature (space for physical signature)
- Print button (format for A4 paper)
- Download PDF button

---

### 3. **Teacher Pages** (Medium Priority)

#### 3.1 TeacherDashboard.jsx + TeacherDashboard.css
**API Call:** `GET /api/teacher/dashboard/`

**Display:**
- Welcome: "Hello, [Teacher Name]"
- Quick stats cards:
  - Classes assigned (count)
  - Grades to enter (count, red if > 0)
  - Attendance sessions pending (count)
  - Students managed (total across all classes)
- Active term info
- My Classes section:
  - Grid/list of class cards (Form 1A, Form 1B, etc.)
  - Each card shows: Form + capacity + pending work
  - Click to see class roster
- Pending work list:
  - "5 grades to enter in Form 1A - Mathematics"
  - "Attendance for 3 sessions not marked"
  - "Remarks pending for Form 2A"
- Quick actions:
  - "Enter Marks" button
  - "Mark Attendance" button
  - "Add Remarks" button

---

#### 3.2 TeacherClasses.jsx + TeacherClasses.css
**API Call:** `GET /api/teacher/classes/`

**Display:**
- List of all assigned classes
- For each class show:
  - Form and name (e.g., "Form 1A")
  - Total students enrolled
  - Role: "Form Teacher" or "Subject Teacher"
  - Subjects taught in this class
- Click on class → StudentRoster page
- Filters: by form, by role

---

#### 3.3 StudentRoster.jsx + StudentRoster.css
**API Call:** `GET /api/teacher/class/{id}/students/`

**Display:**
- Class name and total students
- Student table:
  - Student ID | Name | Enrollment ID
  - Sortable by name or ID
- Search by name/ID
- Paginate (50 per page)
- Actions per student (future):
  - View profile
  - Enter marks
  - View attendance

---

#### 3.4 GradeEntry.jsx + GradeEntry.css
**API Call:** `GET /api/teacher/marks/` then `POST /api/teacher/marks/`

**Display:**
- Subject + Class selector
- Student grades table (editable):
  - Student Name | CA | Exam | Final (read-only) | Grade (read-only)
  - CA and Exam are text input fields
  - Final calculated automatically (CA + Exam)
  - Grade assigned automatically
  - Highlight if invalid (CA > 30 or Exam > 100)
- Validation:
  - CA must be 0-30
  - Exam must be 0-100
  - Final calculated (CA + Exam)
  - Grade generated (A1 > 88, A2 80-87, etc.)
- Save button → `POST /api/teacher/marks/`
- Success message: "Marks saved! [count] grades updated"
- Error handling: Show which rows failed
- Dry run / Preview mode (optional)

---

#### 3.5 AttendanceMarking.jsx + AttendanceMarking.css
**API Call:** `POST /api/teacher/attendance/`

**Display:**
- Class + attendance date selectors
- Student checklist:
  - Checkbox per student (Present / Absent)
  - Quick buttons: "Mark All Present" / "Clear All"
  - Student names in alphabetical order
- Summary at bottom: "32 present, 3 absent out of 35"
- Save button → `POST /api/teacher/attendance/`
- Success message: "Attendance recorded for [date]"

---

### 4. **Shared/Common Components**

#### 4.1 Button.jsx + Button.css
Props: `variant` ('primary' | 'secondary' | 'danger' | 'success'), `size` ('sm' | 'md' | 'lg'), `disabled`, `onClick`, `children`

Example usage:
```jsx
<Button variant="primary" onClick={handleSave}>Save Marks</Button>
<Button variant="danger" size="sm">Delete</Button>
```

#### 4.2 Modal.jsx + Modal.css
Props: `isOpen`, `title`, `children`, `onClose`, `footer` (for action buttons)

Example:
```jsx
<Modal isOpen={showConfirm} title="Confirm" onClose={closeModal}>
  <p>Are you sure?</p>
  <Modal.Footer>
    <Button onClick={closeModal}>Cancel</Button>
    <Button variant="primary" onClick={handleConfirm}>Yes</Button>
  </Modal.Footer>
</Modal>
```

#### 4.3 Loading.jsx + Loading.css
- Spinner component (show while API loading)
- Usage: `{ isLoading && <Loading /> }`

#### 4.4 Table.jsx + Table.css
For consistent table styling across pages

---

## How to Use the API

### Authentication (Already Handled)
All API calls automatically include the `Authorization: Bearer {token}` header via `api/client.js`.

### Example: Fetch Student Grades
```jsx
import { studentGetGrades } from '../../api/student'
import { useAuth } from '../../hooks/useAuth'

export default function StudentGrades() {
  const { isAuthenticated } = useAuth()
  const [grades, setGrades] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!isAuthenticated) return

    studentGetGrades()
      .then(data => setGrades(data))
      .catch(err => setError(err.message))
      .finally(() => setIsLoading(false))
  }, [isAuthenticated])

  if (isLoading) return <Loading />
  if (error) return <div className="error-message">{error}</div>
  if (!grades) return null

  return (
    <div className="student-grades">
      <h1>My Grades</h1>
      <table>
        <thead>
          <tr>
            <th>Subject</th>
            <th>CA</th>
            <th>Exam</th>
            <th>Grade</th>
          </tr>
        </thead>
        <tbody>
          {grades.grades.map(g => (
            <tr key={g.id}>
              <td>{g.subject}</td>
              <td>{g.ca_total}</td>
              <td>{g.exam_score}</td>
              <td>{g.grade}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
```

### API Endpoints Available

**Student:**
- `GET /api/student/dashboard/` → Dashboard summary
- `GET /api/student/grades/?term_id={id}` → Full grade report
- `GET /api/student/profile/` → Profile + enrollment
- `GET /api/student/report-card/?year_id={id}&term_id={id}` → Report card

**Teacher:**
- `GET /api/teacher/dashboard/` → Teacher dashboard
- `GET /api/teacher/classes/?term_id={id}` → Assigned classes
- `GET /api/teacher/class/{id}/students/` → Class roster
- `GET /api/teacher/marks/` → Grades to enter
- `POST /api/teacher/marks/` → Save grades
- `POST /api/teacher/attendance/` → Mark attendance
- `POST /api/teacher/remarks/` → Add remarks

See `Website_Portal/API_SPEC.md` for full endpoint documentation.

---

## Styling Guidelines

### Use CSS Variables
```css
/* Good */
.card {
  background: var(--color-background-light);
  color: var(--color-text);
  padding: var(--spacing-lg);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
}

/* Bad */
.card {
  background: white;
  color: #333;
  padding: 24px;
}
```

### Responsive Design Pattern
```css
/* Mobile-first */
.sidebar {
  width: 100%;
}

/* Tablet + Desktop */
@media (min-width: 768px) {
  .sidebar {
    width: 250px;
    position: fixed;
  }
}
```

### Naming Convention
- Classes: kebab-case (`.student-dashboard`, `.grade-card`)
- Components: PascalCase (`StudentDashboard.jsx`)
- Files: PascalCase for React components, kebab-case for CSS

---

## Error Handling

Wrap API calls in try-catch:
```jsx
try {
  const data = await studentGetDashboard()
  setDashboard(data)
} catch (error) {
  if (error.status === 401) {
    // Token expired - user redirected to login automatically
  } else if (error.status === 403) {
    setError('You do not have permission to access this data')
  } else {
    setError(error.message)
  }
}
```

---

## Testing Checklist

Before considering a page complete:
- [ ] Page loads without errors
- [ ] API data displays correctly
- [ ] Empty state handled (no data)
- [ ] Error message shown on API failure
- [ ] Loading state shown while fetching
- [ ] Responsive on mobile (width < 768px)
- [ ] Responsive on tablet (768px - 1024px)
- [ ] Responsive on desktop (width > 1024px)
- [ ] Keyboard navigation works
- [ ] Form validation works (if applicable)

---

## File Locations

All files are in `PortalFrontEnd/src/`. When creating a new page or component, create both `.jsx` and `.css` files:

```
PortalFrontEnd/src/
├── pages/
│   ├── StudentGrades.jsx
│   └── StudentGrades.css
├── components/
│   └── Student/
│       ├── GradeCard.jsx
│       └── GradeCard.css
```

---

## Getting Started

1. Clone/pull the latest code
2. Navigate: `cd PortalFrontEnd`
3. Install deps: `npm install`
4. Start dev server: `npm run dev`
5. Open: http://localhost:5173
6. Login with test credentials (provided separately)

---

## Questions or Blockers?

- API spec: `Website_Portal/API_SPEC.md`
- Auth store: `src/store/authStore.js`
- Existing components: `src/components/Layout/ProtectedRoute.jsx`, `src/pages/Login.jsx`
- CSS variables: `src/styles/variables.css`

---

**Status:** Phase 2 Frontend Shell Complete  
**Next Steps:** Build pages in priority order above  
**Timeline:** 4-8 weeks depending on parallelization
