import { useState } from 'react'
import { MdAdd, MdOutlineEdit } from 'react-icons/md'
import { useParams } from 'react-router'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { checkEmail, checkNewPassword, need } from '@/lib/checks'
import { asInt, asMap, asMaps, asNum, asTexts, textOr } from '@/lib/json'
import { branchLabel, isInvitePending } from '@/lib/portal'
import { joinText, ownEmail, percentText, plural } from '@/lib/text'
import { agoText, midSentence } from '@/lib/time'
import { Card, Note, Pill } from '@/ui/basics'
import { Button, ButtonLink } from '@/ui/button'
import { FilterPills, Select, TextField } from '@/ui/fields'
import { Form, useAction, useForm, useLeave } from '@/ui/form'
import { Loaded, together } from '@/ui/states'
import {
  BarRow,
  Bars,
  branchOf,
  branchOptions,
  count,
  firstPasswordHelp,
  FormEnd,
  Grid,
  Info,
  Page,
  PageLoading,
  Pair,
  Person,
  Records,
  Section,
  SetPassword,
  Split,
  Stat,
  StatusPill,
  useAccess,
  useFilter,
} from './parts'

const home = '/director/students'

/** The students of the school, or of one branch without the branch column. */
export const StudentsTable = ({ title, students, withBranch = true, empty }) => (
  <Records
    title={title}
    label="Students"
    empty={empty}
    rows={students}
    to={(s) => `${home}/${s.id}`}
    columns={[
      { title: 'Student', cell: (s) => <Person name={textOr(s.name)} /> },
      ...(withBranch ? [{ title: 'Branch', cell: (s) => branchOf(s, '—') }] : []),
      { title: 'Grade level', cell: (s) => textOr(s.grade_level, '—') },
      { title: 'Attendance', cell: (s) => percentText(s.attendance_rate), end: true },
      { title: 'Average', cell: (s) => percentText(s.average_grade), end: true },
      { title: 'Status', cell: (s) => <StatusPill status={s.status} /> },
    ]}
  />
)

export function Students() {
  const { user, director, canOpen } = useAccess()
  const [grade, setGrade] = useFilter('grade')
  const query = together(useGet('/students'), useGet('/students/summary'), useGet('/settings/school'))
  const all = asMaps(query.data?.[0])
  const branches = new Set(all.map((s) => s.branch_id).filter(Boolean)).size
  return (
    <Page
      title="Students"
      subtitle={
        !query.data
          ? 'Everyone enrolled in your school'
          : director
            ? `${plural(all.length, 'student')} across ${plural(branches, 'branch', 'branches')}`
            : `${plural(all.length, 'student')} in ${branchLabel(user)}`
      }
      actions={
        canOpen(`${home}/add`) && (
          <ButtonLink icon={MdAdd} to={`${home}/add`}>
            Add student
          </ButtonLink>
        )
      }
    >
      <Loaded query={query} loading={<PageLoading stats={4} />}>
        {([, summary, settings]) => {
          const concerns = count(summary.attendance_concerns)
          // Students can still have a grade level that is no longer in the settings.
          const grades = [
            ...new Set([...asTexts(settings.grade_levels), ...all.map((s) => textOr(s.grade_level)).filter(Boolean)]),
          ]
          return (
            <>
              <Grid>
                <Stat label="Enrolled" value={count(summary.enrolled)} note="students" />
                <Stat label="New this term" value={count(summary.new_this_term)} note="joined since the term started" />
                <Stat
                  label="Attendance concerns"
                  value={concerns}
                  pill={concerns > 0 && <Pill tone="danger">below 85%</Pill>}
                  note={concerns === 0 && 'nobody below 85%'}
                />
                <Stat label="Average grade" value={percentText(summary.average_grade)} note="all graded work" />
              </Grid>
              <FilterPills
                label="Grade level"
                options={[['', 'All grades'], ...grades.map((g) => [g, g])]}
                value={grade}
                onChange={setGrade}
              />
              <StudentsTable
                key={grade} // a new filter starts at the first rows again
                title={grade ? `${grade} students` : 'All students'}
                students={all.filter((s) => !grade || s.grade_level === grade)}
                empty="No students here yet."
              />
            </>
          )
        }}
      </Loaded>
    </Page>
  )
}

export function Student() {
  const { studentId } = useParams()
  const { canOpen } = useAccess()
  const path = `/students/${studentId}`
  const query = useGet(path)
  const s = asMap(query.data)
  const canEdit = canOpen(`${home}/${studentId}/edit`)
  return (
    <Page
      title={textOr(s.name, 'Student')}
      subtitle={
        query.data &&
        joinText([textOr(s.grade_level, 'No grade level'), branchOf(s), `ID ${textOr(s.student_code, '—')}`])
      }
      parents={[['Students', home]]}
      actions={
        query.data &&
        canEdit && (
          <ButtonLink icon={MdOutlineEdit} to={`${home}/${studentId}/edit`}>
            Edit student
          </ButtonLink>
        )
      }
    >
      <Loaded query={query} loading={<PageLoading stats={4} />}>
        {() => {
          const letter = textOr(s.letter)
          return (
            <>
              <Grid>
                <Stat
                  label="Average grade"
                  value={percentText(s.average_grade)}
                  pill={letter && <Pill>{letter}</Pill>}
                  note={!letter && 'nothing graded yet'}
                />
                <Stat
                  label="Attendance"
                  value={percentText(s.attendance_rate)}
                  pill={<StatusPill status={s.status} />}
                />
                <Stat label="Missing work" value={count(s.missing_work)} note="past the due date" />
                <Stat label="Absences" value={count(s.absences)} note="class days missed" />
              </Grid>
              <Split sides="2-1">
                <Section title="Grades by subject">
                  <Bars empty="No graded work yet.">
                    {asMaps(s.grades_by_subject).map((g, i) => (
                      <BarRow
                        key={i}
                        label={textOr(g.subject)}
                        progress={(asNum(g.average) ?? 0) / 100}
                        value={percentText(g.average)}
                      />
                    ))}
                  </Bars>
                </Section>
                <div className="space-y-4.5">
                  <Guardian s={s} canEdit={canEdit} />
                  <Account s={s} canEdit={canEdit} path={path} />
                </div>
              </Split>
            </>
          )
        }}
      </Loaded>
    </Page>
  )
}

function Guardian({ s, canEdit }) {
  const email = textOr(s.guardian_email)
  const phone = textOr(s.guardian_phone)
  return (
    <Section title="Guardian">
      {email || phone ? (
        <dl className="space-y-3.5">
          <Info label="Email">{email}</Info>
          <Info label="Phone">{phone}</Info>
        </dl>
      ) : (
        <Note>No guardian contact saved.</Note>
      )}
      <div className="mt-4">
        {email ? (
          <a
            href={`mailto:${email}`}
            className="inline-flex min-h-control items-center rounded-control bg-primary-soft px-4 text-body font-semibold text-primary-text hover:brightness-95"
          >
            Email guardian
          </a>
        ) : (
          canEdit && (
            <ButtonLink kind="soft" to={`${home}/${s.id}/edit`}>
              Add guardian email
            </ButtonLink>
          )
        )}
      </div>
    </Section>
  )
}

function Account({ s, canEdit, path }) {
  const { busy, run } = useAction()
  const [setting, setSetting] = useState(false)
  const active = Boolean(s.email_verified_at)
  const invited = isInvitePending(s)
  const canInvite = canEdit && !active && Boolean(ownEmail(s) || textOr(s.guardian_email))
  return (
    <Section title="ClassMaster account">
      <dl className="space-y-3.5">
        <Info label="Signs in with">{ownEmail(s) || textOr(s.student_code)}</Info>
        <Info label="Status">
          {active ? 'Active' : invited ? `Invited ${midSentence(agoText(s.invited_at))}` : 'Not signed in yet'}
        </Info>
      </dl>
      {canEdit && (
        <div className="mt-4 flex flex-wrap gap-2.5">
          {canInvite && (
            <Button kind="soft" busy={busy} onClick={() => void run(() => api.post(`${path}/invite`), 'Invite sent.')}>
              {invited ? 'Send invite again' : 'Send invite'}
            </Button>
          )}
          <Button kind="soft" onClick={() => setSetting(true)}>
            Set a new password
          </Button>
        </div>
      )}
      {setting && <SetPassword name={textOr(s.name)} path={path} onClose={() => setSetting(false)} />}
    </Section>
  )
}

export function NewStudent() {
  const query = together(useGet('/branches'), useGet('/settings/school'))
  return (
    <Page narrow title="Add student" parents={[['Students', home]]}>
      <Loaded query={query}>
        {([branches, settings]) => (
          <StudentForm branches={asMaps(branches)} schoolGrades={asTexts(settings.grade_levels)} />
        )}
      </Loaded>
    </Page>
  )
}

export function EditStudent() {
  const { studentId } = useParams()
  const student = useGet(`/students/${studentId}`)
  const query = together(useGet('/branches'), useGet('/settings/school'), student)
  return (
    <Page
      narrow
      title="Edit student"
      parents={[
        ['Students', home],
        [textOr(student.data?.name, 'Student'), `${home}/${studentId}`],
      ]}
    >
      <Loaded query={query}>
        {([branches, settings, s]) => (
          <StudentForm branches={asMaps(branches)} schoolGrades={asTexts(settings.grade_levels)} old={s} />
        )}
      </Loaded>
    </Page>
  )
}

function StudentForm({ branches, schoolGrades, old }) {
  const leave = useLeave()
  const back = old ? `${home}/${old.id}` : home
  /** Once the account is in use, only the student can change its email. */
  const locked = Boolean(old?.email_verified_at)
  const form = useForm(
    {
      first: textOr(old?.first_name),
      last: textOr(old?.last_name),
      grade: textOr(old?.grade_level),
      branch: String(asInt(old?.branch_id) ?? (branches.length === 1 ? branches[0].id : '')),
      email: ownEmail(old),
      password: '',
      guardianEmail: textOr(old?.guardian_email),
      guardianPhone: textOr(old?.guardian_phone),
    },
    {
      first: need('Enter the first name.'),
      last: need('Enter the last name.'),
      grade: need('Choose a grade level.'),
      branch: need('Choose a branch.'),
      email: checkEmail,
      password: old ? undefined : checkNewPassword,
      guardianEmail: checkEmail,
    },
  )
  /** What a branch offers, or everything the school has when the branch has no list of its own. */
  const gradesOf = (branch) => {
    const own = asTexts(branches.find((b) => String(b.id) === branch)?.grade_levels)
    return [...new Set([...(own.length ? own : schoolGrades), ...(old?.grade_level ? [textOr(old.grade_level)] : [])])]
  }
  const save = form.submit(async (v) => {
    const body = {
      first_name: v.first.trim(),
      last_name: v.last.trim(),
      grade_level: v.grade,
      branch_id: Number(v.branch),
      ...(!locked && { email: v.email.trim() || null }),
      guardian_email: v.guardianEmail.trim() || null,
      guardian_phone: v.guardianPhone.trim() || null,
    }
    if (old) {
      await api.patch(`/students/${old.id}`, body)
      return () => leave(back, 'Student saved.')
    }
    const created = await api.post('/students', { ...body, password: v.password })
    const name = v.email.trim() || `student number ${created.student_code}`
    return () =>
      leave(back, `${body.first_name} ${body.last_name} can now sign in with ${name} and the password you chose.`)
  })
  return (
    <Card className="p-5">
      <Form form={form} onSubmit={save}>
        <Pair>
          <TextField label="First name" autoComplete="off" {...form.field('first')} />
          <TextField label="Last name" autoComplete="off" {...form.field('last')} />
        </Pair>
        <Pair>
          <Select
            label="Grade level"
            hint="Choose"
            options={gradesOf(form.values.branch).map((g) => [g, g])}
            {...form.field('grade')}
          />
          <Select
            label="Branch"
            hint="Choose"
            options={branchOptions(branches)}
            {...form.field('branch')}
            onChange={(branch) =>
              form.set({ branch, ...(!gradesOf(branch).includes(form.values.grade) && { grade: '' }) })
            }
          />
        </Pair>
        <TextField
          label="Student email (optional)"
          type="email"
          autoComplete="off"
          disabled={locked}
          help={
            locked
              ? 'The account is in use, so only the student can change this.'
              : 'Leave empty to sign in with a student number.'
          }
          {...form.field('email')}
        />
        {!old && (
          <TextField
            password
            label="Password"
            autoComplete="new-password"
            help={firstPasswordHelp}
            {...form.field('password')}
          />
        )}
        <Pair>
          <TextField
            label="Guardian email (optional)"
            type="email"
            hint="guardian@email.com"
            autoComplete="off"
            {...form.field('guardianEmail')}
          />
          <TextField label="Guardian phone (optional)" type="tel" autoComplete="off" {...form.field('guardianPhone')} />
        </Pair>
        <FormEnd form={form} action={old ? 'Save changes' : 'Add student'} onCancel={() => leave(back)} />
      </Form>
    </Card>
  )
}
