import { useState } from 'react'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { signOutEverywhere, updateUser } from '@/api/session'
import { checkEmail, checkNewPassword, need } from '@/lib/checks'
import { asBool, asInt, asMap, asMaps, asNum, asTexts, textOr } from '@/lib/json'
import { statusText } from '@/lib/portal'
import { agoText, dateText } from '@/lib/time'
import { Note } from '@/ui/basics'
import { Button, ButtonLink } from '@/ui/button'
import { CopyBox } from '@/ui/copy-box'
import { askForText, confirm, Dialog, tell } from '@/ui/dialog'
import { Select, SwitchRow, TextField } from '@/ui/fields'
import { Form, LeaveGuard, useAction, useForm } from '@/ui/form'
import { Loaded, together } from '@/ui/states'
import { showMessage } from '@/ui/toast'
import { DialogEnd, FormEnd, Info, Page, Pair, Records, Section, StatusPill, Tabs, useAccess } from './parts'

const home = '/director/settings'

/** The pages of the settings, with links to each other at the side, or on top of a narrow window. */
const SettingsPage = ({ children }) => (
  <Page title="Settings" subtitle="School-wide preferences">
    <div className="grid items-start gap-x-7 gap-y-4.5 grid-cols-1 lg:grid-cols-[190px_1fr]">
      <Tabs
        side
        label="Settings"
        tabs={[
          ['School profile', home],
          ['Academic year', `${home}/academic-year`],
          ['Grading scale', `${home}/grading`],
          ['Notifications', `${home}/notifications`],
          ['Security', `${home}/security`],
        ]}
      />
      <div className="min-w-0 space-y-4.5">{children}</div>
    </div>
  </Page>
)

// ── School profile ───────────────────────────────────────────────────────────

export function SchoolProfile() {
  const { director } = useAccess()
  const query = together(useGet('/settings/school'), useGet('/settings/academic-years'))
  return (
    <SettingsPage>
      <Loaded query={query}>
        {([settings, years]) => {
          const profile = asMap(settings.school_profile)
          if (director)
            return <ProfileForm profile={profile} grades={asTexts(settings.grade_levels)} years={asMaps(years)} />
          return (
            <Section title="School profile">
              <dl className="grid gap-4 sm:grid-cols-2">
                <Info label="School name">{textOr(profile.school_name)}</Info>
                <Info label="Contact email">{textOr(profile.contact_email)}</Info>
                <Info label="Phone">{textOr(profile.phone)}</Info>
                <Info label="Address">{textOr(profile.address)}</Info>
                <Info label="Academic year">{textOr(asMaps(years).find((y) => asBool(y.is_current))?.label)}</Info>
                <Info label="Grade levels">{asTexts(settings.grade_levels).join(', ')}</Info>
              </dl>
            </Section>
          )
        }}
      </Loaded>
    </SettingsPage>
  )
}

const gradesIn = (text) => [
  ...new Set(
    text
      .split(',')
      .map((g) => g.trim())
      .filter(Boolean),
  ),
]

function ProfileForm({ profile, grades, years }) {
  const current = years.find((y) => asBool(y.is_current))
  const form = useForm(
    {
      name: textOr(profile.school_name),
      email: textOr(profile.contact_email),
      phone: textOr(profile.phone),
      year: String(current?.id ?? ''),
      address: textOr(profile.address),
      grades: grades.join(', '),
    },
    { email: checkEmail, grades: (text) => (gradesIn(text).length ? undefined : 'Enter at least one grade level.') },
  )
  const save = form.submit(async (v) => {
    const year = years.find((y) => String(y.id) === v.year)
    if (year && !asBool(year.is_current)) await api.patch(`/settings/academic-years/${year.id}`, { is_current: true })
    // The API replaces the whole profile, so any keys this form does not show are kept.
    await api.put('/settings/school', {
      school_profile: {
        ...profile,
        school_name: v.name.trim(),
        contact_email: v.email.trim(),
        phone: v.phone.trim(),
        address: v.address.trim(),
        ...(year && { academic_year: year.label }),
      },
      grade_levels: gradesIn(v.grades),
    })
    return () => showMessage('Settings saved.')
  })
  return (
    <Section title="School profile">
      <Form form={form} onSubmit={save}>
        <Pair>
          <TextField label="School name" {...form.field('name')} />
          <TextField label="Contact email" type="email" hint="contact@school.edu" {...form.field('email')} />
        </Pair>
        <Pair>
          <TextField label="Phone" type="tel" hint="Add phone number" {...form.field('phone')} />
          <Select
            label="Academic year"
            hint={current ? undefined : years.length ? 'Choose' : 'Add one under Academic year'}
            options={years.map((y) => [String(y.id), textOr(y.label)])}
            {...form.field('year')}
          />
        </Pair>
        <TextField label="Address" hint="School address" {...form.field('address')} />
        <TextField label="Grade levels, separated by commas" hint="e.g. Grade 7, Grade 8" {...form.field('grades')} />
        <FormEnd form={form} action="Save changes" />
      </Form>
    </Section>
  )
}

// ── Academic year ────────────────────────────────────────────────────────────

export function AcademicYear() {
  const { director } = useAccess()
  const query = useGet('/settings/academic-years')
  const { busy, run } = useAction()
  const [chosen, setChosen] = useState('')
  const [term, setTerm] = useState(null)
  const years = asMaps(query.data)
  const year = years.find((y) => String(y.id) === chosen) ?? years.find((y) => asBool(y.is_current)) ?? years[0]
  const terms = asMaps(year?.terms).sort((a, b) => textOr(a.starts_at).localeCompare(textOr(b.starts_at)))

  const addYear = async () => {
    const label = await askForText({
      short: true,
      title: 'Add academic year',
      label: 'Name',
      hint: 'e.g. 2027 to 2028',
      action: 'Add year',
      required: 'Enter a name.',
    })
    if (!label) return
    await run(async () => {
      const created = await api.post('/settings/academic-years', { label, is_current: years.length === 0 })
      setChosen(String(created.id))
    }, 'Academic year added.')
  }
  return (
    <SettingsPage>
      <Loaded query={query}>
        {() => (
          <>
            <Section
              title="Academic year"
              action={
                director && (
                  <Button small kind="soft" disabled={busy} onClick={() => void addYear()}>
                    Add year
                  </Button>
                )
              }
            >
              <div className="flex flex-wrap items-end gap-3">
                <Select
                  className="w-full sm:w-80"
                  label="Year"
                  hint={years.length ? undefined : 'No academic year yet'}
                  options={years.map((y) => [
                    String(y.id),
                    `${textOr(y.label)}${asBool(y.is_current) ? ' (current)' : ''}`,
                  ])}
                  value={String(year?.id ?? '')}
                  onChange={setChosen}
                />
                {director && year && !asBool(year.is_current) && (
                  <Button
                    busy={busy}
                    onClick={() =>
                      void run(
                        () => api.patch(`/settings/academic-years/${year.id}`, { is_current: true }),
                        'Current year changed.',
                      )
                    }
                  >
                    Make this the current year
                  </Button>
                )}
              </div>
            </Section>
            <Records
              title="Terms"
              empty="No terms in this year yet."
              action={
                director && (
                  <Button small kind="soft" disabled={busy || !year} onClick={() => setTerm('new')}>
                    Add term
                  </Button>
                )
              }
              rows={terms}
              onOpen={director ? setTerm : undefined}
              columns={[
                { title: 'Term', cell: (t) => textOr(t.name) },
                { title: 'Starts', cell: (t) => dateText(t.starts_at) },
                { title: 'Ends', cell: (t) => dateText(t.ends_at) },
                { title: 'Status', cell: (t) => <StatusPill status={t.status} /> },
              ]}
            />
            {term && year && (
              <Term yearId={year.id} old={term === 'new' ? undefined : term} onClose={() => setTerm(null)} />
            )}
          </>
        )}
      </Loaded>
    </SettingsPage>
  )
}

function Term({ yearId, old, onClose }) {
  const form = useForm(
    {
      name: textOr(old?.name),
      starts: textOr(old?.starts_at).split('T')[0],
      ends: textOr(old?.ends_at).split('T')[0],
      status: textOr(old?.status, 'upcoming'),
    },
    {
      name: need('Enter a name.'),
      starts: need('Choose the first day.'),
      ends: need('Choose the last day.', (ends, v) =>
        ends <= v.starts ? 'The term must end after it starts.' : undefined,
      ),
    },
  )
  const save = form.submit(async (v) => {
    const body = { name: v.name.trim(), starts_at: v.starts, ends_at: v.ends, status: v.status }
    await (old
      ? api.patch(`/settings/terms/${old.id}`, body)
      : api.post('/settings/terms', { ...body, academic_year_id: yearId }))
    return () => {
      onClose()
      showMessage(old ? 'Term saved.' : 'Term added.')
    }
  })
  return (
    <Dialog isForm title={old ? 'Edit term' : 'Add term'} onClose={onClose}>
      <Form form={form} onSubmit={save} guard={false}>
        <TextField label="Name" hint="e.g. Term 1" autoFocus {...form.field('name')} />
        <Pair>
          <TextField label="Starts" type="date" {...form.field('starts')} />
          <TextField label="Ends" type="date" min={form.values.starts} {...form.field('ends')} />
        </Pair>
        <Select
          label="Status"
          options={['upcoming', 'active', 'completed'].map((s) => [s, statusText(s)])}
          {...form.field('status')}
        />
        <DialogEnd form={form} action={old ? 'Save term' : 'Add term'} onClose={onClose} />
      </Form>
    </Dialog>
  )
}

export function Grading() {
  const query = useGet('/settings/school')
  return (
    <SettingsPage>
      <Loaded query={query}>
        {(settings) => (
          <Records
            title="Grading scale"
            empty="No grading scale saved."
            rows={asMaps(settings.grading_scale)}
            rowKey={(g) => textOr(g.grade)}
            columns={[
              { title: 'Grade', cell: (g) => textOr(g.grade) },
              {
                title: 'Range',
                cell: (g) => ((asNum(g.min) ?? 0) === 0 ? `Below ${(asInt(g.max) ?? 0) + 1}` : `${g.min} to ${g.max}`),
              },
              { title: 'Meaning', cell: (g) => textOr(g.meaning, '—') },
            ]}
          />
        )}
      </Loaded>
    </SettingsPage>
  )
}

// ── Notifications ────────────────────────────────────────────────────────────

const alerts = [
  ['branch_request_email', 'Email me when a branch sends a request', true],
  ['daily_summary', 'Daily school summary', true],
  ['low_attendance_alert', 'Alert when branch attendance drops below 92%', true],
  ['overdue_fees_alert', 'Alert when fees are overdue', false],
]

export function NotificationSettings() {
  const { user } = useAccess()
  const { busy, run } = useAction()
  const saved = asMap(user.notification_preferences)
  const [changes, setChanges] = useState({})
  const isOn = (key, byDefault) => changes[key] ?? (key in saved ? asBool(saved[key]) : byDefault)
  const save = async () => {
    // Other keys, such as the ones students use, are sent back unchanged.
    const notification_preferences = {
      ...saved,
      ...Object.fromEntries(alerts.map(([key, , byDefault]) => [key, isOn(key, byDefault)])),
    }
    const done = await run(
      async () => updateUser(asMap(await api.patch('/account/preferences', { notification_preferences }))),
      'Notification settings saved.',
    )
    if (done) setChanges({})
  }
  return (
    <SettingsPage>
      <Section flush title="Notifications" className="overflow-hidden">
        <LeaveGuard active={Object.keys(changes).length > 0} />
        <div className="divide-y divide-divider border-y border-divider">
          {alerts.map(([key, title, byDefault]) => (
            <SwitchRow
              key={key}
              title={title}
              checked={isOn(key, byDefault)}
              disabled={busy}
              onChange={(on) => setChanges({ ...changes, [key]: on })}
            />
          ))}
        </div>
        <div className="p-5">
          <Button busy={busy} onClick={() => void save()}>
            Save changes
          </Button>
        </div>
      </Section>
    </SettingsPage>
  )
}

// ── Security ─────────────────────────────────────────────────────────────────

export function Security() {
  const { user, director } = useAccess()
  const { busy, run } = useAction()
  const [changing, setChanging] = useState(false)
  const settings = useGet('/settings/school')
  const sessions = useGet('/account/sessions')
  const twoStep = asBool(user.two_factor_enabled)
  /** The school can require it of managers, who then can't turn it off. */
  const mandatory = asBool(user.two_factor_mandatory)

  const askForCode = (title, action) =>
    askForText({
      short: true,
      title,
      label: 'Code from your authenticator app, or a backup code',
      hint: '123 456',
      action,
      required: 'Enter the code.',
    })
  const turnOff = async () => {
    const code = await askForCode('Turn off two-step verification?', 'Turn off')
    if (!code) return
    await run(async () => {
      await api.post('/account/two-factor/turn-off', { code })
      updateUser({ two_factor_enabled: false })
    }, 'Two-step verification is off.')
  }
  const newCodes = async () => {
    const code = await askForCode('Make new backup codes', 'Continue')
    if (!code) return
    let codes = []
    const made = await run(
      async () => void (codes = asTexts((await api.post('/account/two-factor/backup-codes', { code })).backup_codes)),
    )
    if (!made) return
    await tell({
      title: 'Save your backup codes',
      ok: 'I have saved them',
      message: (
        <>
          <p>The old codes no longer work. Each of these works once, and they are only shown now.</p>
          <CopyBox text={codes.join('\n')} />
        </>
      ),
    })
  }
  const everywhere = async () => {
    const sure = await confirm({
      title: 'Sign out of all devices?',
      message: 'You will be signed out everywhere, including here, and will need to sign in again.',
      action: 'Sign out',
    })
    if (sure) await run(signOutEverywhere)
  }

  return (
    <SettingsPage>
      <Loaded query={together(settings, sessions)}>
        {([school, devices]) => (
          <>
            {/* These apply to the whole school, so only the Director sees them. */}
            {director && <SchoolRules security={asMap(school.security)} />}
            <Section title="Password" note="You stay signed in here. Other tabs are signed out.">
              <Button kind="soft" onClick={() => setChanging(true)}>
                Change password
              </Button>
            </Section>
            <Section title={`Two-step verification: ${twoStep ? 'on' : 'off'}`}>
              <p className="text-body">
                {twoStep
                  ? 'Signing in to your account needs your password and a code from your phone.'
                  : 'Protect your account with a code from your phone, in case someone learns your password.'}
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                {!twoStep && <ButtonLink to="/two-step-setup">Turn on</ButtonLink>}
                {twoStep && (
                  <Button kind="soft" disabled={busy} onClick={() => void newCodes()}>
                    New backup codes
                  </Button>
                )}
                {twoStep && !mandatory && (
                  <Button kind="danger" disabled={busy} onClick={() => void turnOff()}>
                    Turn off
                  </Button>
                )}
              </div>
            </Section>
            <Records
              title="Active sessions"
              note="Your account works on one device at a time: signing in on another one signs you out here. Each tab you signed in on has its own line."
              action={
                <Button small kind="soft" disabled={busy} onClick={() => void everywhere()}>
                  Sign out of all devices
                </Button>
              }
              empty="No active sessions."
              rows={asMaps(devices)}
              columns={[
                { title: 'Device', cell: (s) => `${deviceName(s.device)}${asBool(s.is_current) ? ' (this tab)' : ''}` },
                { title: 'Last active', cell: (s) => (asBool(s.is_current) ? 'Now' : agoText(s.last_active_at)) },
              ]}
            />
          </>
        )}
      </Loaded>
      {changing && <ChangePassword onClose={() => setChanging(false)} />}
    </SettingsPage>
  )
}

/** "Chrome on Windows" instead of everything a browser says about itself. */
function deviceName(agent) {
  const text = textOr(agent, 'Unknown device')
  const browser = /Edg/.test(text)
    ? 'Edge'
    : /OPR/.test(text)
      ? 'Opera'
      : /Firefox/.test(text)
        ? 'Firefox'
        : /Chrome|CriOS/.test(text)
          ? 'Chrome'
          : /Safari/.test(text)
            ? 'Safari'
            : ''
  const system = /Windows/.test(text)
    ? 'Windows'
    : /iPhone|iPad/.test(text)
      ? 'iPhone or iPad'
      : /Android/.test(text)
        ? 'Android'
        : /Mac OS/.test(text)
          ? 'Mac'
          : /Linux/.test(text)
            ? 'Linux'
            : ''
  return browser && system ? `${browser} on ${system}` : text
}

function SchoolRules({ security }) {
  const { busy, run } = useAction()
  const [changes, setChanges] = useState({})
  const saved = asInt(security.auto_sign_out_minutes) ?? 0
  const minutes = saved > 0 ? saved : 30
  const twoStep = changes.twoStep ?? asBool(security.require_two_factor_for_branch_managers)
  const autoOut = changes.autoOut ?? saved > 0
  const save = async () => {
    const auto_sign_out_minutes = autoOut ? minutes : 0
    const done = await run(async () => {
      await api.put('/settings/school', {
        security: { ...security, require_two_factor_for_branch_managers: twoStep, auto_sign_out_minutes },
      })
      updateUser({ auto_sign_out_minutes }) // applies to this tab right away
    }, 'Security settings saved.')
    if (done) setChanges({})
  }
  return (
    <Section flush title="Rules for the whole school" className="overflow-hidden">
      <LeaveGuard active={Object.keys(changes).length > 0} />
      <div className="divide-y divide-divider border-y border-divider">
        <SwitchRow
          title="Require two-step verification for Branch Managers"
          checked={twoStep}
          disabled={busy}
          onChange={(on) => setChanges({ ...changes, twoStep: on })}
        />
        <SwitchRow
          title={`Sign out automatically after ${minutes} minutes`}
          subtitle="Directors and managers only"
          checked={autoOut}
          disabled={busy}
          onChange={(on) => setChanges({ ...changes, autoOut: on })}
        />
      </div>
      <div className="p-5">
        <Button busy={busy} onClick={() => void save()}>
          Save changes
        </Button>
      </div>
    </Section>
  )
}

function ChangePassword({ onClose }) {
  const form = useForm(
    { current: '', password: '', repeat: '' },
    {
      current: need('Enter your current password.'),
      password: checkNewPassword,
      repeat: (text, v) => (text === v.password ? undefined : 'The two passwords are not the same.'),
    },
  )
  const save = form.submit(async (v) => {
    await api.post('/account/password', {
      current_password: v.current,
      password: v.password,
      password_confirmation: v.repeat,
    })
    return () => {
      onClose()
      showMessage('Your password was changed.')
    }
  })
  return (
    <Dialog isForm title="Change password" onClose={onClose}>
      <Form form={form} onSubmit={save} guard={false}>
        <TextField
          password
          label="Current password"
          autoComplete="current-password"
          autoFocus
          {...form.field('current')}
        />
        <TextField
          password
          label="New password"
          autoComplete="new-password"
          help="At least 8 characters."
          {...form.field('password')}
        />
        <TextField password label="Repeat the password" autoComplete="new-password" {...form.field('repeat')} />
        <Note>You stay signed in here. Other tabs are signed out.</Note>
        <DialogEnd form={form} action="Update password" onClose={onClose} />
      </Form>
    </Dialog>
  )
}
