import { useState } from 'react'
import { MdOutlineApartment, MdOutlineMenuBook, MdOutlineSchool } from 'react-icons/md'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { api, ApiError } from '@/api/client'
import {
  isTeacher,
  session,
  signIn,
  signInWithCode,
  signOut,
  signUp,
  updateUser,
  usesPortal,
  usesSchool,
  useSession,
} from '@/api/session'
import { checkEmail, checkNewPassword, need } from '@/lib/checks'
import { asMap, textOr } from '@/lib/json'
import { portalHome } from '@/lib/portal'
import { Logo, Note } from '@/ui/basics'
import { Button, ButtonLink } from '@/ui/button'
import { CopyBox } from '@/ui/copy-box'
import { Checkbox, TextField } from '@/ui/fields'
import { Form, FormProblem, SubmitButton, useAction, useForm } from '@/ui/form'
import { LegalText } from '@/ui/legal'

/** The first page of someone, which follows from their role. */
export const homeOf = (user) =>
  usesPortal(user) ? portalHome(user) : `${isTeacher(user) ? '/teacher' : '/student'}/classes`

const audiences = [
  [MdOutlineSchool, 'Students', 'Find your classes, keep up with assignments, and see your progress.'],
  [MdOutlineMenuBook, 'Teachers', 'Manage classes, take attendance, and follow student progress.'],
  [MdOutlineApartment, 'Directors and managers', 'See every branch, decide with confidence.'],
]

/** The frame of every page shown before signing in: the brand beside a card, or only the card on a phone. */
export function AuthPage({ title, message, children, wide }) {
  return (
    <div className="flex min-h-dvh">
      <title>{`${title} · ClassMaster`}</title>
      <aside className="sticky top-0 hidden h-dvh flex-1 flex-col justify-between overflow-y-auto bg-linear-135 from-[#0052cc] to-[#003a94] p-10 text-white lg:flex xl:p-14">
        <Logo light />
        <div className="max-w-xl py-10">
          <p className="text-4xl leading-tight font-bold text-balance xl:text-5xl">A place for every classroom.</p>
          <ul className="mt-10 space-y-6">
            {audiences.map(([Icon, name, text]) => (
              <li key={name} className="flex gap-4">
                <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/15">
                  <Icon className="size-6" />
                </span>
                <span>
                  <span className="block text-base font-semibold">{name}</span>
                  <span className="block text-white/90">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-white/90">One account. ClassMaster opens the side that is yours.</p>
      </aside>
      <main id="main" tabIndex={-1} className="grid min-w-0 flex-1 place-items-center p-5 outline-none">
        <div className={wide ? 'w-full max-w-2xl space-y-5' : 'w-full max-w-md space-y-5'}>
          <div className="text-center lg:hidden">
            <Logo />
          </div>
          <div className="card p-6 sm:p-7">
            <h1 className="text-2xl font-bold">{title}</h1>
            {message && <Note className="mt-1.5 text-muted">{message}</Note>}
            <div className="mt-5 space-y-4">{children}</div>
          </div>
        </div>
      </main>
    </div>
  )
}

const TextLink = ({ to, children }) => (
  <Link to={to} className="font-semibold text-primary-text underline-offset-2 hover:underline">
    {children}
  </Link>
)

// ── Signing in ───────────────────────────────────────────────────────────────

/** One page for everyone: the account decides which side of the app opens. */
export function SignIn() {
  const { notice } = useSession()
  const [challenge, setChallenge] = useState(null)
  const [expired, setExpired] = useState(null)
  const form = useForm(
    { email: '', password: '', remember: false },
    { email: need('Enter your email or student number.'), password: need('Enter your password.') },
  )
  const submit = form.submit(async (v) => {
    const next = await signIn(v.email.trim(), v.password, v.remember)
    setExpired(null)
    if (next) setChallenge(next)
  })

  if (challenge) {
    return (
      <EnterCode
        challenge={challenge}
        onBack={(reason) => {
          setChallenge(null)
          setExpired(reason ?? null)
        }}
      />
    )
  }
  return (
    <AuthPage title="Welcome back" message="Sign in to your classes or your school.">
      <Form form={form} onSubmit={submit} guard={false}>
        <TextField
          label="Email or student number"
          hint="you@school.edu"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          {...form.field('email')}
        />
        <TextField
          password
          label="Password"
          hint="Enter your password"
          autoComplete="current-password"
          {...form.field('password')}
        />
        <div className="flex flex-wrap items-start justify-between gap-3 text-detail">
          <Checkbox
            label="Keep me signed in"
            help="Teachers and students only. Not for shared computers."
            checked={form.values.remember}
            onChange={(remember) => form.set({ remember })}
          />
          <TextLink to="/forgot-password">Forgot password?</TextLink>
        </div>
        <FormProblem form={form} notice={expired ?? notice} />
        <SubmitButton form={form} wide>
          Sign in
        </SubmitButton>
      </Form>
      <div className="space-y-1 border-t border-divider pt-4 text-center text-detail text-muted">
        <p>
          New student? <TextLink to="/signup">Create your account</TextLink>
        </p>
        <p>Teachers and managers get their account from the school.</p>
      </div>
    </AuthPage>
  )
}

function EnterCode({ challenge, onBack }) {
  const form = useForm({ code: '' }, { code: need('Enter the code.') })
  const verify = form.submit(async ({ code }) => {
    try {
      await signInWithCode(challenge, code.trim())
    } catch (error) {
      form.set({ code: '' })
      if (error instanceof ApiError && error.status === 401) return onBack(error.message) // took too long
      throw error
    }
  })
  return (
    <AuthPage
      title="Enter your code"
      message="Open your authenticator app and enter the code for ClassMaster. Without your phone, use a backup code."
    >
      <Form form={form} onSubmit={verify} guard={false}>
        <TextField label="Code" hint="123 456" autoComplete="one-time-code" autoFocus {...form.field('code')} />
        <FormProblem form={form} />
        <SubmitButton form={form} wide>
          Continue
        </SubmitButton>
      </Form>
      <Button kind="text" wide disabled={form.busy} onClick={() => onBack()}>
        Back
      </Button>
    </AuthPage>
  )
}

const passwordHelp = 'At least 8 characters. A few unrelated words are easy to remember and hard to guess.'

/** Students create their own account, then join a class with its code. */
export function SignUp() {
  const form = useForm(
    { name: '', email: '', password: '', repeat: '' },
    {
      name: need('Enter your full name.'),
      email: need('Enter your email address.', checkEmail),
      password: checkNewPassword,
      repeat: (text, v) => (text === v.password ? undefined : 'The two passwords don’t match.'),
    },
  )
  const submit = form.submit((v) => signUp(v.name.trim(), v.email.trim(), v.password))
  return (
    <AuthPage title="Create your student account" message="Keep classes and coursework in one place.">
      <Form form={form} onSubmit={submit} guard={false}>
        <TextField label="Full name" hint="e.g. Morgan Fisher" autoComplete="name" autoFocus {...form.field('name')} />
        <TextField
          label="Email address"
          type="email"
          hint="you@school.edu"
          autoComplete="username"
          {...form.field('email')}
        />
        <TextField
          password
          label="Password"
          autoComplete="new-password"
          help={passwordHelp}
          {...form.field('password')}
        />
        <TextField password label="Confirm password" autoComplete="new-password" {...form.field('repeat')} />
        <Note>
          By creating an account you agree to the <TextLink to="/terms">Terms and Privacy Policy</TextLink>.
        </Note>
        <FormProblem form={form} />
        <SubmitButton form={form} wide>
          Create account
        </SubmitButton>
      </Form>
      <p className="border-t border-divider pt-4 text-center text-detail text-muted">
        Already have an account? <TextLink to="/signin">Sign in</TextLink>
      </p>
    </AuthPage>
  )
}

export function PublicTerms() {
  const navigate = useNavigate()
  return (
    <AuthPage wide title="Terms & Privacy">
      <LegalText />
      <Button kind="soft" onClick={() => navigate(-1)}>
        Back
      </Button>
    </AuthPage>
  )
}

// ── Forgotten passwords and invites ──────────────────────────────────────────

export function ForgotPassword() {
  const navigate = useNavigate()
  const form = useForm({ email: '' }, { email: need('Enter your email address.', checkEmail) })
  const submit = form.submit(async (v) => {
    const email = v.email.trim()
    await api.post('/auth/forgot-password', { email })
    return () => navigate('/check-email', { state: { email } })
  })
  return (
    <AuthPage title="Reset your password" message="Enter your email and we will send you a link to choose a new one.">
      <Form form={form} onSubmit={submit} guard={false}>
        <TextField
          label="Email address"
          type="email"
          hint="you@school.edu"
          autoComplete="username"
          autoFocus
          help="No email on your account? Ask your school office to help you."
          {...form.field('email')}
        />
        <FormProblem form={form} />
        <SubmitButton form={form} wide>
          Send reset link
        </SubmitButton>
      </Form>
      <ButtonLink kind="text" wide to="/signin">
        Back to sign in
      </ButtonLink>
    </AuthPage>
  )
}

export function CheckEmail() {
  const email = textOr(asMap(useLocation().state).email)
  const { busy, run } = useAction()
  return (
    <AuthPage
      title="Check your email"
      // Says "if", because the API does not reveal which addresses have an account.
      message={`If ${email || 'your email'} has an account, a reset link is on its way. It works for 60 minutes. Look in your spam folder too.`}
    >
      <ButtonLink wide to="/signin">
        Back to sign in
      </ButtonLink>
      {email && (
        <Button
          kind="text"
          wide
          busy={busy}
          onClick={() => void run(() => api.post('/auth/forgot-password', { email }), 'Reset link sent again.')}
        >
          Send the link again
        </Button>
      )}
    </AuthPage>
  )
}

/** Opened from an invite or a "forgot password" email, by people of every role. */
export function ResetPassword() {
  const [link] = useSearchParams()
  const token = link.get('token')
  const email = link.get('email')
  const invite = link.get('invite') === '1'
  const [saved, setSaved] = useState(null)
  const form = useForm(
    { password: '', repeat: '' },
    {
      password: checkNewPassword,
      repeat: (text, v) => (text === v.password ? undefined : 'The two passwords don’t match.'),
    },
  )
  const submit = form.submit(async (v) => {
    const answer = asMap(
      await api.post('/auth/reset-password', {
        token,
        email,
        password: v.password,
        password_confirmation: v.repeat,
        invite,
      }),
    )
    // Whoever was signed in here before should not stay signed in for the new person.
    if (session.get().user) await signOut()
    setSaved(answer)
  })

  if (saved) {
    const known = usesPortal(saved) || usesSchool(saved)
    return (
      <AuthPage
        title="Password saved"
        message={
          known
            ? `Sign in with ${textOr(saved.sign_in, 'your email')} and your new password.`
            : 'Your new password works from now on.'
        }
      >
        <ButtonLink wide to="/signin">
          Sign in
        </ButtonLink>
      </AuthPage>
    )
  }
  if (!token || !email) {
    return (
      <AuthPage title="This link is not complete" message="Open the link from the email again, or ask for a new one.">
        <ButtonLink wide to="/forgot-password">
          Send a new link
        </ButtonLink>
      </AuthPage>
    )
  }
  return (
    <AuthPage
      title={invite ? 'Welcome to ClassMaster' : 'Choose a new password'}
      message={invite ? 'Choose a password to start using your account.' : 'You will be signed out on other devices.'}
    >
      <Form form={form} onSubmit={submit} guard={false}>
        <input type="hidden" name="username" autoComplete="username" value={email} />
        <TextField
          password
          label="New password"
          autoComplete="new-password"
          autoFocus
          help={passwordHelp}
          {...form.field('password')}
        />
        <TextField password label="Repeat the password" autoComplete="new-password" {...form.field('repeat')} />
        <FormProblem form={form} />
        <SubmitButton form={form} wide>
          Save password
        </SubmitButton>
      </Form>
    </AuthPage>
  )
}

// ── Two-step verification ────────────────────────────────────────────────────

/**
 * Turns on two-step verification: password, then the authenticator app, then the backup codes.
 * Managers land here after signing in when their school requires it.
 */
export function TwoStepSetup() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [mustSetUp] = useState(() => user?.two_factor_setup_required === true)
  const [secret, setSecret] = useState('')
  const [codes, setCodes] = useState(null)

  const password = useForm({ password: '' }, { password: need('Enter your password.') })
  const start = password.submit(async (v) =>
    setSecret(textOr((await api.post('/account/two-factor', { password: v.password })).secret)),
  )
  const code = useForm({ code: '' }, { code: need('Enter the code.') })
  const confirm = code.submit(async (v) => {
    const answer = await api.post('/account/two-factor/confirm', { code: v.code.trim() })
    setCodes(answer.backup_codes)
  })

  /** Back to where this was opened: the security settings, or signing in. */
  const finish = () => {
    updateUser({ two_factor_enabled: true, two_factor_setup_required: false })
    navigate(mustSetUp ? homeOf(user) : '/director/settings/security', { replace: true })
  }

  const leave = (
    <Button
      kind="text"
      wide
      disabled={password.busy || code.busy}
      onClick={() => (mustSetUp ? void signOut() : navigate('/director/settings/security', { replace: true }))}
    >
      {mustSetUp ? 'Sign out' : 'Not now'}
    </Button>
  )

  if (codes) {
    return (
      <AuthPage
        key="codes"
        title="Save your backup codes"
        message="Without your phone, one of these codes signs you in. Each works once, and they are only shown now. Print them or keep them in a password manager."
      >
        <CopyBox text={codes.join('\n')} />
        <Button wide onClick={finish}>
          I have saved them
        </Button>
      </AuthPage>
    )
  }
  if (secret) {
    return (
      <AuthPage
        key="app"
        title="Connect your app"
        message="In Google Authenticator or a similar app on your phone, add an account and choose to enter a setup key. Use ClassMaster as the name and this key:"
      >
        <CopyBox text={secret.replace(/.{4}(?!$)/g, '$& ')} copy={secret} />
        <Form form={code} onSubmit={confirm} guard={false}>
          <TextField
            label="6-digit code from the app"
            hint="123 456"
            autoComplete="one-time-code"
            inputMode="numeric"
            autoFocus
            {...code.field('code')}
          />
          <FormProblem form={code} />
          <SubmitButton form={code} wide>
            Turn on
          </SubmitButton>
        </Form>
        {leave}
      </AuthPage>
    )
  }
  return (
    <AuthPage
      key="password"
      title="Two-step verification"
      message={
        mustSetUp
          ? 'Your school requires a second step when you sign in: a code from an app on your phone. Enter your password to set it up.'
          : 'When you sign in, you will also enter a code from an app on your phone. Enter your password to set it up.'
      }
    >
      <Form form={password} onSubmit={start} guard={false}>
        <TextField
          password
          label="Password"
          hint="Enter your password"
          autoComplete="current-password"
          autoFocus
          {...password.field('password')}
        />
        <FormProblem form={password} />
        <SubmitButton form={password} wide>
          Continue
        </SubmitButton>
      </Form>
      {leave}
    </AuthPage>
  )
}
