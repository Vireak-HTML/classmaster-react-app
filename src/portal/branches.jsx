import { useState } from 'react'
import { MdAdd, MdOutlineApartment } from 'react-icons/md'
import { useNavigate, useParams } from 'react-router'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { checkEmail, need } from '@/lib/checks'
import { asBool, asMap, asMaps, asNum, asTexts, textOr } from '@/lib/json'
import { moneyText } from '@/lib/portal'
import { joinText, percentText, plural } from '@/lib/text'
import { dateText } from '@/lib/time'
import { Card, CoverLink, EmptyNote, Pill } from '@/ui/basics'
import { Button, ButtonLink } from '@/ui/button'
import { confirm } from '@/ui/dialog'
import { ChoicePills, Field, Select, SwitchRow, TextField } from '@/ui/fields'
import { Form, LeaveGuard, useAction, useForm, useLeave } from '@/ui/form'
import { Loaded, together } from '@/ui/states'
import { showMessage } from '@/ui/toast'
import { FeesChart, isLowCollection } from './charts'
import {
  BarRow,
  Bars,
  count,
  FormEnd,
  Grid,
  Info,
  Page,
  PageLoading,
  Pair,
  Person,
  ProgressBar,
  RecordList,
  RecordRow,
  Records,
  Section,
  Split,
  Stat,
  StatusPill,
  Tabs,
  useAccess,
  withChange,
} from './parts'
import { StudentsTable } from './students'

const home = '/director/branches'

export function Branches() {
  const { canOpen } = useAccess()
  const query = useGet('/branches')
  const mayAdd = canOpen(`${home}/add`)
  return (
    <Page
      title="Branches"
      subtitle={
        query.data ? plural(asMaps(query.data).length, 'branch', 'branches') : 'The places where your school teaches'
      }
      actions={
        mayAdd && (
          <ButtonLink icon={MdAdd} to={`${home}/add`}>
            Add branch
          </ButtonLink>
        )
      }
    >
      <Loaded query={query}>
        {(data) =>
          asMaps(data).length === 0 ? (
            <EmptyNote icon={MdOutlineApartment} title="No branches yet.">
              {mayAdd && 'Add the first one to invite its manager and enroll students.'}
            </EmptyNote>
          ) : (
            <Grid min="two">
              {asMaps(data).map((b) => (
                <BranchCard key={b.id} b={b} />
              ))}
            </Grid>
          )
        }
      </Loaded>
    </Page>
  )
}

function BranchCard({ b }) {
  const students = count(b.students_count)
  const capacity = count(b.student_capacity)
  const numbers = [
    ['Students', `${students} / ${capacity}`],
    ['Teachers', count(b.teachers_count)],
    ['Attendance target', percentText(b.attendance_target ?? 95)],
  ]
  return (
    <Card className="flex flex-col justify-between gap-4.5 p-5 transition-colors hover:border-field">
      <div className="flex items-start gap-3">
        <div className="min-w-0 grow">
          <h2 className="text-heading">
            <CoverLink to={`${home}/${b.id}`}>{textOr(b.name)}</CoverLink>
          </h2>
          <p className="truncate text-detail text-muted">{joinText([b.city, b.address])}</p>
        </div>
        <StatusPill status={b.status} />
      </div>
      <dl className="flex flex-wrap gap-x-7 gap-y-2">
        {numbers.map(([label, value]) => (
          <Info key={label} label={label}>
            {String(value)}
          </Info>
        ))}
      </dl>
      <ProgressBar
        progress={capacity > 0 ? students / capacity : 0}
        color={b.status === 'needs_attention' ? 'danger' : 'primary'}
      />
    </Card>
  )
}

// ── A new branch ─────────────────────────────────────────────────────────────

const presets = ['Branch Manager (default)', 'Limited Access'].map((p) => [p, p])

export function NewBranch() {
  const settings = useGet('/settings/school')
  return (
    <Page title="Add branch" parents={[['Branches', home]]}>
      <Loaded query={settings}>{(data) => <BranchForm grades={asTexts(data.grade_levels)} />}</Loaded>
    </Page>
  )
}

function BranchForm({ grades }) {
  const navigate = useNavigate()
  const leave = useLeave()
  const form = useForm(
    {
      name: '',
      city: '',
      address: '',
      capacity: '500',
      opening: '',
      managerName: '',
      managerEmail: '',
      preset: presets[0][0],
      grades,
    },
    {
      name: need('Enter a name for the branch.'),
      city: need('Enter the city.'),
      address: need('Enter the address.'),
      capacity: (text) =>
        /^\d{1,6}$/.test(text.trim()) && Number(text) > 0 ? undefined : 'Enter how many students fit, as a number.',
      managerEmail: checkEmail,
    },
  )
  const chosen = form.values.grades
  const save = form.submit(async (v) => {
    const name = v.name.trim()
    const created = asMap(
      await api.post('/branches', {
        name,
        city: v.city.trim(),
        address: v.address.trim(),
        student_capacity: Number(v.capacity),
        grade_levels: grades.filter((g) => v.grades.includes(g)),
        permission_preset: v.preset,
        ...(v.opening && { opening_date: v.opening }),
        ...(v.managerEmail.trim() && { manager_email: v.managerEmail.trim() }),
        ...(v.managerName.trim() && { manager_name: v.managerName.trim() }),
      }),
    )
    const email = textOr(asMap(created.manager).email)
    return () => {
      navigate(`${home}/${created.id}`, { replace: true })
      showMessage(
        !email
          ? `${name} was added.`
          : asBool(created.invite_sent)
            ? `${name} was added. We emailed ${email} a link to choose a password and sign in as its manager.`
            : `${name} was added, and ${email} is its manager.`,
      )
    }
  })
  return (
    <Split sides="2-1">
      <Card className="p-5">
        <Form form={form} onSubmit={save}>
          <Pair>
            <TextField label="Branch name" hint="e.g. Kampot" {...form.field('name')} />
            <TextField label="City" {...form.field('city')} />
          </Pair>
          <TextField label="Address" {...form.field('address')} />
          <Pair>
            <TextField label="Student capacity" hint="e.g. 500" inputMode="numeric" {...form.field('capacity')} />
            <TextField label="Opening date (optional)" type="date" {...form.field('opening')} />
          </Pair>
          <Field id="grades" label="Grade levels offered" group>
            <ChoicePills
              label="Grade levels offered"
              options={grades.map((g) => [g, g])}
              selected={chosen}
              onPick={(g) => form.set({ grades: chosen.includes(g) ? chosen.filter((c) => c !== g) : [...chosen, g] })}
            />
          </Field>
          <Pair>
            <TextField label="Branch manager name (optional)" hint="Full name" {...form.field('managerName')} />
            <TextField
              label="Branch manager email (optional)"
              type="email"
              hint="name@school.edu"
              {...form.field('managerEmail')}
            />
          </Pair>
          <Select label="What the manager may do" options={presets} {...form.field('preset')} />
          <FormEnd form={form} action="Create branch" onCancel={() => leave(home)} />
        </Form>
      </Card>
      <Section title="What happens next">
        <RecordList empty="">
          <RecordRow title="Branch is created" subtitle="It appears in Branches right away" end={<Pill>Step 1</Pill>} />
          <RecordRow
            title="Manager is invited"
            subtitle="By email, with a link to choose a password"
            end={<Pill>Step 2</Pill>}
          />
          <RecordRow
            title="Manager completes setup"
            subtitle="Then sends you their first requests"
            end={<Pill>Step 3</Pill>}
          />
        </RecordList>
      </Section>
    </Split>
  )
}

// ── One branch ───────────────────────────────────────────────────────────────

const parts = [
  ['Overview', ''],
  ['Teachers', '/teachers'],
  ['Students', '/students'],
  ['Finance', '/finance'],
  ['Permissions', '/permissions'],
]

/** The pages about one branch share the title and the tabs, and each loads its own part. */
function BranchPage({ children }) {
  const { branchId } = useParams()
  const { canOpen } = useAccess()
  const query = useGet(`/branches/${branchId}`)
  const base = `${home}/${branchId}`
  return (
    <Page
      title={textOr(query.data?.name, 'Branch')}
      parents={[['Branches', home]]}
      actions={query.data && <StatusPill status={query.data.status} />}
      tabs={
        <Tabs
          label="Parts of the branch"
          tabs={parts.filter(([, end]) => canOpen(base + end)).map(([label, end]) => [label, base + end])}
        />
      }
    >
      <Loaded query={query}>{children}</Loaded>
    </Page>
  )
}

export const BranchOverview = () => (
  <BranchPage>
    {(b) => (
      <>
        <Grid>
          <Stat
            label="Students"
            value={count(b.students_count)}
            pill={<Pill>{count(b.student_capacity)} places</Pill>}
          />
          <Stat label="Teachers" value={count(b.teachers_count)} note="teaching staff" />
          <Stat label="Classes" value={count(b.classes_count)} note="in this branch" />
          <Stat label="Attendance target" value={percentText(b.attendance_target ?? 95)} note="of students present" />
        </Grid>
        <Section title="Branch details">
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Info label="City">{textOr(b.city)}</Info>
            <Info label="Address">{textOr(b.address)}</Info>
            <Info label="Opening date">{dateText(b.opening_date)}</Info>
            <Info label="Manager email">{textOr(b.manager_email)}</Info>
            <Info label="Permission preset">
              {b.permission_preset === 'branch_manager_default'
                ? 'Branch Manager (default)'
                : textOr(b.permission_preset)}
            </Info>
            <Info label="Grade levels">{asTexts(b.grade_levels).join(', ')}</Info>
          </dl>
        </Section>
      </>
    )}
  </BranchPage>
)

export function BranchTeachers() {
  const { branchId } = useParams()
  const query = useGet(`/branches/${branchId}/teachers`)
  return (
    <BranchPage>
      {(b) => (
        <Loaded query={query}>
          {(teachers) => (
            <Records
              title={`Teachers in ${textOr(b.name)}`}
              empty="No teachers in this branch yet."
              rows={asMaps(teachers)}
              to={(t) => `/director/staff/${t.id}`}
              columns={[
                { title: 'Teacher', cell: (t) => <Person name={textOr(t.name)} /> },
                { title: 'Subject', cell: (t) => textOr(t.subject, '—') },
                { title: 'Classes', cell: (t) => count(t.classes_count), end: true },
                { title: 'Attendance', cell: (t) => percentText(t.attendance_rate), end: true },
                { title: 'Status', cell: (t) => <StatusPill status={asBool(t.on_leave) ? 'on_leave' : 'active'} /> },
              ]}
            />
          )}
        </Loaded>
      )}
    </BranchPage>
  )
}

export function BranchStudents() {
  const { branchId } = useParams()
  const query = useGet(`/branches/${branchId}/students`)
  return (
    <BranchPage>
      {(b) => (
        <Loaded query={query}>
          {(students) => (
            <StudentsTable
              title={`Students in ${textOr(b.name)}`}
              students={asMaps(students)}
              withBranch={false}
              empty="No students in this branch yet."
            />
          )}
        </Loaded>
      )}
    </BranchPage>
  )
}

export function BranchFinance() {
  const { branchId } = useParams()
  const query = useGet(`/branches/${branchId}/finance`)
  return (
    <BranchPage>
      {() => (
        <Loaded query={query} loading={<PageLoading stats={3} />}>
          {(finance) => (
            <>
              <Grid min="three">
                <Stat label="Fees collected" value={moneyText(finance.collected)} note="all invoices" />
                <Stat label="Outstanding" value={moneyText(finance.outstanding)} note="still to be paid" />
                <Stat
                  label="Collection rate"
                  value={percentText(finance.collection_rate)}
                  note="collected out of billed"
                />
              </Grid>
              <Split sides="1-1">
                <FeesChart months={asMaps(finance.monthly_collected)} />
                <Section title="Fees by grade level">
                  <Bars empty="No invoices for this branch yet.">
                    {asMaps(finance.by_grade_level).map((g, i) => (
                      <BarRow
                        key={i}
                        label={textOr(g.grade_level, 'Not set')}
                        progress={(asNum(g.collection_rate) ?? 0) / 100}
                        value={percentText(g.collection_rate)}
                        color={isLowCollection(g.collection_rate) ? 'danger' : 'primary'}
                      />
                    ))}
                  </Bars>
                </Section>
              </Split>
            </>
          )}
        </Loaded>
      )}
    </BranchPage>
  )
}

export function BranchPermissions() {
  const { branchId } = useParams()
  const { can, director } = useAccess()
  const path = `/branches/${branchId}/permissions`
  const branch = useGet(`/branches/${branchId}`)
  const permissions = useGet(path)
  const { busy, run } = useAction()
  /** Switches that were flipped but not saved yet. */
  const [changes, setChanges] = useState({})
  const canEdit = can('manage_roles_permissions')

  const toggle = (p, on) => setChanges((now) => withChange(now, p.permission_key, on, asBool(p.allowed)))
  const save = async () => {
    // Every key sent here is stored as an override for the branch, so only the changed ones go.
    const list = Object.entries(changes).map(([permission_key, allowed]) => ({ permission_key, allowed }))
    if (
      await run(async () => {
        await api.put(path, { permissions: list })
        await permissions.refetch()
      }, 'Permissions saved.')
    )
      setChanges({})
  }
  const reset = async () => {
    const sure = await confirm({
      title: 'Reset to default?',
      message: `${textOr(branch.data?.name, 'This branch')} will go back to the default Branch Manager permissions.`,
      action: 'Reset',
    })
    if (
      sure &&
      (await run(async () => {
        await api.delete(path)
        await permissions.refetch()
      }, 'Permissions reset to default.'))
    )
      setChanges({})
  }

  return (
    <BranchPage>
      {() => (
        <Loaded query={together(permissions)}>
          {([list]) => {
            const overridden = asMaps(list).some((p) => asBool(p.is_override))
            return (
              <Section
                flush
                title="What the Branch Manager can do here"
                className="overflow-hidden"
                note={
                  !canEdit
                    ? 'Only the School Director can change these.'
                    : !director &&
                      'You can turn off what your branch doesn’t need. Only the School Director can turn it on again.'
                }
                action={overridden && <Pill tone="warning">Differs from the default role</Pill>}
              >
                <LeaveGuard active={Object.keys(changes).length > 0} />
                <div className="divide-y divide-divider border-y border-divider">
                  {asMaps(list).map((p) => (
                    <SwitchRow
                      key={p.permission_key}
                      title={textOr(p.label)}
                      checked={changes[p.permission_key] ?? asBool(p.allowed)}
                      // A manager may only give up permissions. The server refuses the rest too.
                      disabled={!canEdit || busy || !(director || asBool(p.allowed))}
                      onChange={(on) => toggle(p, on)}
                    />
                  ))}
                </div>
                {canEdit && (
                  <div className="flex flex-wrap gap-2.5 p-5">
                    <Button busy={busy} disabled={Object.keys(changes).length === 0} onClick={() => void save()}>
                      Save permissions
                    </Button>
                    {director && (
                      <Button kind="soft" disabled={busy || !overridden} onClick={() => void reset()}>
                        Reset to default
                      </Button>
                    )}
                  </div>
                )}
              </Section>
            )
          }}
        </Loaded>
      )}
    </BranchPage>
  )
}
