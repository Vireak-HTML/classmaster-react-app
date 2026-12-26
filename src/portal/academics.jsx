import { MdAdd, MdArrowDownward } from 'react-icons/md'
import { useParams } from 'react-router'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { need } from '@/lib/checks'
import { asInt, asMap, asMaps, asNum, textOr } from '@/lib/json'
import { branchLabel } from '@/lib/portal'
import { percentText } from '@/lib/text'
import { fromTimeField, weekdays } from '@/lib/time'
import { timeChecks } from '@/school/class-forms'
import { Card, EmptyNote } from '@/ui/basics'
import { ButtonLink } from '@/ui/button'
import { ChoicePills, Field, Select, TextField } from '@/ui/fields'
import { Form, useForm, useLeave } from '@/ui/form'
import { Loaded, together } from '@/ui/states'
import { GradeChart } from './charts'
import { ExportButton } from './export'
import { BarRow, Bars, branchOf, FormEnd, Page, PageLoading, Pair, Records, Section, Split, useAccess } from './parts'

const home = '/director/academics'

export function Academics() {
  const { user, director, can, canOpen } = useAccess()
  const query = useGet('/academics')
  return (
    <Page
      title="Academics"
      subtitle={director ? 'Performance across branches' : `Performance in ${branchLabel(user)}`}
      actions={
        <>
          {can('export_reports') && <ExportButton kind="soft" type="academics" label="Export" />}
          {canOpen(`${home}/classes/add`) && (
            <ButtonLink icon={MdAdd} to={`${home}/classes/add`}>
              Create class
            </ButtonLink>
          )}
        </>
      }
    >
      <Loaded query={query} loading={<PageLoading />}>
        {(data) => (
          <>
            <Split sides="1-1">
              <Section title="Average grade by subject">
                <Bars empty="No graded work yet.">
                  {asMaps(data.average_by_subject).map((s, i) => (
                    <BarRow
                      key={i}
                      label={textOr(s.subject)}
                      progress={(asNum(s.average) ?? 0) / 100}
                      value={percentText(s.average)}
                    />
                  ))}
                </Bars>
              </Section>
              <GradeChart grades={data.grade_distribution} />
            </Split>
            <SubjectTable branches={asMaps(data.by_branch)} />
          </>
        )}
      </Loaded>
    </Page>
  )
}

function SubjectTable({ branches }) {
  const averages = branches.map((b) => new Map(asMaps(b.subjects).map((s) => [textOr(s.subject), asNum(s.average)])))
  const subjects = [...new Set(averages.flatMap((a) => [...a.keys()]))].sort()
  /** The lowest branch in each subject is marked, with an arrow as well as in red. */
  const cell = (subject, i) => {
    const value = averages[i].get(subject) ?? null
    const known = averages.map((a) => a.get(subject)).filter((v) => v != null)
    const lowest = Math.min(...known)
    if (value === null || value !== lowest || lowest === Math.max(...known)) return percentText(value)
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-danger">
        <MdArrowDownward aria-hidden className="size-3.5" />
        {percentText(value)}
        <span className="sr-only">, the lowest</span>
      </span>
    )
  }
  return (
    <Records
      title="Subject average by branch"
      empty="No graded work yet."
      rows={subjects.map((subject) => ({ id: subject }))}
      columns={[
        { title: 'Subject', cell: (row) => row.id },
        ...branches.map((b, i) => ({ title: textOr(b.branch), cell: (row) => cell(row.id, i), end: true })),
      ]}
    />
  )
}

// ── A new class ──────────────────────────────────────────────────────────────

export function AddClass() {
  const staff = useGet('/staff')
  return (
    <Page narrow title="Create class" parents={[['Academics', home]]}>
      <Loaded query={staff}>{(people) => <ClassForm staff={asMaps(people)} back={home} />}</Loaded>
    </Page>
  )
}

/** An approved class request fills in the form, and allows a manager to create the class. */
export function RequestedClass() {
  const { approvalId } = useParams()
  const back = '/director/approvals'
  return (
    <Page narrow title="Create class" parents={[['Approvals', back]]}>
      <Loaded query={together(useGet('/staff'), useGet('/approvals'))}>
        {([staff, approvals]) => {
          const approval = asMaps(approvals).find((a) => String(a.id) === approvalId)
          if (!approval) return <EmptyNote>This request was not found.</EmptyNote>
          return (
            <ClassForm
              staff={asMaps(staff).filter((s) => asInt(s.branch_id) === asInt(approval.branch_id))}
              approval={approval}
              back={back}
            />
          )
        }}
      </Loaded>
    </Page>
  )
}

function ClassForm({ staff, approval, back }) {
  const { director } = useAccess()
  const leave = useLeave()
  const teachers = staff.filter((s) => s.role === 'teacher')
  const form = useForm(
    { name: textOr(approval?.position_or_subject), subject: '', teacher: '', room: '', days: [], starts: '', ends: '' },
    {
      name: need('Enter a class name.'),
      subject: need('Enter a subject.'),
      teacher: need('Choose a teacher.'),
      ...timeChecks('class', true),
    },
  )
  const { days } = form.values
  const save = form.submit(async (v) => {
    const name = v.name.trim()
    const starts = fromTimeField(v.starts)
    const ends = fromTimeField(v.ends)
    const created = asMap(
      await api.post('/classes', {
        name,
        subject: v.subject.trim(),
        teacher_id: Number(v.teacher),
        ...(v.room.trim() && { room: v.room.trim() }),
        ...(starts && { starts_at: starts }),
        ...(ends && { ends_at: ends }),
        ...(v.days.length > 0 && { repeat_days: weekdays.filter((d) => v.days.includes(d)) }),
        ...(approval && { approval_id: approval.id }),
      }),
    )
    return () => leave(back, `${name} was created. Students can join with the code ${created.class_code}.`)
  })
  return (
    <Card className="p-5">
      <Form form={form} onSubmit={save}>
        <Pair>
          <TextField label="Class name" hint="e.g. Grade 9 Biology" {...form.field('name')} />
          <TextField label="Subject" hint="e.g. Biology" {...form.field('subject')} />
        </Pair>
        <Pair>
          <Select
            label="Teacher"
            hint={teachers.length ? 'Choose' : 'Add a teacher first'}
            options={teachers.map((t) => [
              String(t.id),
              director ? `${textOr(t.name)} (${branchOf(t)})` : textOr(t.name),
            ])}
            {...form.field('teacher')}
          />
          <TextField label="Room (optional)" hint="e.g. B12" {...form.field('room')} />
        </Pair>
        <Field id="days" label="Days (optional)" group>
          <ChoicePills
            label="Days"
            options={weekdays.map((d) => [d, d])}
            selected={days}
            onPick={(d) => form.set({ days: days.includes(d) ? days.filter((x) => x !== d) : [...days, d] })}
          />
        </Field>
        <Pair>
          <TextField label="Starts at (optional)" type="time" {...form.field('starts')} />
          <TextField label="Ends at (optional)" type="time" {...form.field('ends')} />
        </Pair>
        <FormEnd form={form} action="Create class" onCancel={() => leave(back)} />
      </Form>
    </Card>
  )
}
