import { useRef } from 'react'
import { MdCheck } from 'react-icons/md'
import { useNavigate } from 'react-router'
import { api } from '@/api/client'
import { useUser } from '@/api/session'
import { checkEmail, need } from '@/lib/checks'
import { cx } from '@/lib/cx'
import { asBool, asInt, asMap, asMaps, textOr } from '@/lib/json'
import { classColors, meetsOn, scheduleText } from '@/lib/school'
import { joinText, plural } from '@/lib/text'
import { clockMinutes, fromTimeField, toTimeField, weekdays } from '@/lib/time'
import { ListCard, Note, Row, SectionTitle } from '@/ui/basics'
import { choose, confirm, tell } from '@/ui/dialog'
import { ChoicePills, Field, SwitchRow, TextArea, TextField } from '@/ui/fields'
import { Form, FormProblem, SubmitButton, useAction, useForm, useLeave } from '@/ui/form'
import { showMessage } from '@/ui/toast'
import { ClassPage, JoinCodeCard } from './parts'
import { Page } from './shell'

// ── Creating and changing a class ────────────────────────────────────────────

/** What is wrong with the start and end of something, for the checks of a form. */
export const timeChecks = (what, endOptional = false) => ({
  starts: (starts, v) => (!starts && v.ends ? `Choose when the ${what} starts.` : undefined),
  ends: (ends, v) => {
    const start = clockMinutes(v.starts)
    const end = clockMinutes(ends)
    if (start === null) return undefined
    if (end === null) return endOptional ? undefined : `Choose when the ${what} ends.`
    return end <= start ? `The ${what} must end after it starts.` : undefined
  },
})

function ClassForm({ old }) {
  const user = useUser()
  const navigate = useNavigate()
  const leave = useLeave()
  const form = useForm(
    {
      name: textOr(old?.name),
      subject: textOr(old?.subject, textOr(user.subject)),
      room: textOr(old?.room),
      starts: toTimeField(old?.starts_at),
      ends: toTimeField(old?.ends_at),
      // January 1, 2024 was a Monday.
      days: weekdays.filter((_, i) => old && meetsOn(old, new Date(2024, 0, 1 + i))),
      color: textOr(old?.color, classColors[0][0]).toUpperCase(),
    },
    { name: need('Enter a class name.'), subject: need('Enter a subject.'), ...timeChecks('class') },
  )
  const { days, color } = form.values
  // A class from the portal may have a color that is not in the list.
  const own = textOr(old?.color).toUpperCase()
  const colors =
    own && !classColors.some(([hex]) => hex === own) ? [[own, 'Current color'], ...classColors] : classColors

  const save = form.submit(async (v) => {
    const body = {
      name: v.name.trim(),
      subject: v.subject.trim(),
      room: v.room.trim(),
      starts_at: fromTimeField(v.starts),
      ends_at: fromTimeField(v.ends),
      repeat_days: weekdays.filter((d) => v.days.includes(d)),
      color: v.color,
    }
    if (old) {
      await api.patch(`/classes/${old.id}`, body)
      return () => leave(`/teacher/classes/${old.id}/settings`, 'Class updated.')
    }
    const saved = asMap(await api.post('/classes', body))
    // The next thing a new class needs is students.
    return () => {
      navigate(`/teacher/classes/${saved.id}/students/add`, { replace: true })
      showMessage(`${textOr(saved.name)} is ready. Add your students.`)
    }
  })

  return (
    <Form form={form} onSubmit={save} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField label="Class name" hint="e.g. AP Biology" className="sm:col-span-2" {...form.field('name')} />
        <TextField label="Subject" hint="e.g. Science" {...form.field('subject')} />
        <TextField label="Room (optional)" hint="e.g. Lab 402" {...form.field('room')} />
        <TextField label="Starts" type="time" {...form.field('starts')} />
        <TextField label="Ends" type="time" {...form.field('ends')} />
      </div>
      <Field id="repeats" label="Repeats on" group>
        <ChoicePills
          label="Repeats on"
          options={weekdays.map((d) => [d, d])}
          selected={days}
          onPick={(day) => form.set({ days: days.includes(day) ? days.filter((d) => d !== day) : [...days, day] })}
        />
      </Field>
      <Field id="color" label="Color" group>
        <div className="flex gap-2">
          {colors.map(([hex, name]) => (
            <button
              key={hex}
              type="button"
              aria-label={name}
              title={name}
              aria-pressed={hex === color}
              onClick={() => form.set({ color: hex })}
              className={cx(
                'grid size-11 place-items-center rounded-full text-white',
                hex === color && 'ring-2 ring-ink ring-offset-2 ring-offset-page',
              )}
              style={{ background: hex }}
            >
              {hex === color && <MdCheck aria-hidden className="size-6" />}
            </button>
          ))}
        </div>
      </Field>
      <FormProblem form={form} />
      <div className="md:text-right max-md:*:w-full">
        <SubmitButton form={form}>{old ? 'Save changes' : 'Create class'}</SubmitButton>
      </div>
    </Form>
  )
}

export const NewClass = () => (
  <Page narrow title="New Class" back="/teacher/classes">
    <ClassForm />
  </Page>
)
export const EditClass = () => (
  <ClassPage narrow form title="Edit Class">
    {(c) => <ClassForm old={c} />}
  </ClassPage>
)

// ── Settings ─────────────────────────────────────────────────────────────────

const switches = [
  ['allow_late_submissions', 'Allow late submissions'],
  ['notify_on_assignments', 'Notify on new assignments'],
  ['show_grades_to_students', 'Show grades to students'],
]

export const ClassSettings = () => <ClassPage title="Class Settings">{(c) => <Settings c={c} />}</ClassPage>

function Settings({ c }) {
  const { busy, run } = useAction()
  const navigate = useNavigate()
  const path = `/classes/${c.id}`
  const archived = asBool(c.is_archived)

  const archive = async () => {
    const sure =
      archived ||
      (await confirm({
        title: 'Archive this class?',
        message: 'It moves out of your lists and nobody can join it. You can bring it back at any time.',
        action: 'Archive',
        danger: false,
      }))
    if (sure)
      await run(
        () => api.patch(path, { is_archived: !archived }),
        archived ? 'Class is active again.' : 'Class archived.',
      )
  }
  const remove = async () => {
    const sure = await confirm({
      title: `Delete ${textOr(c.name)}?`,
      message: 'This removes its assignments, grades, attendance and materials for everyone. It can’t be undone.',
      action: 'Delete',
    })
    if (sure && (await run(() => api.delete(path), 'Class deleted.'))) navigate('/teacher/classes', { replace: true })
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <ListCard>
          <Row
            title={textOr(c.name)}
            subtitle={joinText([c.room, scheduleText(c)])}
            end="Edit"
            to={`/teacher/classes/${c.id}/edit`}
          />
        </ListCard>
        <SectionTitle title="Join code" />
        <JoinCodeCard code={c.class_code} />
      </div>
      <div className="space-y-4">
        <SectionTitle title="Students" subtitle="The first two are the starting choice for each new assignment." />
        <ListCard>
          {switches.map(([key, title]) => (
            <SwitchRow
              key={key}
              title={title}
              checked={asBool(c[key])}
              disabled={busy}
              onChange={(on) => void run(() => api.patch(path, { [key]: on }))}
            />
          ))}
        </ListCard>
        <SectionTitle title="Close this class" />
        <ListCard>
          <Row
            title={archived ? 'Make class active again' : 'Archive class'}
            disabled={busy}
            onClick={() => void archive()}
          />
          <Row danger title="Delete class" disabled={busy} onClick={() => void remove()} />
        </ListCard>
      </div>
    </div>
  )
}

// ── Adding students ──────────────────────────────────────────────────────────

/** As many as one invite accepts. */
const MAX_INVITES = 20
const split = (text) => text.split(/[\s,;]+/).filter(Boolean)
const count = (result, key) => (Array.isArray(result[key]) ? result[key].length : 0)

const checkEmails = (text) => {
  const emails = split(text)
  if (emails.length === 0) return 'Enter one or more email addresses, separated by commas.'
  if (emails.length > MAX_INVITES) return `Enter at most ${MAX_INVITES} addresses at a time.`
  const wrong = emails.find((e) => checkEmail(e, {}))
  return wrong && `"${wrong}" is not an email address.`
}

const lines = (result) => [
  count(result, 'enrolled') > 0 && `${plural(count(result, 'enrolled'), 'student')} added to the class.`,
  count(result, 'skipped') > 0 &&
    `${count(result, 'skipped')} skipped, because the address belongs to staff or to another branch.`,
]
const showResult = (texts) =>
  tell({ title: 'Done', message: texts.filter(Boolean).map((text) => <p key={String(text)}>{text}</p>) })

export const AddStudents = () => (
  <ClassPage form title="Add Students">
    {(c) => <AddStudentsForm c={c} />}
  </ClassPage>
)

function AddStudentsForm({ c }) {
  const path = `/classes/${c.id}`
  const { busy, run } = useAction()
  const file = useRef(null)
  const form = useForm({ emails: '' }, { emails: checkEmails })

  const invite = form.submit(async ({ emails }) => {
    const result = asMap(await api.post(`${path}/invites`, { emails: split(emails) }))
    const invited = count(result, 'invited')
    return () => {
      form.set({ emails: '' })
      void showResult([
        ...lines(result),
        invited > 0 && `${plural(invited, 'invite email')} sent to people without an account.`,
      ])
    }
  })

  const importFile = (chosen) => {
    if (!chosen) return
    void run(async () => {
      const result = asMap(await api.sendFile(`${path}/students/import`, 'file', chosen))
      const unknown = Array.isArray(result.not_registered) ? result.not_registered.map(String) : []
      if (unknown.length > 0) form.set({ emails: unknown.slice(0, MAX_INVITES).join(', ') }) // ready to send
      void showResult([
        ...lines(result),
        unknown.length > 0 &&
          `${plural(unknown.length, 'address has', 'addresses have')} no account and nobody was emailed. Send an invite to add them, up to ${MAX_INVITES} at a time.`,
      ])
    })
  }

  const copyFromClass = () =>
    void run(async () => {
      const others = asMaps(await api.get('/classes')).filter(
        (o) => o.id !== c.id && (asInt(o.students_count) ?? 0) > 0,
      )
      if (others.length === 0) return showMessage('You have no other class with students.')
      const id = await choose({
        title: 'Add everyone from',
        options: others.map((o) => [
          String(o.id),
          `${textOr(o.name)} (${plural(asInt(o.students_count) ?? 0, 'student')})`,
        ]),
      })
      if (!id) return
      const ids = asMaps(asMap(await api.get(`/classes/${id}/students`)).students).map((s) => s.id)
      await api.post(`${path}/students`, { student_ids: ids })
      void showResult([`${plural(ids.length, 'student')} from that class added.`])
    })

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <SectionTitle title="Join code" subtitle="Students choose Join a class in ClassMaster and enter this code." />
        <JoinCodeCard code={c.class_code} />
        <SectionTitle title="Other ways" />
        <ListCard>
          <Row
            title="Import from CSV"
            subtitle="A file with one email address on each line"
            disabled={busy}
            onClick={() => file.current?.click()}
          />
          <Row title="Add everyone from another class" disabled={busy} onClick={copyFromClass} />
        </ListCard>
        <input
          ref={file}
          hidden
          type="file"
          accept=".csv,.txt"
          onChange={(e) => {
            importFile(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
      <Form form={form} onSubmit={invite} guard={false}>
        <SectionTitle title="Invite by email" />
        <TextArea
          label="Student emails"
          hint="student@school.edu, …"
          rows={3}
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          help={`People with an account are added right away. Everyone else gets an email with the code. Up to ${MAX_INVITES} at a time.`}
          {...form.field('emails')}
        />
        <FormProblem form={form} />
        <div className="md:text-right max-md:*:w-full">
          <SubmitButton form={form}>Send invite</SubmitButton>
        </div>
        {split(form.values.emails).length > 1 && (
          <Note>{plural(split(form.values.emails).length, 'address', 'addresses')}</Note>
        )}
      </Form>
    </div>
  )
}
