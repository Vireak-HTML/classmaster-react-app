import { useState } from 'react'
import {
  MdAdd,
  MdBarChart,
  MdChatBubbleOutline,
  MdOutlineAssignment,
  MdOutlineGroups,
  MdOutlineHowToReg,
  MdOutlineMenuBook,
  MdOutlineSchool,
  MdOutlineSettings,
} from 'react-icons/md'
import { Link, useNavigate } from 'react-router'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { isTeacher, useUser } from '@/api/session'
import { need } from '@/lib/checks'
import { asBool, asInt, asMap, asMaps, textOr } from '@/lib/json'
import { byStartTime, meetsOn } from '@/lib/school'
import { joinText, percentText, plural } from '@/lib/text'
import { clockMinutes } from '@/lib/time'
import { Avatar, Card, EmptyNote, ListCard, Note, Row, SectionTitle, SquareBadge } from '@/ui/basics'
import { Button, ButtonLink } from '@/ui/button'
import { Dialog } from '@/ui/dialog'
import { TextField } from '@/ui/fields'
import { Form, FormProblem, SubmitButton, useForm } from '@/ui/form'
import { Loaded } from '@/ui/states'
import { showMessage } from '@/ui/toast'
import { CardGrid, ClassCard, ClassPage, HeroCard, StatTile, Stats, UpNext } from './parts'
import { Page, useHome } from './shell'

// ── My classes ───────────────────────────────────────────────────────────────

export const MyClasses = () => (isTeacher(useUser()) ? <TeacherClasses /> : <StudentClasses />)

const studentsIn = (c) => asInt(c.students_count) ?? 0

function TeacherClasses() {
  const classes = useGet('/classes')
  const [showArchived, setShowArchived] = useState(false)
  const now = new Date()

  const card = (c, today) => {
    const taken = (asInt(c.marked_today_count) ?? 0) > 0
    return (
      <ClassCard
        key={c.id}
        schoolClass={c}
        to={`/teacher/classes/${c.id}`}
        today={today}
        status={today && taken ? [`${asInt(c.present_today_count) ?? 0} present`, 'success'] : undefined}
        detail={textOr(c.room, textOr(c.subject))}
        note={plural(studentsIn(c), 'student')}
        action={
          today && !taken && studentsIn(c) > 0 ? (
            <ButtonLink small to={`/teacher/classes/${c.id}/attendance`}>
              Take attendance
            </ButtonLink>
          ) : undefined
        }
      />
    )
  }

  return (
    <Page title="My Classes" primary={{ label: 'New class', icon: MdAdd, to: '/teacher/classes/new' }}>
      <Loaded query={classes}>
        {(data) => {
          const all = byStartTime(data)
          const active = all.filter((c) => !asBool(c.is_archived))
          const archived = all.filter((c) => asBool(c.is_archived))
          const today = active.filter((c) => meetsOn(c, now))
          const others = active.filter((c) => !today.includes(c))
          const morning = (c) => (clockMinutes(c.starts_at) ?? 0) < 12 * 60
          return (
            <>
              {active.length === 0 && (
                <EmptyNote title="No classes yet" icon={MdOutlineSchool}>
                  Create your first class. Students join it with a code.
                </EmptyNote>
              )}
              {[
                ['This morning', today.filter(morning)],
                ['This afternoon', today.filter((c) => !morning(c))],
              ].map(
                ([title, list]) =>
                  list.length > 0 && (
                    <section key={title} className="space-y-3">
                      <SectionTitle
                        title={title}
                        subtitle={joinText([
                          plural(list.length, 'class', 'classes'),
                          plural(
                            list.reduce((sum, c) => sum + studentsIn(c), 0),
                            'student',
                          ),
                        ])}
                      />
                      <CardGrid>{list.map((c) => card(c, true))}</CardGrid>
                    </section>
                  ),
              )}
              {today.length === 0 && active.length > 0 && (
                <SectionTitle title="No classes today" subtitle="Your other classes are below." />
              )}
              {others.length > 0 && (
                <section className="space-y-3">
                  {today.length > 0 && <SectionTitle title="Other classes" />}
                  <CardGrid>{others.map((c) => card(c, false))}</CardGrid>
                </section>
              )}
              {archived.length > 0 && (
                <>
                  <div className="text-center">
                    <Button kind="text" small onClick={() => setShowArchived(!showArchived)}>
                      {showArchived ? 'Hide archived classes' : `Show archived classes (${archived.length})`}
                    </Button>
                  </div>
                  {showArchived && <CardGrid>{archived.map((c) => card(c, false))}</CardGrid>}
                </>
              )}
            </>
          )
        }}
      </Loaded>
    </Page>
  )
}

/** Without an end time nobody can say if a class that has started is still going on. */
function statusAt(c, now) {
  const minutes = now.getHours() * 60 + now.getMinutes()
  const starts = clockMinutes(c.starts_at)
  const ends = clockMinutes(c.ends_at)
  if (starts === null) return undefined
  if (minutes < starts) return ['Upcoming', 'info']
  if (ends === null) return undefined
  return minutes < ends ? ['Ongoing', 'success'] : ['Finished', 'neutral']
}

function StudentClasses() {
  const classes = useGet('/classes')
  const announcements = useGet('/announcements')
  const [joining, setJoining] = useState(false)
  const news = asMaps(announcements.data).find((a) => !asBool(a.is_read))
  const now = new Date()

  const card = (c, today) => (
    <ClassCard
      key={c.id}
      schoolClass={c}
      to={`/student/classes/${c.id}`}
      today={today}
      status={today ? statusAt(c, now) : undefined}
      detail={joinText([asMap(c.teacher).name, c.room])}
    />
  )

  return (
    <Page title="My Classes" primary={{ label: 'Join a class', icon: MdAdd, onClick: () => setJoining(true) }}>
      {news && (
        <Card className="bg-primary-soft! p-4 md:flex md:items-center md:gap-6 md:p-5">
          <div className="min-w-0 grow">
            <p className="text-xs font-medium text-primary-text">New from your school</p>
            <p className="text-heading">{textOr(news.title)}</p>
            <Note className="line-clamp-2 text-muted">{textOr(news.message)}</Note>
          </div>
          <ButtonLink small to={`/student/announcements/${news.id}`} className="mt-3 shrink-0 md:mt-0">
            Read details
          </ButtonLink>
        </Card>
      )}
      <Loaded query={classes}>
        {(data) => {
          const active = byStartTime(data).filter((c) => !asBool(c.is_archived))
          const today = active.filter((c) => meetsOn(c, now))
          const others = active.filter((c) => !today.includes(c))
          if (active.length === 0) {
            return (
              <EmptyNote title="No classes yet" icon={MdOutlineSchool}>
                Ask your teacher for the class code, then enter it here.
              </EmptyNote>
            )
          }
          return (
            <>
              <SectionTitle
                title={today.length ? 'Today' : 'No classes today'}
                subtitle={today.length ? plural(today.length, 'class', 'classes') : 'Your other classes are below.'}
              />
              {today.length > 0 && <CardGrid>{today.map((c) => card(c, true))}</CardGrid>}
              {today.length > 0 && others.length > 0 && <SectionTitle title="Other classes" />}
              {others.length > 0 && <CardGrid>{others.map((c) => card(c, false))}</CardGrid>}
            </>
          )
        }}
      </Loaded>
      {joining && <JoinClass onClose={() => setJoining(false)} />}
    </Page>
  )
}

function JoinClass({ onClose }) {
  const navigate = useNavigate()
  const form = useForm({ code: '' }, { code: need('Enter the code from your teacher.') })
  const join = form.submit(async ({ code }) => {
    const joined = asMap(await api.post('/classes/join', { class_code: code.trim() }))
    return () => {
      onClose()
      showMessage(`You joined ${textOr(joined.name, 'the class')}.`)
      if (joined.id) navigate(`/student/classes/${joined.id}`)
    }
  })
  return (
    <Dialog isForm title="Join a class" onClose={onClose}>
      <Form form={form} onSubmit={join} guard={false}>
        <TextField
          label="Class code"
          hint="e.g. ABC-123"
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          {...form.field('code')}
        />
        <FormProblem form={form} />
        <SubmitButton form={form} wide>
          Join class
        </SubmitButton>
      </Form>
    </Dialog>
  )
}

// ── One class ────────────────────────────────────────────────────────────────

/** The parts of a class: a list on a phone, and cards where there is room. */
const Tools = ({ tools }) => (
  <>
    <ListCard className="md:hidden">
      {tools.map(({ icon, title, text, path }) => (
        <Row key={title} leading={<SquareBadge icon={icon} />} title={title} subtitle={text} to={path} />
      ))}
    </ListCard>
    <div className="hidden gap-4 md:grid md:grid-cols-2">
      {tools.map(({ icon, title, text, path }) => (
        <Link key={title} to={path} className="card flex items-center gap-4 p-5 transition-shadow hover:shadow-md">
          <SquareBadge icon={icon} />
          <span className="min-w-0">
            <span className="block text-heading">{title}</span>
            <span className="block text-detail text-muted">{text}</span>
          </span>
        </Link>
      ))}
    </div>
  </>
)

export function ClassOverview() {
  const teacher = isTeacher(useUser())
  const home = useHome()
  return (
    <ClassPage title="Class Details" back={`${home}/classes`} actions={teacher && <SettingsLink />}>
      {(c, data) => (teacher ? <TeacherOverview c={c} data={data} /> : <StudentOverview c={c} data={data} />)}
    </ClassPage>
  )
}

/** On larger screens the settings are one of the tabs. */
const SettingsLink = () => (
  <Link
    to="settings"
    aria-label="Class settings"
    title="Class settings"
    className="grid size-11 place-items-center rounded-full text-primary-text hover:bg-hover md:hidden"
  >
    <MdOutlineSettings aria-hidden className="size-6" />
  </Link>
)

/** On larger screens the page's own title says this. */
const ClassHero = ({ c }) => (
  <div className="md:hidden">
    <HeroCard
      eyebrow={textOr(c.subject)}
      title={textOr(c.name)}
      detail={joinText([
        c.room,
        joinText([
          Array.isArray(c.repeat_days) ? c.repeat_days.join(', ') : '',
          joinText([c.starts_at, c.ends_at], ' – '),
        ]),
      ])}
    />
  </div>
)

function TeacherOverview({ c, data }) {
  const path = `/teacher/classes/${c.id}`
  const today = asMap(data.attendance_today)
  const tools = [
    {
      icon: MdOutlineHowToReg,
      title: 'Attendance',
      text: asBool(today.submitted) ? `${today.present}/${today.total} present today` : 'Not taken today',
      path: `${path}/attendance`,
    },
    {
      icon: MdOutlineAssignment,
      title: 'Assignments',
      text: `${asInt(data.due_this_week) ?? 0} due this week`,
      path: `${path}/assignments`,
    },
    {
      icon: MdBarChart,
      title: 'Grades',
      text:
        data.class_average === null || data.class_average === undefined
          ? 'No grades yet'
          : `${percentText(data.class_average)} class average`,
      path: `${path}/grades`,
    },
    {
      icon: MdOutlineGroups,
      title: 'Student Directory',
      text: plural(studentsIn(c), 'student'),
      path: `${path}/students`,
    },
    {
      icon: MdOutlineMenuBook,
      title: 'Course Material',
      text: 'Syllabus, readings, slides',
      path: `${path}/materials`,
    },
  ]
  return (
    <>
      <ClassHero c={c} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <Tools tools={tools} />
        <UpNext assignments={asMaps(data.up_next)} all={`${path}/assignments`} />
      </div>
    </>
  )
}

function StudentOverview({ c, data }) {
  const path = `/student/classes/${c.id}`
  const teacher = asMap(c.teacher)
  const upNext = asMaps(data.up_next)
  const absences = asInt(data.absences) ?? 0
  const missing = asInt(data.missing_work) ?? 0
  const tools = [
    { icon: MdOutlineAssignment, title: 'Assignments', text: 'Past and upcoming work', path: `${path}/assignments` },
    {
      icon: MdOutlineMenuBook,
      title: 'Course Material',
      text: 'Syllabus, readings, slides',
      path: `${path}/materials`,
    },
    { icon: MdBarChart, title: 'Grade Breakdown', text: 'Scores and feedback', path: `${path}/grades` },
    { icon: MdOutlineGroups, title: 'Classmates', text: 'Messages and study groups', path: `${path}/classmates` },
  ]
  return (
    <>
      <ClassHero c={c} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-4">
          {teacher.id && (
            <div className="lg:hidden">
              <PersonCard person={teacher} subtitle="Teacher" />
            </div>
          )}
          <Stats>
            <StatTile
              value={joinText([percentText(data.average_grade), data.letter], ' ')}
              label="Grade"
              note={!asBool(data.grades_visible) && 'Hidden by teacher'}
            />
            <StatTile
              value={percentText(data.attendance_rate)}
              label="Attendance"
              note={absences > 0 && plural(absences, 'absence')}
            />
            <StatTile value={upNext.length} label="Due soon" note={missing > 0 && `${missing} overdue`} />
          </Stats>
          <Tools tools={tools} />
        </div>
        <div className="space-y-6">
          {teacher.id && (
            <div className="max-lg:hidden">
              <PersonCard person={teacher} subtitle="Teacher" />
            </div>
          )}
          <UpNext assignments={upNext} all={`${path}/assignments`} />
        </div>
      </div>
    </>
  )
}

const PersonCard = ({ person, subtitle }) => (
  <ListCard>
    <Row
      leading={<Avatar name={person.name} url={person.avatar_url} />}
      title={textOr(person.name)}
      subtitle={subtitle}
      end={<MessageLink person={person} />}
    />
  </ListCard>
)

/** Opens the chat with someone. */
export function MessageLink({ person }) {
  const home = useHome()
  const label = `Message ${textOr(person.name)}`
  return (
    <Link
      to={`${home}/inbox/person/${person.id}`}
      state={{ person }}
      aria-label={label}
      title={label}
      className="grid size-11 place-items-center rounded-full text-primary-text hover:bg-hover"
    >
      <MdChatBubbleOutline aria-hidden className="size-5.5" />
    </Link>
  )
}
