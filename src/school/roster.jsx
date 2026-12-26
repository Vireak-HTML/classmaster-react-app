import { useRef, useState } from 'react'
import {
  MdFileDownload,
  MdOutlineCalendarToday,
  MdOutlineChatBubbleOutline,
  MdOutlineGroups,
  MdPersonAddAlt,
} from 'react-icons/md'
import { useParams } from 'react-router'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { cx } from '@/lib/cx'
import { asInt, asMap, asMaps, textOr } from '@/lib/json'
import { dueText, gradeTone, missingWork, studentId } from '@/lib/school'
import { matches, percentText, plural } from '@/lib/text'
import { dayText, isoDate, isSameDay, midSentence, momentText, parseTime, plusDays } from '@/lib/time'
import { Avatar, Card, EmptyNote, ListCard, Note, Pill, Row, SectionTitle } from '@/ui/basics'
import { Button, ButtonLink, IconButton } from '@/ui/button'
import { choose, confirmDiscard } from '@/ui/dialog'
import { FilterPills, SearchField, Select } from '@/ui/fields'
import { LeaveGuard, useAction, useLeave } from '@/ui/form'
import { Loaded } from '@/ui/states'
import { Table } from '@/ui/table'
import { ClassPage, GradeHero, StatTile, Stats, useClass, WorkPill } from './parts'

const needsAttention = (s) => s.status === 'at_risk' || missingWork(s) > 0

const PersonCell = ({ person, detail, danger }) => (
  <span className="flex items-center gap-3">
    <Avatar name={person.name} url={person.avatar_url} size={36} />
    <span className="min-w-0">
      <span className="block wrap-anywhere">{textOr(person.name, 'Student')}</span>
      {detail && (
        <span className={cx('block text-detail font-normal', danger ? 'text-danger' : 'text-muted')}>{detail}</span>
      )}
    </span>
  </span>
)

const missingText = (s) => (missingWork(s) > 0 ? `Missing ${plural(missingWork(s), 'assignment')}` : '')

// ── Student directory ────────────────────────────────────────────────────────

export function StudentDirectory() {
  const { id } = useClass()
  const students = useGet(`/classes/${id}/students`)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  return (
    <ClassPage
      title="Student Directory"
      primary={{ label: 'Add students', icon: MdPersonAddAlt, to: `/teacher/classes/${id}/students/add` }}
    >
      {() => (
        <Loaded query={students}>
          {(data) => {
            const all = asMaps(asMap(data).students)
            const shown = all.filter(
              (s) => (filter === 'all' || needsAttention(s)) && matches(search, [s.name, s.student_code]),
            )
            if (all.length === 0) {
              return (
                <EmptyNote title="No students yet" icon={MdOutlineGroups}>
                  Share the join code or invite students by email.
                </EmptyNote>
              )
            }
            return (
              <>
                <div className="gap-4 space-y-3 md:flex md:items-center md:space-y-0">
                  <SearchField hint="Search students" value={search} onChange={setSearch} className="md:w-80" />
                  <FilterPills
                    label="Show"
                    options={[
                      ['all', `All ${all.length}`],
                      ['attention', `Needs attention ${all.filter(needsAttention).length}`],
                    ]}
                    value={filter}
                    onChange={setFilter}
                  />
                </div>
                {shown.length === 0 ? (
                  <Note className="text-center text-muted">No student matches.</Note>
                ) : (
                  <div className="card overflow-hidden">
                    <Table
                      label="Students"
                      rows={shown}
                      to={(s) => `/teacher/classes/${id}/students/${s.id}`}
                      columns={[
                        { title: 'Student', cell: (s) => <PersonCell person={s} /> },
                        { title: 'Student number', cell: (s) => textOr(s.student_code, '–') },
                        { title: 'Grade', end: true, cell: (s) => percentText(s.average_grade) },
                        { title: 'Attendance', end: true, cell: (s) => percentText(s.attendance_rate) },
                        {
                          title: 'Missing work',
                          end: true,
                          cell: (s) =>
                            missingWork(s) > 0 ? (
                              <span className="font-medium text-danger">{missingWork(s)}</span>
                            ) : (
                              '–'
                            ),
                        },
                      ]}
                      compact={(s) => (
                        <PersonCell
                          person={s}
                          danger={missingWork(s) > 0}
                          detail={
                            missingText(s) ||
                            `Grade ${percentText(s.average_grade)} · Attendance ${percentText(s.attendance_rate)}`
                          }
                        />
                      )}
                    />
                  </div>
                )}
              </>
            )
          }}
        </Loaded>
      )}
    </ClassPage>
  )
}

export function StudentDetail() {
  const { id } = useClass()
  const { studentId: student } = useParams()
  const query = useGet(`/classes/${id}/students/${student}`)
  return (
    <ClassPage title="Student" form back={`/teacher/classes/${id}/students`}>
      {() => (
        <Loaded query={query}>
          {(s) => {
            const work = asMaps(s.recent_work)
            return (
              <div className="grid items-start gap-6 lg:grid-cols-[20rem_1fr]">
                <div className="space-y-4">
                  <Card className="flex flex-col items-center p-6 text-center">
                    <Avatar name={s.name} url={s.avatar_url} size={72} />
                    <p className="mt-3 text-xl font-semibold wrap-anywhere">{textOr(s.name)}</p>
                    <Note>{studentId(s)}</Note>
                    <ButtonLink
                      className="mt-4"
                      small
                      icon={MdOutlineChatBubbleOutline}
                      to={`/teacher/inbox/person/${s.id}`}
                      state={{ person: { id: s.id, name: s.name, avatar_url: s.avatar_url, role: 'student' } }}
                    >
                      Message student
                    </ButtonLink>
                  </Card>
                  <Stats>
                    <StatTile value={percentText(s.average_grade)} label="Grade" />
                    <StatTile value={textOr(s.letter, '–')} label="Letter" />
                    <StatTile value={percentText(s.attendance_rate)} label="Attendance" />
                  </Stats>
                </div>
                <div className="space-y-3">
                  <SectionTitle title="Recent work" />
                  {work.length === 0 ? (
                    <Note>No assignments yet.</Note>
                  ) : (
                    <ListCard>
                      {work.map((w, i) => {
                        const at = parseTime(w.submitted_at)
                        return (
                          <Row
                            key={textOr(w.id, String(i))}
                            title={textOr(w.title)}
                            subtitle={at ? `Turned in ${midSentence(momentText(at))}` : dueText(w.due_at)}
                            end={<WorkPill status={w.status} score={w.score} points={w.points} />}
                          />
                        )
                      })}
                    </ListCard>
                  )}
                </div>
              </div>
            )
          }}
        </Loaded>
      )}
    </ClassPage>
  )
}

// ── Grades ───────────────────────────────────────────────────────────────────

const sorts = [
  ['name_asc', 'Name A–Z'],
  ['name_desc', 'Name Z–A'],
  ['grade_desc', 'Grade, high to low'],
  ['grade_asc', 'Grade, low to high'],
  ['attention', 'Needs attention first'],
]

export function GradeReport() {
  const { id, schoolClass } = useClass()
  const [sort, setSort] = useState('name_asc')
  const report = useGet(`/classes/${id}/students`, { sort }, { keep: true })
  const { busy, run } = useAction()

  const exportGrades = async () => {
    const kind = await choose({
      title: 'Export grades',
      options: [
        ['1', 'Grades and attendance (CSV)'],
        ['0', 'Grades only (CSV)'],
      ],
    })
    if (kind === null) return
    const name = `${textOr(schoolClass.name, 'class')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}-grades.csv`
    await run(
      () => api.download(`/classes/${id}/grade-report/export`, name, { format: 'csv', include_attendance: kind }),
      'Grades saved.',
    )
  }

  return (
    <ClassPage title="Grades">
      {() => (
        <Loaded query={report}>
          {(data) => {
            const summary = asMap(data.summary)
            const students = asMaps(data.students)
            return (
              <>
                <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
                  <GradeHero
                    label="Class average"
                    grade={summary.class_average}
                    end={
                      students.length > 0 && (
                        <IconButton
                          label="Export grades"
                          icon={MdFileDownload}
                          disabled={busy}
                          onClick={() => void exportGrades()}
                          className="text-white hover:bg-white/15 focus-visible:outline-white"
                        />
                      )
                    }
                  />
                  {summary.class_average !== null && summary.class_average !== undefined && (
                    <div className="contents max-md:grid max-md:grid-cols-2 max-md:gap-3">
                      <StatTile value={percentText(summary.highest)} label="Highest" />
                      <StatTile value={percentText(summary.lowest)} label="Lowest" />
                    </div>
                  )}
                </div>
                <SectionTitle
                  title="Student roster"
                  action={
                    <Select
                      hideLabel
                      label="Sort students"
                      options={sorts}
                      value={sort}
                      onChange={setSort}
                      className="w-52"
                    />
                  }
                />
                {students.length === 0 ? (
                  <Note className="text-center text-muted">No students yet.</Note>
                ) : (
                  <div className="card overflow-hidden">
                    <Table
                      label="Grades"
                      rows={students}
                      to={(s) => `/teacher/classes/${id}/students/${s.id}`}
                      columns={[
                        { title: 'Student', cell: (s) => <PersonCell person={s} detail={missingText(s)} danger /> },
                        { title: 'Student number', cell: (s) => textOr(s.student_code, '–') },
                        { title: 'Average', end: true, cell: (s) => percentText(s.average_grade) },
                        {
                          title: 'Letter',
                          end: true,
                          cell: (s) => (s.letter ? <Pill tone={gradeTone(s.average_grade)}>{s.letter}</Pill> : '–'),
                        },
                      ]}
                      compact={(s) => (
                        <span className="flex items-center gap-3">
                          <span className="min-w-0 grow">
                            <PersonCell
                              person={s}
                              detail={missingText(s) || studentId(s)}
                              danger={missingWork(s) > 0}
                            />
                          </span>
                          <span className="flex flex-col items-end gap-1">
                            <span className="font-medium">{percentText(s.average_grade)}</span>
                            {s.letter && <Pill tone={gradeTone(s.average_grade)}>{s.letter}</Pill>}
                          </span>
                        </span>
                      )}
                    />
                  </div>
                )}
              </>
            )
          }}
        </Loaded>
      )}
    </ClassPage>
  )
}

// ── Attendance ───────────────────────────────────────────────────────────────

const statuses = [
  ['present', 'Present', 'success'],
  ['late', 'Late', 'warning'],
  ['absent', 'Absent', 'danger'],
]

const chosen = {
  success: 'aria-checked:border-success aria-checked:bg-success-soft aria-checked:text-success',
  warning: 'aria-checked:border-warning aria-checked:bg-warning-soft aria-checked:text-warning',
  danger: 'aria-checked:border-danger aria-checked:bg-danger-soft aria-checked:text-danger',
}

/** Marks one day. Everybody starts as present, so only the exceptions need a tap. */
export function Attendance() {
  const { id } = useClass()
  const [day, setDay] = useState(isoDate(new Date()))
  /** Marks that aren't saved yet, on top of what the server has. */
  const [changes, setChanges] = useState({})
  const dirty = Object.keys(changes).length > 0
  const students = useGet(`/classes/${id}/students`)
  const taken = useGet(`/classes/${id}/attendance`, { date: day })

  const changeDay = async (value) => {
    if (!value || value === day || (dirty && !(await confirmDiscard()))) return
    setChanges({})
    setDay(value)
  }
  const date = parseTime(day)
  const today = new Date()
  const isToday = isSameDay(date, today)

  return (
    <ClassPage title="Attendance">
      {() => (
        <>
          <SectionTitle
            title={isToday ? 'Today' : dayText(date)}
            subtitle={isToday ? dayText(date) : undefined}
            action={
              <label className="relative inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-control px-3 text-detail font-semibold text-primary-text focus-within:outline-2 focus-within:outline-ink hover:bg-hover">
                <MdOutlineCalendarToday aria-hidden className="size-4.5" />
                Change day
                <input
                  type="date"
                  aria-label="Change day"
                  value={day}
                  min={isoDate(plusDays(today, -365))}
                  max={isoDate(today)}
                  onChange={(e) => void changeDay(e.target.value)}
                  onClick={(e) => e.currentTarget.showPicker?.()}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
            }
          />
          <Loaded query={students}>
            {(roster) => (
              <Loaded query={taken}>
                {(marks) => (
                  <Marks
                    path={`/classes/${id}`}
                    day={day}
                    students={asMaps(asMap(roster).students)}
                    records={asMaps(asMap(marks).records)}
                    changes={changes}
                    onMark={(student, status) => setChanges((now) => ({ ...now, [student]: status }))}
                  />
                )}
              </Loaded>
            )}
          </Loaded>
        </>
      )}
    </ClassPage>
  )
}

function Marks({ path, day, students, records, changes, onMark }) {
  const leave = useLeave()
  const { busy, run } = useAction()
  const [search, setSearch] = useState('')
  const saved = useRef(false)
  const before = new Map(records.map((r) => [asInt(r.student_id), textOr(r.status)]))
  const marks = Object.fromEntries(students.map((s) => [s.id, changes[s.id] ?? before.get(asInt(s.id)) ?? 'present']))
  const already = records.length > 0
  if (students.length === 0) {
    return (
      <EmptyNote title="No students yet" icon={MdOutlineGroups}>
        Add students to this class first.
      </EmptyNote>
    )
  }
  const save = async () => {
    const ok = await run(() =>
      api.post(`${path}/attendance`, {
        attendance_date: day,
        records: Object.entries(marks).map(([student, status]) => ({ student_id: Number(student), status })),
      }),
    )
    if (!ok) return
    saved.current = true
    leave(`/teacher${path}`, already ? 'Attendance updated.' : 'Attendance submitted.')
  }
  const shown = students.filter((s) => matches(search, [s.name, s.student_code]))

  return (
    <>
      <LeaveGuard active={Object.keys(changes).length > 0} isSaved={() => saved.current} />
      <Stats>
        {statuses.map(([status, label, tone]) => (
          <StatTile
            key={status}
            filled
            tone={tone}
            label={label}
            value={Object.values(marks).filter((m) => m === status).length}
          />
        ))}
      </Stats>
      <SearchField hint="Find a student" value={search} onChange={setSearch} className="md:w-80" />
      {shown.length === 0 ? (
        <Note className="text-center text-muted">No student matches.</Note>
      ) : (
        <ul
          aria-label="Students"
          className="card grid divide-y divide-divider overflow-hidden lg:grid-cols-2 lg:gap-x-px lg:divide-y-0 lg:bg-divider"
        >
          {shown.map((s) => (
            <li key={s.id} className="flex items-center gap-3 bg-card px-4 py-2.5 lg:border-b lg:border-divider">
              <Avatar name={s.name} url={s.avatar_url} />
              <span className="min-w-0 grow">
                <span className="block font-medium wrap-anywhere">{textOr(s.name, 'Student')}</span>
                <span className="block text-detail text-muted">{studentId(s)}</span>
              </span>
              <span role="radiogroup" aria-label={textOr(s.name, 'Student')} className="flex shrink-0 gap-1.5">
                {statuses.map(([status, label, tone]) => (
                  <button
                    key={status}
                    type="button"
                    role="radio"
                    aria-checked={marks[s.id] === status}
                    aria-label={label}
                    title={label}
                    onClick={() => onMark(s.id, status)}
                    className={cx(
                      'grid size-10 place-items-center rounded-full border border-line text-detail font-semibold text-muted transition-colors hover:bg-hover aria-checked:border-2 xl:w-auto xl:px-3.5',
                      chosen[tone],
                    )}
                  >
                    <span className="xl:hidden">{label[0]}</span>
                    <span className="hidden xl:inline">{label}</span>
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="sticky bottom-0 -mx-4 bg-page px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:mx-0 md:flex md:justify-end md:px-0 max-md:[&_button]:w-full">
        <Button busy={busy} onClick={() => void save()}>
          {already ? 'Update attendance' : 'Submit attendance'}
        </Button>
      </div>
    </>
  )
}
