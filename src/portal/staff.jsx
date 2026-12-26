import { useState } from 'react'
import { MdAdd, MdMailOutline, MdOutlineEdit } from 'react-icons/md'
import { useParams } from 'react-router'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { checkEmail, checkNewPassword, need } from '@/lib/checks'
import { asBool, asInt, asMap, asMaps, asNum, textOr } from '@/lib/json'
import { branchLabel, isInvitePending, relationName, roleText } from '@/lib/portal'
import { joinText, percentText, plural } from '@/lib/text'
import { dateText } from '@/lib/time'
import { Avatar, Card, EmptyNote } from '@/ui/basics'
import { Button, ButtonLink } from '@/ui/button'
import { confirm } from '@/ui/dialog'
import { FilterPills, Select, TextField } from '@/ui/fields'
import { Form, useAction, useForm, useLeave } from '@/ui/form'
import { Loaded, together } from '@/ui/states'
import {
  branchOf,
  branchOptions,
  count,
  firstPasswordHelp,
  FormEnd,
  Grid,
  Info,
  Page,
  Pair,
  PercentBar,
  Person,
  Records,
  Section,
  SetPassword,
  Split,
  StaffPill,
  Stat,
  StatusPill,
  useAccess,
  useFilter,
} from './parts'

const home = '/director/staff'

export function Staff() {
  const { user, director, canOpen } = useAccess()
  const [branch, setBranch] = useFilter('branch')
  const query = together(useGet('/staff'), useGet('/branches'))
  const staff = asMaps(query.data?.[0])
  const branches = asMaps(query.data?.[1])
  const people = plural(staff.length, 'person', 'people')
  const of = (id) => staff.filter((s) => !id || String(s.branch_id) === id)
  return (
    <Page
      title="Staff"
      subtitle={
        !query.data
          ? 'Teachers, managers and other staff'
          : director
            ? `${people} across ${plural(branches.length, 'branch', 'branches')}`
            : `${people} in ${branchLabel(user)}`
      }
      actions={
        canOpen(`${home}/add`) && (
          <ButtonLink icon={MdAdd} to={`${home}/add`}>
            Add staff
          </ButtonLink>
        )
      }
    >
      <Loaded query={query}>
        {() => (
          <>
            {director && (
              <FilterPills
                label="Branch"
                options={[
                  ['', `All branches (${staff.length})`],
                  ...branchOptions(branches).map(([id, name]) => [id, `${name} (${of(id).length})`]),
                ]}
                value={branch}
                onChange={setBranch}
              />
            )}
            <Records
              key={branch}
              title="All staff"
              empty="No staff here yet."
              rows={of(branch)}
              to={(s) => `${home}/${s.id}`}
              columns={[
                { title: 'Name', cell: (s) => <Person name={textOr(s.name)} /> },
                { title: 'Role', cell: (s) => roleText(s.role) },
                { title: 'Branch', cell: (s) => branchOf(s, '—') },
                { title: 'Subject', cell: (s) => textOr(s.subject, '—') },
                { title: 'Classes', cell: (s) => count(s.classes_count), end: true },
                { title: 'Status', cell: (s) => <StaffPill person={s} /> },
              ]}
            />
          </>
        )}
      </Loaded>
    </Page>
  )
}

/** Every class counts the same, whatever its size. */
function average(classes, key) {
  const values = classes.map((c) => asNum(c[key])).filter((v) => v !== null)
  return values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length
}

export function StaffMember() {
  const { staffId } = useParams()
  const { canOpen } = useAccess()
  const query = useGet(`/staff/${staffId}`)
  const s = asMap(query.data)
  const email = textOr(s.email)
  const teaching = asMaps(s.teaching_classes)
  return (
    <Page
      title={textOr(s.name, 'Staff profile')}
      subtitle={query.data && joinText([textOr(s.subject, roleText(s.role)), branchOf(s)])}
      parents={[['Staff', home]]}
      actions={
        query.data && (
          <>
            {email && (
              <a
                href={`mailto:${email}`}
                className="inline-flex min-h-control items-center gap-2 rounded-control bg-primary-soft px-4 text-body font-semibold text-primary-text hover:brightness-95"
              >
                <MdMailOutline aria-hidden className="size-4.5" />
                Email
              </a>
            )}
            {canOpen(`${home}/${staffId}/edit`) && (
              <ButtonLink icon={MdOutlineEdit} to={`${home}/${staffId}/edit`}>
                Edit profile
              </ButtonLink>
            )}
          </>
        )
      }
    >
      <Loaded query={query}>
        {() => (
          <Split sides="1-2">
            <Profile s={s} />
            <div className="min-w-0 space-y-4.5">
              <Grid min="three">
                <Stat label="Classes" value={teaching.length} note="now teaching" />
                <Stat
                  label="Attendance"
                  value={percentText(average(teaching, 'attendance_rate'))}
                  note="average across classes"
                />
                <Stat
                  label="Class average"
                  value={percentText(average(teaching, 'average_grade'))}
                  note="average across classes"
                />
              </Grid>
              <Records
                title="Classes"
                empty="Not teaching any classes."
                rows={teaching}
                columns={[
                  { title: 'Class', cell: (c) => textOr(c.name) },
                  { title: 'Students', cell: (c) => count(c.students_count), end: true },
                  { title: 'Average', cell: (c) => percentText(c.average_grade), end: true },
                  { title: 'Attendance', cell: (c) => <PercentBar value={c.attendance_rate} /> },
                ]}
              />
              <Records
                title="Leave history"
                empty="No leave requests."
                rows={asMaps(s.leave_requests)}
                columns={[
                  { title: 'Request', cell: (l) => textOr(l.title) },
                  {
                    title: 'Dates',
                    cell: (l) =>
                      l.needed_until
                        ? `${dateText(l.needed_from)} to ${dateText(l.needed_until)}`
                        : dateText(l.needed_from),
                  },
                  { title: 'Requested by', cell: (l) => relationName(l.requester) },
                  { title: 'Status', cell: (l) => <StatusPill status={l.status} /> },
                ]}
              />
            </div>
          </Split>
        )}
      </Loaded>
    </Page>
  )
}

function Profile({ s }) {
  const { user, director, can } = useAccess()
  const { busy, run } = useAction()
  const [setting, setSetting] = useState(false)
  const path = `/staff/${s.id}`
  const canManage = can('manage_teachers_staff')
  const twoStep = asBool(s.two_factor_enabled)
  const manager = s.role === 'branch_manager'
  /** Their own password is changed in the settings, and a manager's only by the Director. */
  const canSetPassword = canManage && s.id !== user.id && (director || !manager)

  const resetTwoStep = async () => {
    const sure = await confirm({
      title: 'Reset two-step verification?',
      message: `Only do this after speaking to ${textOr(s.name)} yourself. They are signed out, and can sign in with just their password until they set it up again.`,
      action: 'Reset',
    })
    if (sure) await run(() => api.delete(`${path}/two-factor`), 'Two-step verification was reset.')
  }
  return (
    <Section title="Profile">
      <div className="mb-4.5 flex items-center gap-3">
        <Avatar name={s.name} url={s.avatar_url} size={52} />
        <StaffPill person={s} />
      </div>
      <dl className="space-y-3.5">
        <Info label="Email">{textOr(s.email)}</Info>
        <Info label="Phone">{textOr(s.phone)}</Info>
        <Info label="Role">{roleText(s.role)}</Info>
        <Info label="Started">{dateText(s.start_date)}</Info>
        {manager && <Info label="Two-step verification">{twoStep ? 'On' : 'Off'}</Info>}
      </dl>
      <div className="mt-4 flex flex-wrap gap-2.5 empty:hidden">
        {isInvitePending(s) && canManage && (
          <Button kind="soft" busy={busy} onClick={() => void run(() => api.post(`${path}/invite`), 'Invite sent.')}>
            Send invite again
          </Button>
        )}
        {canSetPassword && (
          <Button kind="soft" onClick={() => setSetting(true)}>
            Set a new password
          </Button>
        )}
        {manager && twoStep && director && (
          <Button kind="soft" disabled={busy} onClick={() => void resetTwoStep()}>
            Reset two-step verification
          </Button>
        )}
      </div>
      {setting && <SetPassword name={textOr(s.name)} path={path} onClose={() => setSetting(false)} />}
    </Section>
  )
}

// ── Adding and editing ───────────────────────────────────────────────────────

export function NewStaff() {
  const query = useGet('/branches')
  return (
    <Page narrow title="Add staff" parents={[['Staff', home]]}>
      <Loaded query={query}>{(branches) => <StaffForm branches={asMaps(branches)} back={home} />}</Loaded>
    </Page>
  )
}

export function EditStaff() {
  const { staffId } = useParams()
  const member = useGet(`/staff/${staffId}`)
  const back = `${home}/${staffId}`
  return (
    <Page
      narrow
      title="Edit staff"
      parents={[
        ['Staff', home],
        [textOr(member.data?.name, 'Profile'), back],
      ]}
    >
      <Loaded query={together(useGet('/branches'), member)}>
        {([branches, old]) => <StaffForm branches={asMaps(branches)} old={old} back={back} />}
      </Loaded>
    </Page>
  )
}

/** An approved hire request fills in the form, and allows a manager to add the person. */
export function HireStaff() {
  const { approvalId } = useParams()
  const back = '/director/approvals'
  return (
    <Page narrow title="Add staff" parents={[['Approvals', back]]}>
      <Loaded query={together(useGet('/branches'), useGet('/approvals'))}>
        {([branches, approvals]) => {
          const approval = asMaps(approvals).find((a) => String(a.id) === approvalId)
          return approval ? (
            <StaffForm branches={asMaps(branches)} approval={approval} back={back} />
          ) : (
            <EmptyNote>This request was not found.</EmptyNote>
          )
        }}
      </Loaded>
    </Page>
  )
}

function StaffForm({ branches, old, approval, back }) {
  const { director } = useAccess()
  const leave = useLeave()
  const source = old ?? approval
  const form = useForm(
    {
      name: textOr(old?.name),
      email: textOr(old?.email),
      password: '',
      branch: String(asInt(source?.branch_id) ?? (branches.length === 1 ? branches[0].id : '')),
      role: textOr(old?.role, 'teacher'),
      subject: textOr(old ? old.subject : approval?.position_or_subject),
      start: textOr(old ? old.start_date : approval?.needed_from).split('T')[0],
    },
    {
      name: need('Enter the full name.'),
      email: old ? undefined : need('Enter an email address.', checkEmail),
      password: old ? undefined : checkNewPassword,
      branch: need('Choose a branch.'),
    },
  )
  // Only the Director can make someone a Branch Manager.
  const roles = ['teacher', ...(director || old?.role === 'branch_manager' ? ['branch_manager'] : []), 'staff']
  const save = form.submit(async (v) => {
    const name = v.name.trim()
    const email = v.email.trim()
    const body = {
      name,
      branch_id: Number(v.branch),
      role: v.role,
      subject: v.subject.trim() || null,
      start_date: v.start || null,
    }
    if (old) {
      await api.patch(`/staff/${old.id}`, body)
      return () => leave(back, 'Profile saved.')
    }
    await api.post('/staff', { ...body, email, password: v.password, ...(approval && { approval_id: approval.id }) })
    return () =>
      leave(
        back,
        v.role === 'staff'
          ? `${name} was added. People with the Staff role can’t sign in to ClassMaster yet.`
          : `${name} can now sign in with ${email} and the password you chose.`,
      )
  })
  return (
    <Card className="p-5">
      <Form form={form} onSubmit={save}>
        <Pair>
          <TextField label="Full name" autoComplete="off" {...form.field('name')} />
          <TextField label="Email" type="email" autoComplete="off" disabled={Boolean(old)} {...form.field('email')} />
        </Pair>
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
          <Select label="Branch" hint="Choose" options={branchOptions(branches)} {...form.field('branch')} />
          <Select label="Role" options={roles.map((r) => [r, roleText(r)])} {...form.field('role')} />
        </Pair>
        <Pair>
          <TextField label="Subject (optional)" hint="e.g. Mathematics" {...form.field('subject')} />
          <TextField label="Start date (optional)" type="date" {...form.field('start')} />
        </Pair>
        <FormEnd form={form} action={old ? 'Save changes' : 'Add staff'} onCancel={() => leave(back)} />
      </Form>
    </Card>
  )
}
