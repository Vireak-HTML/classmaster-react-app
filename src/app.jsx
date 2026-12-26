import { QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { MdErrorOutline, MdSearchOff } from 'react-icons/md'
import {
  createHashRouter,
  Navigate,
  Outlet,
  ScrollRestoration,
  useLocation,
  useNavigation,
  useSearchParams,
} from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { activity, ApiError } from '@/api/client'
import { queries } from '@/api/queries'
import { isTeacher, restore, signOut, usesPortal, useSession } from '@/api/session'
import {
  CheckEmail,
  ForgotPassword,
  homeOf,
  PublicTerms,
  ResetPassword,
  SignIn,
  SignUp,
  TwoStepSetup,
} from '@/auth/pages'
import { canOpen } from '@/lib/portal'
import { EmptyNote, Logo } from '@/ui/basics'
import { Button, ButtonLink, Spinner } from '@/ui/button'
import { dismissQuestions, Questions } from '@/ui/dialog'
import { LoadFailed, SlowNote } from '@/ui/states'
import { Toasts } from '@/ui/toast'

/** What every page has around it. */
function Frame() {
  const { pathname } = useLocation()
  const opened = useRef(pathname)
  // A new page starts at its content for the keyboard and for screen readers.
  useEffect(() => {
    if (opened.current === pathname) return
    opened.current = pathname
    dismissQuestions()
    const main = document.getElementById('main')
    if (main && !main.contains(document.activeElement)) main.focus({ preventScroll: true })
  }, [pathname])
  return (
    <>
      <ProgressLine />
      <Outlet />
      <ScrollRestoration />
      <Toasts />
      <Questions />
    </>
  )
}

/** A thin line at the top while the app waits for the server. Quick answers do not show it. */
function ProgressLine() {
  const waiting = useSyncExternalStore(activity.subscribe, activity.get)
  const opening = useNavigation().state === 'loading'
  return waiting || opening ? <LateLine /> : null
}
function LateLine() {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 300)
    return () => clearTimeout(timer)
  }, [])
  return (
    visible && (
      <div aria-hidden className="fixed inset-x-0 top-0 z-60 h-0.75 overflow-hidden bg-line">
        <div className="h-full w-2/5 animate-[slide-along_1.4s_ease-in-out_infinite] bg-primary" />
      </div>
    )
  )
}

const Center = ({ children }) => (
  <main id="main" className="grid min-h-dvh place-items-center p-6">
    <div className="flex max-w-md flex-col items-center gap-6 text-center">
      <Logo />
      {children}
    </div>
  </main>
)

/** While the saved session is looked up, or when that didn't work. */
function Start() {
  const { problem } = useSession()
  return (
    <Center>
      {problem ? (
        <LoadFailed
          error={new ApiError(0, problem)}
          onRetry={() => void restore()}
          other={
            <Button kind="soft" onClick={() => void signOut()}>
              Sign out
            </Button>
          }
        />
      ) : (
        <>
          <span role="status" aria-label="Loading" className="text-primary-text">
            <Spinner className="size-7" />
          </span>
          <SlowNote />
        </>
      )}
    </Center>
  )
}

// ── Who may see what ─────────────────────────────────────────────────────────

/** "/director", "/teacher" or "/student": where every page of someone starts. */
const sideOf = (user) => (usesPortal(user) ? '/director' : isTeacher(user) ? '/teacher' : '/student')

/** The sign-in pages. Someone who is signed in continues to the page they came for. */
function SignedOut() {
  const { status, user } = useSession()
  const [params] = useSearchParams()
  if (status === 'starting') return <Start />
  if (status === 'out') return <Outlet />
  // Only pages of their own side, never an address from elsewhere.
  const next = params.get('next') ?? ''
  return <Navigate replace to={next.startsWith(`${sideOf(user)}/`) ? next : homeOf(user)} />
}

/** The pages of one role. Anyone else goes to their own start page. */
function SignedIn({ side }) {
  const { status, user, left } = useSession()
  const { pathname, search } = useLocation()
  if (status === 'starting') return <Start />
  if (status === 'out')
    return <Navigate replace to={left || !side ? '/signin' : `/signin?next=${encodeURIComponent(pathname + search)}`} />
  const setup = '/two-step-setup'
  if (user?.two_factor_setup_required && pathname !== setup) return <Navigate replace to={setup} />
  const allowed = !side
    ? pathname !== setup || usesPortal(user)
    : side === sideOf(user) && (side !== '/director' || canOpen(user, pathname))
  if (!allowed || pathname === '/') return <Navigate replace to={homeOf(user)} />
  return <Outlet />
}

const Missing = () => (
  <>
    <title>Page not found · ClassMaster</title>
    <EmptyNote
      icon={MdSearchOff}
      title="This page does not exist"
      action={<ButtonLink to="/">Go to the start page</ButtonLink>}
    >
      The link may be old, or the address has a mistake in it.
    </EmptyNote>
  </>
)

/** Shown in place of a page that broke, or that could not be downloaded after an update. */
const Broken = () => (
  <EmptyNote
    icon={MdErrorOutline}
    title="Something went wrong"
    action={<Button onClick={() => window.location.reload()}>Reload</Button>}
  >
    Reload the page to continue. What you saved is safe.
  </EmptyNote>
)

// ── Addresses ────────────────────────────────────────────────────────────────

/** Both sides are downloaded when they are first opened, so nobody downloads the other one. */
const schoolSide = () => import('@/school')
const portalSide = () => import('@/portal')

const pagesOf = (load, paths) =>
  Object.entries(paths).map(([path, name]) => ({ path, lazy: async () => ({ Component: (await load())[name] }) }))

const side = (path, load, shell, children) => ({
  path,
  element: <SignedIn side={`/${path}`} />,
  children: [
    {
      lazy: async () => ({ Component: (await load())[shell] }),
      children: [
        {
          ErrorBoundary: Broken,
          children: [
            { index: true, element: <Navigate replace to="/" /> },
            ...children,
            { path: '*', element: <Missing /> },
          ],
        },
      ],
    },
  ],
})

/** What teachers and students have in common. */
const shared = [
  ...pagesOf(schoolSide, {
    classes: 'MyClasses',
    'classes/:classId': 'ClassOverview',
    'classes/:classId/grades': 'Grades',
    'classes/:classId/materials': 'Materials',
    'classes/:classId/assignments': 'Assignments',
    'assignments/:assignmentId': 'AssignmentPage',
    calendar: 'Calendar',
    'calendar/new': 'NewEvent',
    'announcements/:announcementId': 'Announcement',
    notifications: 'Notifications',
    account: 'Account',
    'account/profile': 'EditProfile',
    settings: 'Settings',
    'settings/appearance': 'Appearance',
    'settings/password': 'ChangePassword',
    'settings/terms': 'Terms',
    help: 'Help',
    'help/contact': 'ContactSupport',
    'help/:articleId': 'HelpArticle',
  }),
  {
    path: 'inbox',
    lazy: async () => ({ Component: (await schoolSide()).Inbox }),
    children: pagesOf(schoolSide, {
      new: 'NewMessage',
      'person/:personId': 'Chat',
      'class/:classId': 'Chat',
      ':conversationId': 'Chat',
    }),
  },
]

const teacher = pagesOf(schoolSide, {
  'classes/new': 'NewClass',
  'classes/:classId/edit': 'EditClass',
  'classes/:classId/settings': 'ClassSettings',
  'classes/:classId/students': 'StudentDirectory',
  'classes/:classId/students/add': 'AddStudents',
  'classes/:classId/students/:studentId': 'StudentDetail',
  'classes/:classId/attendance': 'Attendance',
  'classes/:classId/assignments/new': 'NewAssignment',
  'classes/:classId/assignments/:assignmentId/edit': 'EditAssignment',
  'classes/:classId/materials/new': 'NewMaterial',
  'classes/:classId/materials/:materialId/edit': 'EditMaterial',
})
const student = pagesOf(schoolSide, { 'classes/:classId/classmates': 'Classmates' })

const director = pagesOf(portalSide, {
  dashboard: 'Dashboard',
  search: 'Search',
  branches: 'Branches',
  'branches/add': 'NewBranch',
  'branches/:branchId': 'BranchOverview',
  'branches/:branchId/teachers': 'BranchTeachers',
  'branches/:branchId/students': 'BranchStudents',
  'branches/:branchId/finance': 'BranchFinance',
  'branches/:branchId/permissions': 'BranchPermissions',
  approvals: 'Approvals',
  'approvals/:approvalId/staff': 'HireStaff',
  'approvals/:approvalId/class': 'RequestedClass',
  staff: 'Staff',
  'staff/add': 'NewStaff',
  'staff/:staffId': 'StaffMember',
  'staff/:staffId/edit': 'EditStaff',
  students: 'Students',
  'students/add': 'NewStudent',
  'students/:studentId': 'Student',
  'students/:studentId/edit': 'EditStudent',
  academics: 'Academics',
  'academics/classes/add': 'AddClass',
  finance: 'Finance',
  'finance/invoices': 'Invoices',
  'finance/invoices/add': 'NewInvoice',
  'finance/invoices/:invoiceId': 'Invoice',
  'finance/expenses': 'Expenses',
  reports: 'Reports',
  'reports/:reportId': 'Report',
  announcements: 'Announcements',
  'announcements/:announcementId': 'Announcement',
  'roles-permissions': 'Permissions',
  settings: 'SchoolProfile',
  'settings/academic-year': 'AcademicYear',
  'settings/grading': 'Grading',
  'settings/notifications': 'NotificationSettings',
  'settings/security': 'Security',
})

/**
 * Addresses come after a "#", as in "/#/reset-password". The emails of the API link to them that way,
 * and any static host can serve the app without rules for its paths.
 */
const router = createHashRouter([
  {
    element: <Frame />,
    HydrateFallback: Center,
    ErrorBoundary: () => (
      <Center>
        <Broken />
      </Center>
    ),
    children: [
      {
        element: <SignedOut />,
        children: [
          { path: 'signin', element: <SignIn /> },
          { path: 'signup', element: <SignUp /> },
        ],
      },
      // These also work for someone who is still signed in, such as a link from an email.
      { path: 'forgot-password', element: <ForgotPassword /> },
      { path: 'check-email', element: <CheckEmail /> },
      { path: 'reset-password', element: <ResetPassword /> },
      { path: 'terms', element: <PublicTerms /> },
      {
        element: <SignedIn />,
        children: [
          { index: true, element: <Start /> },
          { path: 'two-step-setup', element: <TwoStepSetup /> },
        ],
      },
      side('director', portalSide, 'PortalShell', director),
      side('teacher', schoolSide, 'SchoolShell', [...shared, ...teacher]),
      side('student', schoolSide, 'SchoolShell', [...shared, ...student]),
      {
        path: '*',
        element: (
          <Center>
            <Missing />
          </Center>
        ),
      },
    ],
  },
])

export const App = () => (
  <QueryClientProvider client={queries}>
    <RouterProvider router={router} />
  </QueryClientProvider>
)
