import { useState } from 'react'
import { MdAdd, MdMoreVert, MdOutlineAssignment } from 'react-icons/md'
import { useNavigate, useParams } from 'react-router'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { isTeacher, useUser } from '@/api/session'
import { checkLink, need } from '@/lib/checks'
import { asBool, asInt, asMap, asMaps, asNum, textOr } from '@/lib/json'
import { dueText, ownSubmission, workDueText, workStatus } from '@/lib/school'
import { joinText, numberText, plural } from '@/lib/text'
import { agoText, isoLocal, midSentence, momentText, parseTime, plusDays } from '@/lib/time'
import { Avatar, Card, CoverLink, EmptyNote, ListCard, Note, Notice, Pill, Row, SectionTitle } from '@/ui/basics'
import { Button, IconButton } from '@/ui/button'
import { choose, confirm, Dialog } from '@/ui/dialog'
import { FilterPills, SwitchRow, TextArea, TextField } from '@/ui/fields'
import { AttachedLinks, FileField, hasLinks } from '@/ui/files'
import { Form, FormProblem, SubmitButton, useAction, useForm, useLeave } from '@/ui/form'
import { Loaded, Loading } from '@/ui/states'
import { showMessage } from '@/ui/toast'
import { CardGrid, ClassPage, classFrom, QuoteBox, StatTile, Stats, useClass, WorkPill } from './parts'
import { Page, useHome } from './shell'

export const Assignments = () => (isTeacher(useUser()) ? <TeacherAssignments /> : <StudentAssignments />)
export const AssignmentPage = () => (isTeacher(useUser()) ? <Submissions /> : <SubmitWork />)

// ── Teacher: the assignments of a class ──────────────────────────────────────

const toGrade = (a) => asInt(a.to_grade_count) ?? 0
const turnedIn = (a) => asInt(a.turned_in_count) ?? 0
const studentsOf = (a) => asInt(asMap(a.school_class).students_count) ?? 0

/** Work stays active until it is past due and nothing waits for a grade. */
function groupOf(a) {
  if (a.status === 'draft') return 'drafts'
  const due = parseTime(a.due_at)
  return due && due < new Date() && toGrade(a) === 0 ? 'past' : 'active'
}
const emptyText = {
  active: 'Give your class something to work on.',
  drafts: 'Assignments you save as a draft appear here.',
  past: 'Assignments that are past due and fully graded appear here.',
}

function TeacherAssignments() {
  const { id } = useClass()
  const query = useGet('/assignments', { school_class_id: id })
  const [group, setGroup] = useState('active')
  return (
    <ClassPage
      title="Assignments"
      primary={{ label: 'New assignment', icon: MdAdd, to: `/teacher/classes/${id}/assignments/new` }}
    >
      {() => (
        <Loaded query={query}>
          {(data) => {
            const all = asMaps(data)
            const list = (g) => all.filter((a) => groupOf(a) === g)
            const sum = (n) => all.reduce((total, a) => total + n(a), 0)
            const shown = list(group)
            return (
              <>
                <Stats>
                  <StatTile value={sum(toGrade)} label="To grade" />
                  <StatTile value={sum((a) => turnedIn(a) - toGrade(a))} label="Graded" tone="success" />
                </Stats>
                <FilterPills
                  label="Show"
                  options={[
                    ['active', 'Active'],
                    ['drafts', 'Drafts'],
                    ['past', 'Past'],
                  ].map(([g, name]) => [g, `${name} ${list(g).length}`])}
                  value={group}
                  onChange={setGroup}
                />
                {shown.length === 0 && (
                  <EmptyNote
                    title={all.length === 0 ? 'No assignments yet' : 'Nothing here'}
                    icon={MdOutlineAssignment}
                  >
                    {emptyText[group]}
                  </EmptyNote>
                )}
                <CardGrid>
                  {shown.map((a) => (
                    <AssignmentCard key={a.id} a={a} group={group} classId={id} />
                  ))}
                </CardGrid>
              </>
            )
          }}
        </Loaded>
      )}
    </ClassPage>
  )
}

function AssignmentCard({ a, group, classId }) {
  const navigate = useNavigate()
  const { busy, run } = useAction()
  const draft = group === 'drafts'
  const due = parseTime(a.due_at)
  const urgent = group === 'active' && due && due < plusDays(new Date(), 1)
  const students = studentsOf(a)
  const edit = `/teacher/classes/${classId}/assignments/${a.id}/edit`

  const menu = async () => {
    const published = a.status === 'published'
    const options = [['edit', 'Edit']]
    if (published && turnedIn(a) < students) options.push(['remind', 'Remind students who have not turned it in'])
    if (published && turnedIn(a) === 0) options.push(['draft', 'Move back to drafts'])
    if (draft) options.push(['publish', 'Publish now'])
    const action = await choose({ title: textOr(a.title), options })
    if (action === 'edit') navigate(edit)
    if (action === 'remind') await remind(a.id, run)
    if (action === 'draft') await run(() => api.patch(`/assignments/${a.id}`, { status: 'draft' }), 'Moved to drafts.')
    if (action === 'publish')
      await run(() => api.patch(`/assignments/${a.id}`, { status: 'published' }), 'Assignment published.')
  }

  return (
    <Card className="flex flex-col p-4 transition-shadow hover:shadow-md">
      <div className="flex items-start gap-1">
        <h3 className="min-w-0 grow pt-1.5 text-heading wrap-anywhere">
          <CoverLink to={draft ? edit : `/teacher/assignments/${a.id}`}>{textOr(a.title)}</CoverLink>
        </h3>
        <IconButton
          label={`More for ${textOr(a.title)}`}
          icon={MdMoreVert}
          disabled={busy}
          onClick={() => void menu()}
          className="z-1 -mt-1 -mr-2 text-muted"
        />
      </div>
      <div className="mt-auto space-y-2">
        <Note className={urgent ? 'text-danger' : 'text-muted'}>
          {joinText([dueText(a.due_at), `${numberText(a.points)} points`])}
        </Note>
        {draft ? (
          <Note>Last edited {midSentence(agoText(a.updated_at))}</Note>
        ) : (
          <>
            <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-track">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${students ? Math.min(100, (100 * turnedIn(a)) / students) : 0}%` }}
              />
            </div>
            <Note>
              {joinText([`${turnedIn(a)}/${students} turned in`, toGrade(a) > 0 && `${toGrade(a)} to grade`])}
            </Note>
          </>
        )}
      </div>
    </Card>
  )
}

const remind = (id, run) =>
  run(async () => {
    const result = asMap(await api.post(`/assignments/${id}/remind-missing`))
    showMessage(`${plural(asInt(result.reminded_count) ?? 0, 'student')} reminded.`)
  })

// ── Teacher: creating and changing an assignment ─────────────────────────────

export const NewAssignment = () => (
  <ClassPage narrow form title="New Assignment">
    {(c) => <AssignmentForm c={c} />}
  </ClassPage>
)
export function EditAssignment() {
  const { assignmentId } = useParams()
  const query = useGet(`/assignments/${assignmentId}`)
  return (
    <ClassPage narrow form title="Edit Assignment">
      {(c) => <Loaded query={query}>{(a) => <AssignmentForm c={c} old={a} />}</Loaded>}
    </ClassPage>
  )
}

function AssignmentForm({ c, old }) {
  const leave = useLeave()
  const published = old?.status === 'published'
  const oldDue = parseTime(old?.due_at)
  const form = useForm(
    {
      title: textOr(old?.title),
      instructions: textOr(old?.instructions),
      points: textOr(old?.points, '100'),
      due: oldDue ? isoLocal(oldDue) : '',
      file: textOr(old?.attachment_url) || null,
      doc: textOr(old?.google_doc_url),
      allowLate: asBool(old?.allow_late_submissions ?? c.allow_late_submissions ?? true),
      notify: asBool(old?.notify_students ?? c.notify_on_assignments ?? true),
    },
    {
      title: need('Enter a title.'),
      points: (text) => (/^\d+$/.test(text.trim()) && Number(text) >= 1 ? undefined : 'Enter 1 or more.'),
      doc: checkLink,
    },
  )
  const { due, file, allowLate, notify } = form.values
  const nextWeek = plusDays(new Date(), 7)

  const save = (status) =>
    form.submit(async (v) => {
      const dueAt = parseTime(v.due)
      const body = {
        title: v.title.trim(),
        instructions: v.instructions.trim(),
        points: Number(v.points),
        due_at: dueAt?.toISOString() ?? null,
        attachment_url: v.file,
        google_doc_url: v.doc.trim() || null,
        allow_late_submissions: v.allowLate,
        notify_students: v.notify,
        status,
      }
      if (old) await api.patch(`/assignments/${old.id}`, body)
      else await api.post('/assignments', { ...body, school_class_id: c.id })
      return () =>
        leave(
          `/teacher/classes/${c.id}/assignments`,
          status === 'draft' ? 'Draft saved.' : published ? 'Assignment updated.' : 'Assignment published.',
        )
    })

  const publish = (event) => {
    event?.preventDefault()
    const dueAt = parseTime(due)
    // A draft may keep a date that has passed, but students can't get work that is already due.
    if (!published && dueAt && dueAt < new Date()) {
      form.setProblem('The due date has already passed. Choose a later one.')
      return Promise.resolve()
    }
    return save('published')()
  }

  return (
    <Form form={form} onSubmit={publish} className="space-y-5">
      <TextField label="Title" hint="e.g. Photosynthesis Essay" {...form.field('title')} />
      <TextArea
        label="Instructions (optional)"
        hint="What should students do?"
        rows={4}
        {...form.field('instructions')}
      />
      <div className="grid gap-5 sm:grid-cols-[8rem_1fr]">
        <TextField label="Points" inputMode="numeric" {...form.field('points')} />
        <TextField
          label="Due (optional)"
          type="datetime-local"
          {...form.field('due')}
          help={
            <span className="flex flex-wrap gap-x-3">
              <button
                type="button"
                className="py-1 font-semibold text-primary-text hover:underline"
                onClick={() =>
                  form.set({
                    due: isoLocal(new Date(nextWeek.getFullYear(), nextWeek.getMonth(), nextWeek.getDate(), 23, 59)),
                  })
                }
              >
                In a week
              </button>
              {due && (
                <button
                  type="button"
                  className="py-1 font-semibold text-primary-text hover:underline"
                  onClick={() => form.set({ due: '' })}
                >
                  No due date
                </button>
              )}
            </span>
          }
        />
      </div>
      <SectionTitle title="Attachment (optional)" />
      <FileField value={file} onChange={(url) => form.set({ file: url })} />
      <TextField label="Google Doc link" type="url" hint="https://docs.google.com/…" {...form.field('doc')} />
      <ListCard>
        <SwitchRow title="Allow late submissions" checked={allowLate} onChange={(on) => form.set({ allowLate: on })} />
        {!published && (
          <SwitchRow
            title="Notify students when published"
            checked={notify}
            onChange={(on) => form.set({ notify: on })}
          />
        )}
      </ListCard>
      <FormProblem form={form} />
      <div className="flex gap-3 *:grow md:justify-end md:*:grow-0">
        {!published && (
          <Button kind="soft" disabled={form.busy} onClick={() => void save('draft')()}>
            Save draft
          </Button>
        )}
        <SubmitButton form={form}>{published ? 'Save changes' : 'Publish'}</SubmitButton>
      </div>
    </Form>
  )
}

// ── Teacher: what students turned in ─────────────────────────────────────────

const filterOf = (w) => (w.status === 'missing' ? 'missing' : w.status === 'graded' ? 'graded' : 'to_grade')

/** The assignment of this page and the class it is for. */
function useAssignment() {
  const id = useParams().assignmentId
  const query = useGet(`/assignments/${id}`)
  const classes = useGet('/classes')
  const assignment = asMap(query.data)
  const classId = assignment.school_class_id
  return { id, query, assignment, classId, className: textOr(classFrom(classes.data, classId)?.name) }
}

function Submissions() {
  const { id, query, assignment, classId, className } = useAssignment()
  const submissions = useGet(`/assignments/${id}/submissions`)
  const { busy, run } = useAction()
  const [filter, setFilter] = useState('all')
  const [grading, setGrading] = useState(null)
  const work = asMaps(submissions.data)
  const count = (f) => work.filter((w) => filterOf(w) === f).length
  const missing = count('missing')

  return (
    <Page
      title="Submissions"
      subtitle={className}
      back={classId ? `/teacher/classes/${classId}/assignments` : '/teacher/classes'}
      bottom={
        missing > 0 && (
          <Button kind="soft" busy={busy} onClick={() => void remind(id, run)}>
            Remind missing students ({missing})
          </Button>
        )
      }
    >
      <Loaded query={query}>
        {() => (
          <Loaded query={submissions}>
            {() => (
              <>
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 grow">
                    <h2 className="text-xl font-semibold wrap-anywhere">{textOr(assignment.title)}</h2>
                    <Note>{joinText([dueText(assignment.due_at), `${numberText(assignment.points)} points`])}</Note>
                  </div>
                </div>
                <Stats>
                  <StatTile value={work.length - missing} label="Turned in" />
                  <StatTile value={missing} label="Not turned in" tone="danger" />
                  <StatTile value={count('graded')} label="Graded" tone="success" />
                </Stats>
                <FilterPills
                  label="Show"
                  options={[
                    ['all', `All ${work.length}`],
                    ['to_grade', `To grade ${count('to_grade')}`],
                    ['graded', `Graded ${count('graded')}`],
                    ['missing', `Not turned in ${missing}`],
                  ]}
                  value={filter}
                  onChange={setFilter}
                />
                <SubmissionList
                  work={work.filter((w) => filter === 'all' || filterOf(w) === filter)}
                  points={assignment.points}
                  empty={work.length === 0}
                  onGrade={setGrading}
                />
              </>
            )}
          </Loaded>
        )}
      </Loaded>
      {grading && (
        <GradeWork work={grading} points={asNum(assignment.points) ?? 100} onClose={() => setGrading(null)} />
      )}
    </Page>
  )
}

function SubmissionList({ work, points, empty, onGrade }) {
  if (work.length === 0)
    return <Note className="text-center text-muted">{empty ? 'This class has no students yet.' : 'Nobody here.'}</Note>
  return (
    <ListCard>
      {work.map((w, i) => {
        const student = asMap(w.student)
        const group = filterOf(w)
        const at = parseTime(w.submitted_at)
        return (
          <Row
            key={textOr(student.id, String(i))}
            leading={<Avatar name={student.name} url={student.avatar_url} />}
            title={textOr(student.name, 'Student')}
            subtitle={
              group === 'missing'
                ? 'Not turned in'
                : joinText([w.status === 'late' && 'Late', at ? momentText(at) : 'Turned in'])
            }
            end={<WorkPill status={group === 'to_grade' ? 'to_grade' : w.status} score={w.score} points={points} />}
            onClick={group === 'missing' ? undefined : () => onGrade(w)}
          />
        )
      })}
    </ListCard>
  )
}

/** Some keyboards have a comma for decimals. */
const asScore = (text) => asNum(text.trim().replace(',', '.'))

function GradeWork({ work, points, onClose }) {
  const form = useForm(
    {
      score: work.score === null || work.score === undefined ? '' : numberText(work.score),
      feedback: textOr(work.feedback),
    },
    {
      score: (text) => {
        const score = asScore(text)
        return score === null || score < 0 || score > points
          ? `Enter a score from 0 to ${numberText(points)}.`
          : undefined
      },
    },
  )
  const save = form.submit(async (v) => {
    await api.post(`/submissions/${work.id}/grade`, { score: asScore(v.score), feedback: v.feedback.trim() })
    return () => {
      onClose()
      showMessage('Grade saved.')
    }
  })
  const note = textOr(work.note_to_teacher)
  return (
    <Dialog isForm title={textOr(asMap(work.student).name, 'Student')} onClose={onClose}>
      <Form form={form} onSubmit={save} guard={false}>
        <AttachedLinks source={work} />
        {note && <QuoteBox from="Note from the student">{note}</QuoteBox>}
        <TextField
          label={`Score out of ${numberText(points)}`}
          hint={`0–${numberText(points)}`}
          inputMode="decimal"
          autoFocus
          {...form.field('score')}
        />
        <TextArea
          label="Feedback (optional)"
          hint="What went well, and what is next?"
          rows={3}
          {...form.field('feedback')}
        />
        <FormProblem form={form} />
        <SubmitButton form={form} wide>
          Save grade
        </SubmitButton>
      </Form>
    </Dialog>
  )
}

// ── Student: the assignments of a class ──────────────────────────────────────

function StudentAssignments() {
  const { id } = useClass()
  const query = useGet('/assignments', { school_class_id: id })
  return (
    <ClassPage title="Assignments">
      {() => (
        <Loaded query={query}>
          {(data) => {
            const due = (a) => parseTime(a.due_at)?.getTime() ?? Infinity
            // Overdue work is listed first because it was due first.
            const all = asMaps(data).sort((a, b) => (due(a) === due(b) ? 0 : due(a) - due(b)))
            const list = (...statuses) => all.filter((a) => statuses.includes(workStatus(a)))
            const toDo = list('to_do', 'missing')
            const submitted = list('turned_in', 'late')
            const graded = list('graded').reverse()
            const overdue = list('missing').length
            if (all.length === 0) {
              return (
                <EmptyNote title="No assignments yet" icon={MdOutlineAssignment}>
                  Work your teacher gives this class appears here.
                </EmptyNote>
              )
            }
            return (
              <div className="grid items-start gap-6 lg:grid-cols-2">
                <section className="space-y-3">
                  <SectionTitle title="To do" action={overdue > 0 && <Pill tone="danger">{overdue} overdue</Pill>} />
                  {toDo.length === 0 ? <Note>You are all caught up.</Note> : <WorkList work={toDo} />}
                </section>
                {(submitted.length > 0 || graded.length > 0) && (
                  <div className="space-y-6">
                    {submitted.length > 0 && (
                      <section className="space-y-3">
                        <SectionTitle title="Submitted" subtitle="Waiting for a grade" />
                        <WorkList work={submitted} />
                      </section>
                    )}
                    {graded.length > 0 && (
                      <section className="space-y-3">
                        <SectionTitle title="Graded" />
                        <WorkList work={graded} />
                      </section>
                    )}
                  </div>
                )}
              </div>
            )
          }}
        </Loaded>
      )}
    </ClassPage>
  )
}

function workLine(a) {
  const status = workStatus(a)
  const submission = ownSubmission(a)
  if (status === 'missing' && !asBool(a.allow_late_submissions))
    return 'Closed. Your teacher does not accept late work.'
  if (status === 'missing' || status === 'to_do') return workDueText(a)
  if (status === 'graded') return textOr(submission?.feedback, 'Graded')
  const at = parseTime(submission?.submitted_at)
  return at ? `Submitted ${midSentence(momentText(at))}` : 'Submitted'
}

const WorkList = ({ work }) => (
  <ListCard>
    {work.map((a) => {
      const submission = ownSubmission(a)
      return (
        <Row
          key={a.id}
          title={textOr(a.title)}
          subtitle={workLine(a)}
          subtitleTone={workStatus(a) === 'missing' ? 'danger' : undefined}
          end={
            submission ? (
              <WorkPill status={workStatus(a)} score={submission.score} points={a.points} />
            ) : (
              `${numberText(a.points)} pts`
            )
          }
          to={`/student/assignments/${a.id}`}
        />
      )
    })}
  </ListCard>
)

// ── Student: one assignment, turning it in and taking it back ────────────────

function SubmitWork() {
  const home = useHome()
  const { query, assignment: a, classId, className } = useAssignment()
  const { busy, run } = useAction()
  const submission = ownSubmission(a)
  const overdue = workStatus(a) === 'missing'
  const closed = overdue && !asBool(a.allow_late_submissions)

  const unsubmit = async () => {
    const sure = await confirm({
      title: 'Unsubmit this work?',
      message: 'Your teacher will no longer see it. If you submit again after the due date it is marked as late.',
      action: 'Unsubmit',
      cancel: 'Keep it',
    })
    if (sure) await run(() => api.delete(`/assignments/${a.id}/submit`), 'Work taken back. You can submit it again.')
  }

  return (
    <Page
      title={submission ? 'Your Work' : 'Submit Work'}
      subtitle={className}
      back={classId ? `${home}/classes/${classId}/assignments` : `${home}/classes`}
    >
      <Loaded query={query} loading={<Loading blocks={['h-32', 'h-48']} />}>
        {() => (
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              <Card>
                <h2 className="text-xl font-semibold wrap-anywhere">{textOr(a.title)}</h2>
                <Note className={overdue ? 'text-danger' : 'text-muted'}>
                  {joinText([workDueText(a), `${numberText(a.points)} points`])}
                </Note>
                {textOr(a.instructions) && (
                  <p className="mt-3 whitespace-pre-line wrap-anywhere">{textOr(a.instructions)}</p>
                )}
              </Card>
              {hasLinks(a, 'attachment_url') && (
                <>
                  <SectionTitle title="From your teacher" />
                  <AttachedLinks source={a} fileKey="attachment_url" />
                </>
              )}
            </div>
            <div className="space-y-4">
              <SectionTitle title="Your work" />
              {submission ? (
                <>
                  <Submitted submission={submission} points={a.points} />
                  {submission.status !== 'graded' && (
                    <Button kind="soft" wide busy={busy} onClick={() => void unsubmit()}>
                      Unsubmit
                    </Button>
                  )}
                </>
              ) : closed ? (
                <Notice>This assignment is closed. Your teacher does not accept late work for it.</Notice>
              ) : (
                <WorkForm a={a} overdue={overdue} />
              )}
            </div>
          </div>
        )}
      </Loaded>
    </Page>
  )
}

function Submitted({ submission, points }) {
  const at = parseTime(submission.submitted_at)
  const feedback = textOr(submission.feedback)
  const note = textOr(submission.note_to_teacher)
  return (
    <>
      <ListCard>
        <Row
          title="Submitted"
          subtitle={at && momentText(at)}
          end={<WorkPill status={submission.status} score={submission.score} points={points} />}
        />
      </ListCard>
      {feedback && <QuoteBox from="Feedback">{feedback}</QuoteBox>}
      <AttachedLinks source={submission} />
      {note && <QuoteBox from="Your note">{note}</QuoteBox>}
    </>
  )
}

function WorkForm({ a, overdue }) {
  const form = useForm(
    { file: null, link: '', note: '' },
    { link: (text, v) => (!text.trim() && !v.file ? 'Upload a file or paste a Google Doc link.' : checkLink(text, v)) },
  )
  const submit = form.submit(async (v) => {
    await api.post(`/assignments/${a.id}/submit`, {
      file_url: v.file,
      google_doc_url: v.link.trim() || null,
      note_to_teacher: v.note.trim(),
    })
    return () => showMessage('Work submitted.')
  })
  return (
    <Form form={form} onSubmit={submit}>
      <FileField value={form.values.file} onChange={(file) => form.set({ file })} />
      <TextField
        label="Or paste a Google Doc link"
        type="url"
        hint="https://docs.google.com/…"
        help="Share the document so that your teacher can open it."
        {...form.field('link')}
      />
      <TextArea
        label="Note to teacher (optional)"
        hint="Anything your teacher should know?"
        rows={3}
        {...form.field('note')}
      />
      <FormProblem form={form} notice={overdue ? 'This will be marked as late.' : null} />
      <SubmitButton form={form} wide>
        Submit work
      </SubmitButton>
    </Form>
  )
}
