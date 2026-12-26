import { useRef, useState } from 'react'
import { MdRadioButtonChecked, MdRadioButtonUnchecked } from 'react-icons/md'
import { useParams } from 'react-router'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { isTeacher, signOut, signOutEverywhere, updateUser, useUser } from '@/api/session'
import { checkEmail, checkNewPassword, need } from '@/lib/checks'
import { asBool, asInt, asMap, asMaps, asNum, textOr } from '@/lib/json'
import { textScaleFor, workStatus } from '@/lib/school'
import { joinText, matches, ownEmail } from '@/lib/text'
import { Avatar, Card, ListCard, Note, Pill, Row, SectionTitle } from '@/ui/basics'
import { Button, ButtonLink } from '@/ui/button'
import { confirm } from '@/ui/dialog'
import { SearchField, Select, SwitchRow, TextArea, TextField } from '@/ui/fields'
import { Form, FormProblem, SubmitButton, useAction, useForm, useLeave } from '@/ui/form'
import { LegalText } from '@/ui/legal'
import { shrinkPhoto } from '@/ui/photo'
import { Loaded } from '@/ui/states'
import { StatTile, Stats } from './parts'
import { Page, useHome, useUnread } from './shell'

// ── Account ──────────────────────────────────────────────────────────────────

export function Account() {
  const user = useUser()
  const teacher = isTeacher(user)
  const home = useHome()
  const { news } = useUnread()
  const classes = useGet('/classes')
  const work = useGet(teacher ? '/assignments/summary' : '/assignments')

  const active = asMaps(classes.data).filter((c) => !asBool(c.is_archived)).length
  const statuses = teacher ? [] : asMaps(work.data).map(workStatus)
  const count = (status) => statuses.filter((s) => s === status).length
  const summary = asMap(work.data)
  const stats = teacher
    ? [
        [active, 'Classes'],
        [asInt(summary.to_grade) ?? 0, 'To grade'],
        [asInt(summary.graded) ?? 0, 'Graded'],
      ]
    : [
        [active, 'Classes'],
        [count('to_do'), 'To do'],
        [count('missing'), 'Overdue'],
      ]

  const leave = async () => {
    const sure = await confirm({
      title: 'Sign out?',
      message: 'You will need to sign in again to see your classes.',
      action: 'Sign out',
    })
    if (sure) await signOut()
  }

  return (
    <Page title="Account">
      <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-6">
        <div className="space-y-4">
          <Card className="flex flex-col items-center p-6 text-center">
            <Avatar name={user.name} url={user.avatar_url} size={72} />
            <p className="mt-3 text-xl font-semibold wrap-anywhere">{textOr(user.name)}</p>
            <Note>{joinText([teacher ? 'Teacher' : `Student ${textOr(user.student_code)}`, ownEmail(user)])}</Note>
            <ButtonLink small className="mt-3" to={`${home}/account/profile`}>
              Edit profile
            </ButtonLink>
          </Card>
          {/* The rest of the page still works when these can't load. */}
          {classes.data && work.data && (
            <Stats>
              {stats.map(([value, label]) => (
                <StatTile key={label} value={value} label={label} />
              ))}
            </Stats>
          )}
        </div>
        <div className="space-y-4">
          <ListCard>
            <Row title="Notifications" end={news > 0 && `${news} new`} to={`${home}/notifications`} />
            <Row title="Settings" to={`${home}/settings`} />
            <Row title="Help & support" to={`${home}/help`} />
          </ListCard>
          <ListCard>
            <Row danger title="Sign out" onClick={() => void leave()} />
          </ListCard>
        </div>
      </div>
    </Page>
  )
}

export function EditProfile() {
  const user = useUser()
  const teacher = isTeacher(user)
  const home = useHome()
  const leave = useLeave()
  const photo = useRef(null)
  const { busy, run } = useAction()
  const oldEmail = ownEmail(user)
  /** Someone with this email can reset the password, so the server asks for the password first. */
  const changed = (email) => email.trim() !== '' && email.trim().toLowerCase() !== oldEmail.toLowerCase()

  const form = useForm(
    {
      name: textOr(user.name),
      email: oldEmail,
      password: '',
      phone: textOr(user.phone),
      subject: textOr(user.subject),
    },
    {
      name: need('Enter your name.'),
      // Someone who signs in with a student number may not have one.
      email: oldEmail ? need('Enter your email address.', checkEmail) : checkEmail,
      password: (text, v) => (changed(v.email) && !text ? 'Enter your password.' : undefined),
    },
  )
  const save = form.submit(async (v) => {
    const email = v.email.trim()
    updateUser(
      await api.patch('/account/profile', {
        name: v.name.trim(),
        ...(email && { email }),
        ...(changed(email) && { current_password: v.password }),
        phone: v.phone.trim(),
        ...(teacher && { subject: v.subject.trim() }),
      }),
    )
    return () => leave(`${home}/account`, 'Profile saved.')
  })

  return (
    <Page narrow title="Edit Profile" back={`${home}/account`}>
      <div className="flex flex-col items-center gap-2 pb-2">
        <Avatar name={user.name} url={user.avatar_url} size={80} />
        <div className="flex">
          <Button small kind="text" busy={busy} onClick={() => photo.current?.click()}>
            Change photo
          </Button>
          {textOr(user.avatar_url) && (
            <Button
              small
              kind="text-danger"
              disabled={busy}
              onClick={() => void run(async () => updateUser(await api.delete('/account/avatar')), 'Photo removed.')}
            >
              Remove
            </Button>
          )}
        </div>
        <input
          ref={photo}
          hidden
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file)
              void run(
                async () =>
                  updateUser(await api.sendFile('/account/avatar', 'photo', await shrinkPhoto(file), 'photo.jpg')),
                'Photo saved.',
              )
          }}
        />
      </div>
      <Form form={form} onSubmit={save} className="space-y-5">
        <TextField label="Full name" autoComplete="name" {...form.field('name')} />
        <TextField label="Email" type="email" hint="you@school.edu" autoComplete="email" {...form.field('email')} />
        {changed(form.values.email) && (
          <TextField
            password
            label="Your password"
            help="Needed to change your email."
            autoComplete="current-password"
            {...form.field('password')}
          />
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Phone" type="tel" hint="Add phone number" autoComplete="tel" {...form.field('phone')} />
          {teacher && <TextField label="Subject" hint="Subject taught" {...form.field('subject')} />}
        </div>
        <div>
          <p className="text-detail font-medium">School</p>
          <Note>{textOr(asMap(user.branch).name, 'Set when you join your first class')}</Note>
        </div>
        <FormProblem form={form} />
        <div className="md:text-right max-md:*:w-full">
          <SubmitButton form={form}>Save changes</SubmitButton>
        </div>
      </Form>
    </Page>
  )
}

// ── Settings ─────────────────────────────────────────────────────────────────

const themes = [
  ['light', 'Light'],
  ['dark', 'Dark'],
  ['system', 'System'],
]
const alerts = [
  ['assignment_due_reminders', 'Assignment due reminders'],
  ['attendance_alerts', 'Attendance alerts'],
]

export function Settings() {
  const user = useUser()
  const home = useHome()
  const { busy, run } = useAction()
  const choices = asMap(user.notification_preferences)

  const notify = async (key, on) => {
    const after = { ...choices, [key]: on }
    updateUser({ notification_preferences: after })
    if (!(await run(() => api.patch('/account/preferences', { notification_preferences: after }))))
      updateUser({ notification_preferences: choices })
  }
  const everywhere = async () => {
    const sure = await confirm({
      title: 'Sign out of all devices?',
      message: 'This browser is signed out too. Use this if you lost a phone or used a shared computer.',
      action: 'Sign out',
    })
    if (sure) await run(signOutEverywhere)
  }

  return (
    <Page title="Settings" back={`${home}/account`}>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {/* Only students get these two. */}
          {!isTeacher(user) && (
            <>
              <SectionTitle title="Notifications" />
              <ListCard>
                {alerts.map(([key, title]) => (
                  <SwitchRow
                    key={key}
                    title={title}
                    checked={choices[key] === undefined || choices[key] === null || asBool(choices[key])}
                    disabled={busy}
                    onChange={(on) => void notify(key, on)}
                  />
                ))}
              </ListCard>
            </>
          )}
          <SectionTitle title="Preferences" />
          <ListCard>
            <Row title="Language" end="English" />
            <Row
              title="Appearance"
              end={themes.find(([key]) => key === user.appearance)?.[1] ?? 'Light'}
              to={`${home}/settings/appearance`}
            />
          </ListCard>
        </div>
        <div className="space-y-4">
          <SectionTitle title="Privacy & security" />
          <ListCard>
            <Row title="Change password" to={`${home}/settings/password`} />
            <Row title="Two-step verification" end="Not available yet" />
            <Row title="Sign out of all devices" disabled={busy} onClick={() => void everywhere()} />
          </ListCard>
          <SectionTitle title="About" />
          <ListCard>
            <Row title="Terms & privacy" to={`${home}/settings/terms`} />
          </ListCard>
        </div>
      </div>
    </Page>
  )
}

export function Appearance() {
  const user = useUser()
  const home = useHome()
  const { busy, run } = useAction()
  const theme = textOr(user.appearance, 'light')
  const [size, setSize] = useState(Math.min(1, Math.max(0, asNum(user.text_scale) ?? 0.5)))

  /** Shows the change right away and keeps it for the person's other devices. */
  const save = async (change) => {
    const before = Object.fromEntries(Object.keys(change).map((key) => [key, user[key]]))
    updateUser(change)
    if (await run(() => api.patch('/account/preferences', change))) return
    updateUser(before)
    setSize(asNum(user.text_scale) ?? 0.5)
  }
  const sizeText = `${Math.round(textScaleFor(size) * 100)}%`

  return (
    <Page narrow title="Appearance" back={`${home}/settings`}>
      <SectionTitle title="Theme" />
      <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-3">
        {themes.map(([key, name]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={theme === key}
            disabled={busy}
            onClick={() => void save({ appearance: key })}
            className="flex flex-col items-center gap-2 rounded-card border border-field bg-card p-2.5 font-semibold aria-checked:border-primary aria-checked:ring-1 aria-checked:ring-primary"
          >
            <span aria-hidden className="flex w-full overflow-hidden rounded-[10px]">
              {key !== 'dark' && (
                <span className="grid h-14 grow place-items-center bg-[#f8f9ff] text-[#0b1c30]">Aa</span>
              )}
              {key !== 'light' && (
                <span className="grid h-14 grow place-items-center bg-[#0e1420] text-[#e8ecf5]">Aa</span>
              )}
            </span>
            <span className="text-detail">{name}</span>
            {theme === key ? (
              <MdRadioButtonChecked aria-hidden className="size-5 text-primary-text" />
            ) : (
              <MdRadioButtonUnchecked aria-hidden className="size-5 text-muted" />
            )}
          </button>
        ))}
      </div>
      <SectionTitle title="Text size" />
      <Card>
        <input
          type="range"
          aria-label="Text size"
          aria-valuetext={sizeText}
          min={0}
          max={1}
          step={0.25}
          value={size}
          onChange={(e) => setSize(Number(e.target.value))}
          onPointerUp={() => size !== asNum(user.text_scale) && void save({ text_scale: size })}
          onKeyUp={() => size !== asNum(user.text_scale) && void save({ text_scale: size })}
          className="h-8 w-full accent-primary"
        />
        <div className="flex justify-between text-detail text-muted">
          <span>Small</span>
          <span>Default</span>
          <span>Large</span>
        </div>
        <p className="mt-4" style={{ fontSize: 16 * textScaleFor(size) }}>
          Preview: Your next class starts in 15 minutes.
        </p>
      </Card>
    </Page>
  )
}

export function ChangePassword() {
  const home = useHome()
  const leave = useLeave()
  const form = useForm(
    { current: '', password: '', repeat: '' },
    {
      current: need('Enter your current password.'),
      password: checkNewPassword,
      repeat: (text, v) => (text === v.password ? undefined : 'The two passwords don’t match.'),
    },
  )
  const save = form.submit(async (v) => {
    await api.post('/account/password', {
      current_password: v.current,
      password: v.password,
      password_confirmation: v.repeat,
    })
    return () => leave(`${home}/settings`, 'Password changed.')
  })
  return (
    <Page narrow title="Change Password" back={`${home}/settings`}>
      <Form form={form} onSubmit={save} className="space-y-5">
        <TextField password label="Current password" autoComplete="current-password" {...form.field('current')} />
        <TextField
          password
          label="New password"
          autoComplete="new-password"
          help="At least 8 characters. A few unrelated words are easy to remember and hard to guess."
          {...form.field('password')}
        />
        <TextField password label="Confirm new password" autoComplete="new-password" {...form.field('repeat')} />
        <FormProblem form={form} />
        <div className="md:text-right max-md:*:w-full">
          <SubmitButton form={form}>Update password</SubmitButton>
        </div>
      </Form>
    </Page>
  )
}

export function Terms() {
  const home = useHome()
  return (
    <Page narrow title="Terms & Privacy" back={`${home}/settings`}>
      <LegalText />
    </Page>
  )
}

// ── Help ─────────────────────────────────────────────────────────────────────

export function Help() {
  const home = useHome()
  const query = useGet('/support/help-articles')
  const [search, setSearch] = useState('')
  return (
    <Page narrow title="Help & Support" back={`${home}/account`}>
      <SearchField hint="Search help articles" value={search} onChange={setSearch} />
      <SectionTitle title="Topics" />
      <Loaded query={query}>
        {(data) => {
          const shown = asMaps(data).filter((a) => matches(search, [a.title, a.content]))
          return shown.length === 0 ? (
            <Note>No article matches. Your school can help you below.</Note>
          ) : (
            <ListCard>
              {shown.map((a) => (
                <Row key={a.id} title={textOr(a.title)} to={`${home}/help/${a.id}`} />
              ))}
            </ListCard>
          )
        }}
      </Loaded>
      <Card className="gap-4 p-4 sm:flex sm:items-center">
        <div className="grow">
          <h2 className="text-heading">Still need help?</h2>
          <Note>Send a message to your School Director.</Note>
        </div>
        <ButtonLink to={`${home}/help/contact`} className="max-sm:mt-3 max-sm:w-full">
          Contact support
        </ButtonLink>
      </Card>
    </Page>
  )
}

/** Every line of an article is one step. */
export function HelpArticle() {
  const { articleId } = useParams()
  const home = useHome()
  const query = useGet(`/support/help-articles/${articleId}`)
  const { busy, run } = useAction()
  const [answered, setAnswered] = useState(false)
  const answer = async (helpful) => {
    if (await run(() => api.post(`/support/help-articles/${articleId}/feedback`, { helpful }))) setAnswered(true)
  }
  return (
    <Page narrow title="Help" back={`${home}/help`}>
      <Loaded query={query}>
        {(article) => {
          const steps = textOr(article.content)
            .split('\n')
            .filter((s) => s.trim())
          return (
            <>
              <Pill>{textOr(article.category, 'Help')}</Pill>
              <h2 className="text-xl font-semibold wrap-anywhere">{textOr(article.title)}</h2>
              <Card>
                <ol className="space-y-4">
                  {steps.map((step, i) => (
                    <li key={i} className="flex gap-3">
                      {steps.length > 1 && (
                        <span
                          aria-hidden
                          className="grid size-6.5 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-medium text-primary-text"
                        >
                          {i + 1}
                        </span>
                      )}
                      <span className="min-w-0 wrap-anywhere">{step}</span>
                    </li>
                  ))}
                </ol>
              </Card>
              <Card className="flex min-h-16 items-center gap-2 p-4">
                {answered ? (
                  <Note>Thanks for your feedback.</Note>
                ) : (
                  <>
                    <span className="grow">Was this helpful?</span>
                    <Button small kind="outline" disabled={busy} onClick={() => void answer(true)}>
                      Yes
                    </Button>
                    <Button small kind="outline" disabled={busy} onClick={() => void answer(false)}>
                      No
                    </Button>
                  </>
                )}
              </Card>
              <div className="text-center">
                <ButtonLink kind="text" to={`${home}/help/contact`}>
                  Still stuck? Contact support
                </ButtonLink>
              </div>
            </>
          )
        }}
      </Loaded>
    </Page>
  )
}

const topics = ['Account and sign-in', 'Classes', 'Attendance', 'Assignments and grades', 'Something else'].map((t) => [
  t,
  t,
])

export function ContactSupport() {
  const email = ownEmail(useUser())
  const home = useHome()
  const leave = useLeave()
  const form = useForm(
    { topic: topics[0][0], subject: '', message: '' },
    { subject: need('Enter a subject.'), message: need('Enter a message.') },
  )
  const send = form.submit(async (v) => {
    await api.post('/support/tickets', { topic: v.topic, subject: v.subject.trim(), message: v.message.trim() })
    return () => leave(`${home}/help`, 'Message sent. Your school will get back to you.')
  })
  return (
    <Page narrow title="Contact Support" back={`${home}/help`}>
      <Form form={form} onSubmit={send} className="space-y-5">
        <Select label="Topic" options={topics} {...form.field('topic')} />
        <TextField label="Subject" hint="Short summary" {...form.field('subject')} />
        <TextArea label="Message" hint="Tell us what happened" rows={5} {...form.field('message')} />
        <Note className="text-muted">
          {email
            ? `Your School Director gets this message and can reply to ${email}.`
            : 'Your School Director gets this message. Add how they can reach you.'}
        </Note>
        <FormProblem form={form} />
        <div className="md:text-right max-md:*:w-full">
          <SubmitButton form={form}>Send message</SubmitButton>
        </div>
      </Form>
    </Page>
  )
}
