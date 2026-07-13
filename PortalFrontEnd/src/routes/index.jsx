import React, { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
import { PATHS } from './paths';

// Core Layout Wrappers (Not Lazy Loaded to prevent layout shifting)
import ProtectedRoute from '../components/Layout/ProtectedRoute';
import Layout from '../components/Layout/Layout';
import SetupGuard from '../components/Layout/SetupGuard';

// Global Fallback Loader
const FallbackLoader = () => (
    <div className="u-flex u-h-screen u-items-center u-justify-center u-bg-slate-900">
        <div className="u-animate-spin u-rounded-full u-h-12 u-w-12 u-border-b-2 u-border-cyan-500"></div>
    </div>
);

// -------------------------------------------------------------
// LAZY-LOADED ROUTE NODES (Split Bundles!)
// -------------------------------------------------------------
const Login = lazy(() => import('../pages/Auth/Login'));
const Dashboard = lazy(() => import('../pages/Common/Dashboard'));
const FAQPage = lazy(() => import('../pages/Common/FAQPage'));
const NotFound = lazy(() => import('../pages/Common/NotFound')); // Ensure this exists
const PrivacyPolicy = lazy(() => import('../pages/Marketing/PrivacyPolicy'));

// Student Pages
const StudentDashboard = lazy(() => import('../pages/Student/StudentDashboard'));
const StudentSubjects = lazy(() => import('../pages/Student/StudentSubjects'));
const StudentGrades = lazy(() => import('../pages/Student/StudentGrades'));
const StudentResults = lazy(() => import('../pages/Student/StudentResults'));
const StudentAttendance = lazy(() => import('../pages/Student/StudentAttendance'));
const StudentRemarks = lazy(() => import('../pages/Student/StudentRemarks'));
const StudentProfile = lazy(() => import('../pages/Student/StudentProfile'));
const StudentFinance = lazy(() => import('../pages/Student/StudentFinance'));
const StudentReportCard = lazy(() => import('../pages/Student/StudentReportCard'));

// Teacher Pages
const TeacherDashboard = lazy(() => import('../pages/Teacher/TeacherDashboard'));
const TeacherAssignments = lazy(() => import('../pages/Teacher/TeacherAssignments'));
const TeacherGradeEntry = lazy(() => import('../pages/Teacher/TeacherGradeEntry'));
const AttendanceRegister = lazy(() => import('../pages/Teacher/AttendanceRegister'));
const TeacherRemarks = lazy(() => import('../pages/Teacher/TeacherRemarks'));
const TeacherProfile = lazy(() => import('../pages/Teacher/TeacherProfile'));
const TeacherAuditLog = lazy(() => import('../pages/Teacher/TeacherAuditLog'));
const TeacherClassOverview = lazy(() => import('../pages/Teacher/TeacherClassOverview'));
const TeacherAssignmentAnalytics = lazy(() => import('../pages/Teacher/TeacherAssignmentAnalytics'));
const TeacherMockExamManager = lazy(() => import('../pages/Teacher/TeacherMockExamManager'));
const VPDashboard = lazy(() => import('../pages/Teacher/VPDashboard'));
const VPAdmissions = lazy(() => import('../pages/Teacher/VPAdmissions'));
const VPGradingOverview = lazy(() => import('../pages/Teacher/VPGradingOverview'));
const VPAssignmentDeficitMonitor = lazy(() => import('../pages/Teacher/VPAssignmentDeficitMonitor'));

// Admin Pages
const AdminDashboard = lazy(() => import('../pages/Admin/AdminDashboard'));
const SetupWizardPage = lazy(() => import('../pages/Admin/SetupWizardPage'));
const AdminGradingSettings = lazy(() => import('../pages/Admin/AdminGradingSettings'));
const AdminFinance = lazy(() => import('../pages/Admin/AdminFinance'));
const FinanceRollover = lazy(() => import('../pages/Admin/FinanceRollover'));
const EndCycleDashboard = lazy(() => import('../pages/Admin/EndCycleDashboard'));
const PeopleManager = lazy(() => import('../pages/Admin/PeopleManager'));
const AdminRoles = lazy(() => import('../pages/Admin/AdminRoles'));
const AdminPermissions = lazy(() => import('../pages/Admin/AdminPermissions'));
const AcademicsManager = lazy(() => import('../pages/Admin/AcademicsManager'));
const AssignmentManager = lazy(() => import('../pages/Admin/AssignmentManager'));
const AdminEnrollments = lazy(() => import('../pages/Admin/AdminEnrollments'));
const AdminProfile = lazy(() => import('../pages/Admin/AdminProfile'));
const DisputeSettlement = lazy(() => import('../pages/Admin/DisputeSettlement'));
const ResultsClearance = lazy(() => import('../pages/Admin/ResultsClearance'));
const DisciplinaryManager = lazy(() => import('../pages/Admin/DisciplinaryManager'));
const MockExamManager = lazy(() => import('../pages/Admin/MockExamManager'));
const AdminArchives = lazy(() => import('../pages/Admin/AdminArchives'));
const AcademicCrudHub = lazy(() => import('../pages/Admin/AcademicCrudHub'));

// Helper Wrapper for Suspense Injection
const SuspenseWrapper = ({ children }) => (
    <Suspense fallback={<FallbackLoader />}>
        {children}
    </Suspense>
);

// -------------------------------------------------------------
// CENTRAL ROUTER DOM
// -------------------------------------------------------------
// Detect if we are running on the Vite Dev Server (usually port 5173)
// In that case, we need to strip the '/static' prefix from the URL for React Router
const isViteDev = window.location.port === '5173';
const routerBasename = isViteDev ? '/static' : '/';

export const router = createBrowserRouter([
    // Public / Fallback
    { path: "/", element: <Navigate to={PATHS.COMMON.DASHBOARD} replace /> },
    { path: PATHS.AUTH.LOGIN, element: <SuspenseWrapper><Login /></SuspenseWrapper> },
    { path: "/privacy", element: <SuspenseWrapper><PrivacyPolicy /></SuspenseWrapper> },
    
    // Admin Setup Wizard (Secured but bypasses layout/guard)
    {
        path: PATHS.ADMIN.SETUP_WIZARD,
        element: (
            <ProtectedRoute requiredRole="ADMIN">
                <SuspenseWrapper>
                    <SetupWizardPage />
                </SuspenseWrapper>
            </ProtectedRoute>
        )
    },

    // Protected Hub (All standard pages inside Layout)
    {
        element: (
            <ProtectedRoute>
                <Layout />
            </ProtectedRoute>
        ),
        children: [
            // Common
            { path: PATHS.COMMON.DASHBOARD, element: <SuspenseWrapper><Dashboard /></SuspenseWrapper> },
            { path: PATHS.COMMON.FAQ, element: <SuspenseWrapper><FAQPage /></SuspenseWrapper> },

            // Student Routing Domain
            {
                element: <ProtectedRoute requiredRole="STUDENT"><Outlet /></ProtectedRoute>,
                children: [
                    { path: PATHS.STUDENT.DASHBOARD, element: <SuspenseWrapper><StudentDashboard /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.SUBJECTS, element: <SuspenseWrapper><StudentSubjects /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.GRADES, element: <SuspenseWrapper><StudentGrades /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.RESULTS, element: <SuspenseWrapper><StudentResults /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.ATTENDANCE, element: <SuspenseWrapper><StudentAttendance /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.REMARKS, element: <SuspenseWrapper><StudentRemarks /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.PROFILE, element: <SuspenseWrapper><StudentProfile /></SuspenseWrapper> },
                    /* Ghosted for now: Student Finance
                    { path: PATHS.STUDENT.FINANCE, element: <SuspenseWrapper><StudentFinance /></SuspenseWrapper> },
                    */
                    { path: PATHS.STUDENT.REPORT_CARD_ACTIVE, element: <SuspenseWrapper><StudentReportCard /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.REPORT_CARD(), element: <SuspenseWrapper><StudentReportCard /></SuspenseWrapper> }, // Dynamic Param
                ]
            },

            // Teacher Routing Domain
            {
                element: <ProtectedRoute requiredRole="TEACHER"><Outlet /></ProtectedRoute>,
                children: [
                    { path: PATHS.TEACHER.DASHBOARD, element: <SuspenseWrapper><TeacherDashboard /></SuspenseWrapper> },
                    { path: PATHS.TEACHER.ASSIGNMENTS, element: <SuspenseWrapper><TeacherAssignments /></SuspenseWrapper> },
                    { path: PATHS.TEACHER.GRADES(), element: <SuspenseWrapper><TeacherGradeEntry /></SuspenseWrapper> },
                    { path: PATHS.TEACHER.GRADES_FORM(), element: <SuspenseWrapper><TeacherGradeEntry /></SuspenseWrapper> },
                    { path: PATHS.TEACHER.ATTENDANCE(), element: <SuspenseWrapper><AttendanceRegister /></SuspenseWrapper> },
                    { path: PATHS.TEACHER.REMARKS(), element: <SuspenseWrapper><TeacherRemarks /></SuspenseWrapper> },
                    { path: PATHS.TEACHER.CLASS_OVERVIEW(), element: <SuspenseWrapper><TeacherClassOverview /></SuspenseWrapper> },
                    { path: PATHS.TEACHER.ANALYTICS(), element: <SuspenseWrapper><TeacherAssignmentAnalytics /></SuspenseWrapper> },
                    { path: PATHS.TEACHER.PROFILE, element: <SuspenseWrapper><TeacherProfile /></SuspenseWrapper> },
                    { path: PATHS.TEACHER.AUDIT_LOG, element: <SuspenseWrapper><TeacherAuditLog /></SuspenseWrapper> },
                    { path: PATHS.TEACHER.VP_DASHBOARD, element: <SuspenseWrapper><VPDashboard /></SuspenseWrapper> },
                    { path: PATHS.TEACHER.VP_ADMISSIONS, element: <SuspenseWrapper><VPAdmissions /></SuspenseWrapper> },
                    { path: PATHS.TEACHER.VP_GRADING, element: <SuspenseWrapper><VPGradingOverview /></SuspenseWrapper> },
                    { path: PATHS.TEACHER.VP_ASSIGNMENT_DEFICITS, element: <SuspenseWrapper><VPAssignmentDeficitMonitor /></SuspenseWrapper> },
                    { path: PATHS.TEACHER.MOCK_EXAMS, element: <SuspenseWrapper><TeacherMockExamManager /></SuspenseWrapper> },
                ]
            },

            // Admin Routing Domain (Deeply Guarded)
            {
                element: (
                    <ProtectedRoute requiredRole="ADMIN">
                        <SetupGuard />
                    </ProtectedRoute>
                ), // Intercepts Admin pages natively inside Layout
                children: [
                    { path: PATHS.ADMIN.DASHBOARD, element: <SuspenseWrapper><AdminDashboard /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.GRADING_SETTINGS, element: <SuspenseWrapper><AdminGradingSettings /></SuspenseWrapper> },
                    /* Ghosted for now: Admin Finance
                    { path: PATHS.ADMIN.FINANCE, element: <SuspenseWrapper><AdminFinance /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.FINANCE_ROLLOVER, element: <SuspenseWrapper><FinanceRollover /></SuspenseWrapper> },
                    */
                    { path: PATHS.ADMIN.END_CYCLE, element: <SuspenseWrapper><EndCycleDashboard /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.PEOPLE, element: <SuspenseWrapper><PeopleManager /></SuspenseWrapper> },
                    /* Ghosted for now: Roles & Permissions
                    { path: PATHS.ADMIN.ROLES, element: <SuspenseWrapper><AdminRoles /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.PERMISSIONS, element: <SuspenseWrapper><AdminPermissions /></SuspenseWrapper> },
                    */
                    { path: PATHS.ADMIN.ACADEMICS, element: <SuspenseWrapper><AcademicsManager /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.ASSIGNMENTS, element: <SuspenseWrapper><AssignmentManager /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.ENROLLMENTS, element: <SuspenseWrapper><AdminEnrollments /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.PROFILE, element: <SuspenseWrapper><AdminProfile /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.DISPUTES, element: <SuspenseWrapper><DisputeSettlement /></SuspenseWrapper> },
                    /* Ghosted for now: Results Clearance & Disciplinary
                    { path: PATHS.ADMIN.RESULTS_CLEARANCE, element: <SuspenseWrapper><ResultsClearance /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.DISCIPLINARY, element: <SuspenseWrapper><DisciplinaryManager /></SuspenseWrapper> },
                    */
                    { path: PATHS.ADMIN.MOCK_EXAMS, element: <SuspenseWrapper><MockExamManager /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.ACADEMIC_CRUD, element: <SuspenseWrapper><AcademicCrudHub /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.ARCHIVES_BASE, element: <SuspenseWrapper><AdminArchives /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.ARCHIVES_YEAR(), element: <SuspenseWrapper><AdminArchives /></SuspenseWrapper> },
                    { path: "/admin", element: <Navigate to={PATHS.ADMIN.DASHBOARD} replace /> }
                ]
            }
        ]
    },

    // 404 Catch-All
    {
        path: "*",
        element: (
            <SuspenseWrapper>
                <NotFound />
            </SuspenseWrapper>
        )
    }
], {
    basename: routerBasename
});
