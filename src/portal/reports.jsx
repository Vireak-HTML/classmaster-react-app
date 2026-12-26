import { useState } from 'react'
import { MdFileDownload, MdSchedule } from 'react-icons/md'
import { useNavigate, useParams } from 'react-router'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { checkEmail, need } from '@/lib/checks'
import { asInt, asMap, asMaps, asNum, asTexts, textOr } from '@/lib/json'
import { moneyText, relationName, roleText } from '@/lib/portal'
import { capitalize, joinText, percentText } from '@/lib/text'
import { dateText, isoDate, parseTime } from '@/lib/time'
import { Note, Pill } from '@/ui/basics'
import { Button } from '@/ui/button'
import { Dialog } from '@/ui/dialog'
import { Select, TextField } from '@/ui/fields'
import { Form, useAction, useForm } from '@/ui/form'
import { Loaded, together } from '@/ui/states'
import { showMessage } from '@/ui/toast'
import { AttendanceChart, GradeChart } from './charts'
import { downloadReport, termOptions } from './export'
import {
  branchOptions,
  count,
  DialogEnd,
  Grid,
  Page,
  PageLoading,
  Pair,
  PercentBar,
  Records,
  Section,
  Stat,
  StatusPill,
  useAccess,
} from './parts'

const home = '/director/reports'

/** The reports the API can build, with the names used across the portal. */
const kinds = {
  attendance: ['Attendance summary', 'Daily and weekly attendance with trends.'],
  academics: ['Grade report', 'Averages and distribution by subject.'],
  enrollment: ['Enrollment', 'Students in each grade level, and who is new.'],
  finance: ['Finance summary', 'Fees billed, collected and outstanding.'],
  staff: ['Staff report', 'Teachers, workload and leave.'],
  overview: ['Branch comparison', 'Side-by-side branch performance.'],
}
const frequencies = [
  ['weekly', 'Every week'],
  ['monthly', 'Every month'],
  ['termly', 'Every term'],
]

const scopeOf = (r) => relationName(r.branch, 'All branches')
const localDate = (value) => {
  const at = parseTime(value)
  return at ? dateText(isoDate(at)) : '—'
}

export function Reports() {
  const { director, can } = useAccess()
  const navigate = useNavigate()
  const canExport = can('export_reports')
  const reports = useGet('/reports')
  const query = together(reports, useGet('/branches'), useGet('/settings/academic-years'))
  const schedules = useGet('/reports/schedules', undefined, { enabled: canExport })
  const { busy, run } = useAction()
  const [term, setTerm] = useState('')
  const [branch, setBranch] = useState('')
  const [scheduling, setScheduling] = useState(false)
  // Two of the reports include money, so they follow the "View finance" switch.
  const types = Object.keys(kinds).filter(
    (type) => can('view_finance', true) || (type !== 'finance' && type !== 'overview'),
  )

  const generate = async (type) => {
    let id
    const made = await run(async () => {
      const report = await api.post('/reports', {
        report_type: type,
        branch_id: branch ? Number(branch) : null,
        term_id: term ? Number(term) : null,
      })
      id = report.id
    })
    if (made) navigate(`${home}/${id}`)
  }

  return (
    <Page
      title="Reports"
      subtitle={
        director
          ? 'Create and download reports for any branch'
          : canExport
            ? 'Create and download reports for your branch'
            : 'Create reports for your branch'
      }
      actions={
        canExport && (
          <Button icon={MdSchedule} disabled={!query.data} onClick={() => setScheduling(true)}>
            Schedule report
          </Button>
        )
      }
    >
      <Loaded query={query} loading={<PageLoading />}>
        {([list, branches, years]) => (
          <>
            <div className="grid max-w-xl gap-4 sm:grid-cols-2">
              <Select label="Dates" options={termOptions(years)} value={term} onChange={setTerm} />
              {director && (
                <Select
                  label="Branch"
                  options={[['', 'All branches'], ...branchOptions(asMaps(branches))]}
                  value={branch}
                  onChange={setBranch}
                />
              )}
            </div>
            <Grid min="three">
              {types.map((type) => (
                <div key={type} className="card flex flex-col items-start justify-between gap-3.5 p-5">
                  <div>
                    <h2 className="text-body font-semibold">{kinds[type][0]}</h2>
                    <Note>{kinds[type][1]}</Note>
                  </div>
                  <Button
                    small
                    kind="soft"
                    disabled={busy}
                    onClick={() => void generate(type)}
                    aria-label={`Generate ${kinds[type][0]}`}
                  >
                    Generate
                  </Button>
                </div>
              ))}
            </Grid>
            <Records
              title="Recent reports"
              empty="No reports yet. Generate one above."
              rows={asMaps(list)}
              to={(r) => `${home}/${r.id}`}
              columns={[
                { title: 'Report', cell: (r) => textOr(r.title) },
                { title: 'Scope', cell: scopeOf },
                { title: 'Generated by', cell: (r) => relationName(r.creator) },
                { title: 'Date', cell: (r) => localDate(r.created_at) },
              ]}
              actions={
                canExport
                  ? (r) => (
                      <Button
                        small
                        kind="text"
                        disabled={busy}
                        onClick={() => void run(() => downloadReport(r), 'Report downloaded.')}
                        aria-label={`Download ${textOr(r.title)}`}
                      >
                        Download
                      </Button>
                    )
                  : undefined
              }
            />
            {asMaps(schedules.data).length > 0 && (
              <Records
                title="Scheduled reports"
                note="Emailed automatically with the CSV file attached."
                empty=""
                rows={asMaps(schedules.data)}
                columns={[
                  { title: 'Report', cell: (s) => kinds[s.report_type]?.[0] ?? textOr(s.report_type) },
                  { title: 'Scope', cell: scopeOf },
                  {
                    title: 'When',
                    cell: (s) =>
                      `${frequencies.find(([key]) => key === s.frequency)?.[1] ?? s.frequency}, ${s.day} ${s.time}`,
                  },
                  {
                    title: 'Next',
                    cell: (s) => (s.next_run_at ? localDate(s.next_run_at) : 'After the next term is set'),
                  },
                  { title: 'Send to', cell: (s) => textOr(s.recipient_email) },
                ]}
                actions={(s) => (
                  <Button
                    small
                    kind="text"
                    disabled={busy}
                    onClick={() => void run(() => api.delete(`/reports/schedules/${s.id}`), 'Schedule removed.')}
                    aria-label={`Remove the schedule of ${kinds[s.report_type]?.[0] ?? 'this report'}`}
                  >
                    Remove
                  </Button>
                )}
              />
            )}
          </>
        )}
      </Loaded>
      {scheduling && <Schedule types={types} branch={branch} onClose={() => setScheduling(false)} />}
    </Page>
  )
}

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((d) => [d, d])

function Schedule({ types, branch, onClose }) {
  const { user } = useAccess()
  const form = useForm(
    { type: types[0], frequency: 'weekly', day: 'Monday', time: '08:00', email: textOr(user.email) },
    { time: need('Choose a time.'), email: need('Enter an email address.', checkEmail) },
  )
  const save = form.submit(async (v) => {
    const email = v.email.trim()
    await api.post('/reports/schedules', {
      report_type: v.type,
      frequency: v.frequency,
      day: v.day,
      time: v.time,
      recipient_email: email,
      branch_id: branch ? Number(branch) : null,
    })
    return () => {
      onClose()
      showMessage(`Schedule saved. The report will be emailed to ${email}.`)
    }
  })
  return (
    <Dialog isForm title="Schedule a report" onClose={onClose}>
      <Form form={form} onSubmit={save} guard={false}>
        <Select label="Report" options={types.map((t) => [t, kinds[t][0]])} {...form.field('type')} />
        <Select label="How often" options={frequencies} {...form.field('frequency')} />
        <Pair>
          <Select label="Day" options={weekdays} {...form.field('day')} />
          <TextField label="Time" type="time" {...form.field('time')} />
        </Pair>
        <TextField label="Send to" type="email" {...form.field('email')} />
        <DialogEnd form={form} action="Save schedule" onClose={onClose} />
      </Form>
    </Dialog>
  )
}

// ── One report ───────────────────────────────────────────────────────────────

const percents = [
  'attendance',
  'average_attendance',
  'late',
  'absent',
  'target',
  'average',
  'average_grade',
  'collection_rate',
]
const amounts = ['billed', 'collected', 'outstanding']

/** "average_grade" becomes "Average grade". */
const labelOf = (key) => capitalize(key.replaceAll('_', ' '))

function valueText(key, value) {
  if (percents.includes(key)) return percentText(value)
  if (amounts.includes(key)) return moneyText(value)
  if (key === 'role') return roleText(value)
  return textOr(value, '—')
}

export function Report() {
  const { reportId } = useParams()
  const { can } = useAccess()
  const query = useGet(`/reports/${reportId}`)
  const { busy, run } = useAction()
  const report = asMap(query.data)
  const data = asMap(report.data)
  const summary = asMap(data.summary)
  const isAttendance = report.type === 'attendance'
  const rows = asMaps(data.rows)
  const period =
    report.from_date || report.to_date ? `${dateText(report.from_date)} to ${dateText(report.to_date)}` : 'All dates'

  const cell = (key, row) => {
    if (key === 'status') return <StatusPill status={row[key]} />
    if (key !== 'attendance') return valueText(key, row[key])
    const target = asNum(row.target)
    return <PercentBar value={row[key]} low={target !== null && (asNum(row[key]) ?? target) < target} />
  }
  return (
    <Page
      title={textOr(report.title, 'Report')}
      subtitle={query.data && joinText([period, scopeOf(report)])}
      parents={[['Reports', home]]}
      actions={
        query.data &&
        can('export_reports') && (
          <Button
            icon={MdFileDownload}
            busy={busy}
            onClick={() => void run(() => downloadReport(report), 'Report downloaded.')}
          >
            Download CSV
          </Button>
        )
      }
    >
      <Loaded query={query} loading={<PageLoading stats={4} />}>
        {() => (
          <>
            <Grid>
              {isAttendance ? (
                <AttendanceStats summary={summary} />
              ) : (
                Object.entries(summary)
                  .filter(([, value]) => typeof value !== 'object' || value === null)
                  .map(([key, value]) => <Stat key={key} label={labelOf(key)} value={valueText(key, value)} />)
              )}
            </Grid>
            {isAttendance && (
              <Section title="Attendance trend">
                <AttendanceChart trend={asMaps(data.trend)} target={asNum(summary.target) ?? 95} />
              </Section>
            )}
            {Array.isArray(summary.grade_distribution) && <GradeChart grades={summary.grade_distribution} />}
            <Records
              title={isAttendance ? 'By branch' : 'Details'}
              label={textOr(report.title, 'Report')}
              empty="Nothing to show for this period."
              rows={rows.map((row, i) => ({ ...row, rowId: i }))}
              rowKey={(row) => row.rowId}
              columns={asTexts(data.columns).map((key) => ({
                title: labelOf(key),
                cell: (row) => cell(key, row),
                end: key !== 'attendance' && rows.some((row) => typeof row[key] === 'number'),
              }))}
            />
          </>
        )}
      </Loaded>
    </Page>
  )
}

function AttendanceStats({ summary }) {
  const average = asNum(summary.average_attendance)
  const target = asNum(summary.target)
  const best = asMap(summary.best_branch)
  const lowest = asMap(summary.lowest_branch)
  return (
    <>
      <Stat
        label="Average attendance"
        value={percentText(average)}
        pill={
          average !== null && (
            <Pill tone={target !== null && average >= target ? 'success' : 'danger'}>Target {percentText(target)}</Pill>
          )
        }
        note={average === null && 'no attendance recorded'}
      />
      <Stat
        label="Best branch"
        value={percentText(best.attendance)}
        pill={best.branch && <Pill tone="success">{textOr(best.branch)}</Pill>}
      />
      <Stat
        label="Lowest branch"
        value={percentText(lowest.attendance)}
        pill={lowest.branch && <Pill tone="danger">{textOr(lowest.branch)}</Pill>}
      />
      <Stat label="Days below target" value={count(asInt(summary.days_below_target))} note="in this period" />
    </>
  )
}
