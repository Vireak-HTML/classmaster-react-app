import { NavLink, useParams } from 'react-router'
import { useGet } from '@/api/queries'
import { isTeacher, useUser } from '@/api/session'
import { cx } from '@/lib/cx'
import { asInt, asMap, asMaps, textOr } from '@/lib/json'
import { classColor, dueText, scheduleText, timeRange } from '@/lib/school'
import { codeText, joinText, percentText, scoreText } from '@/lib/text'
import { months, parseTime } from '@/lib/time'
import { Card, CoverLink, ListCard, Note, Pill, Row, SectionTitle, SquareBadge } from '@/ui/basics'
import { Button, ButtonLink } from '@/ui/button'
import { LoadFailed, Loading } from '@/ui/states'
import { showMessage } from '@/ui/toast'
import { Page, useHome } from './shell'

/**
 * The blue card at the top of a page, with what the page is about.
 * - `eyebrow`: The small line above the title.
 * - `suffix`: Smaller text after the title, such as the letter that goes with a grade.
 * - `figure`: Whether the title is a number to see from a distance.
 */
export function HeroCard({ eyebrow, title, suffix, detail, figure, end, children }) {
  return (
    <div className="flex items-start gap-3 rounded-card bg-linear-135 from-[#0050cb] to-[#0040a1] p-5 text-white md:p-6">
      <div className="min-w-0 grow space-y-1 text-detail wrap-anywhere">
        {eyebrow && <p className="font-semibold">{eyebrow}</p>}
        {title && (
          <p className={cx('leading-tight font-semibold', figure ? 'text-4xl' : 'text-2xl')}>
            {title} {suffix && <span className="ml-1 text-xl">{suffix}</span>}
          </p>
        )}
        {detail && <p className="whitespace-pre-line">{detail}</p>}
        {children}
      </div>
      {end}
    </div>
  )
}

/** A big number over a small label. */
export function StatTile({ value, label, tone = 'info', filled, note }) {
  const colors = {
    info: ['text-primary-text', 'bg-info-soft'],
    success: ['text-success', 'bg-success-soft'],
    warning: ['text-warning', 'bg-warning-soft'],
    danger: ['text-danger', 'bg-danger-soft'],
    neutral: ['text-muted', 'bg-track'],
  }
  const [text, background] = colors[tone]
  return (
    <div className={cx('min-w-0 rounded-card px-2 py-3 text-center md:py-4', filled ? cx(background, text) : 'card')}>
      <p className={cx('truncate text-2xl leading-tight font-semibold tabular-nums', text)}>{value}</p>
      <p className={cx('text-xs md:text-detail', !filled && 'text-muted')}>{label}</p>
      {note && <p className={cx('text-xs', !filled && 'text-danger')}>{note}</p>}
    </div>
  )
}
export const Stats = ({ children }) => <div className="grid auto-cols-fr grid-flow-col gap-3">{children}</div>

/** "Aug 16". */
export function DateBadge({ value }) {
  const date = parseTime(value)
  return (
    <SquareBadge>
      {date && (
        <span>
          {months[date.getMonth()]}
          <br />
          <span className="text-base leading-none">{date.getDate()}</span>
        </span>
      )}
    </SquareBadge>
  )
}

/** How far a piece of work is, or its score once it is graded. */
export function WorkPill({ status, score, points }) {
  const looks = {
    graded: [score === null || score === undefined ? 'Graded' : scoreText(score, points), 'success'],
    to_grade: ['Needs grading', 'info'],
    turned_in: ['Turned in', 'info'],
    late: ['Late', 'warning'],
    missing: ['Missing', 'danger'],
  }
  const [text, tone] = looks[String(status)] ?? ['Pending', 'neutral']
  return <Pill tone={tone}>{text}</Pill>
}

/**
 * A class in the list of a teacher or a student.
 * - `today`: Whether it meets today. If not, its days are shown too.
 * - `status`: How the class is doing today, such as "Ongoing".
 * - `note`: Small text in the last line, beside the action.
 */
export function ClassCard({ schoolClass, to, today, status, detail, note, action }) {
  const time = today ? timeRange(schoolClass.starts_at, schoolClass.ends_at) : scheduleText(schoolClass)
  return (
    <Card
      accent={classColor(schoolClass.color)}
      className="flex h-full flex-col p-4 pl-5 transition-shadow hover:shadow-md"
    >
      {(time || status) && (
        <div className="mb-2 flex flex-wrap items-center gap-2 text-detail text-muted">
          {time}
          {status && <Pill tone={status[1]}>{status[0]}</Pill>}
        </div>
      )}
      <h3 className="text-xl leading-snug font-semibold wrap-anywhere">
        <CoverLink to={to}>{textOr(schoolClass.name)}</CoverLink>
      </h3>
      {detail && <Note>{detail}</Note>}
      {(note || action) && (
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
          <Note>{note}</Note>
          {action && <div className="relative z-1">{action}</div>}
        </div>
      )}
    </Card>
  )
}

/** Cards side by side where there is room. */
export const CardGrid = ({ children }) => <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{children}</div>

/** What is due next in a class, soonest first. */
export function UpNext({ assignments, all, className }) {
  const home = useHome()
  return (
    <section className={cx('space-y-2', className)}>
      <SectionTitle
        title="Up next"
        action={
          <ButtonLink kind="text" small to={all}>
            View all
          </ButtonLink>
        }
      />
      {assignments.length === 0 ? (
        <Note>Nothing is due soon.</Note>
      ) : (
        <ListCard>
          {assignments.map((a) => (
            <Row
              key={a.id}
              leading={<DateBadge value={a.due_at} />}
              title={textOr(a.title)}
              subtitle={dueText(a.due_at)}
              to={`${home}/assignments/${a.id}`}
            />
          ))}
        </ListCard>
      )}
    </section>
  )
}

/** What someone wrote about a piece of work: feedback from the teacher or a note from the student. */
export const QuoteBox = ({ from, children }) => (
  <div className="rounded-control bg-track p-3 text-detail">
    {from && <p className="mb-1 text-xs font-medium text-muted">{from}</p>}
    <p className="whitespace-pre-line wrap-anywhere">{children}</p>
  </div>
)

/** A grade as the largest thing on the page. */
export function GradeHero({ label, grade, letter, detail, visible = true, end }) {
  if (!visible)
    return (
      <HeroCard eyebrow={label} detail={joinText(['Your teacher has hidden grades for this class.', detail], '\n')} />
    )
  if (grade === null || grade === undefined)
    return <HeroCard eyebrow={label} title="No grades yet" detail={detail} end={end} />
  return (
    <HeroCard figure eyebrow={label} title={percentText(grade)} suffix={textOr(letter)} detail={detail} end={end} />
  )
}

/** The code students type to join, with a copy button. */
export function JoinCodeCard({ code }) {
  return (
    <Card className="flex items-center gap-3 p-4">
      <span className="min-w-0 grow text-2xl font-semibold tracking-[0.2em] text-primary-text">{codeText(code)}</span>
      <Button
        kind="outline"
        small
        onClick={() =>
          navigator.clipboard.writeText(codeText(code)).then(
            () => showMessage('Join code copied.'),
            () => showMessage('Couldn’t copy. Select the code and copy it yourself.'),
          )
        }
      >
        Copy
      </Button>
    </Card>
  )
}

// ── Pages of one class ───────────────────────────────────────────────────────

const teacherParts = [
  ['', 'Overview'],
  ['attendance', 'Attendance'],
  ['assignments', 'Assignments'],
  ['grades', 'Grades'],
  ['students', 'Students'],
  ['materials', 'Materials'],
  ['settings', 'Settings'],
]
const studentParts = [
  ['', 'Overview'],
  ['assignments', 'Assignments'],
  ['materials', 'Materials'],
  ['grades', 'Grades'],
  ['classmates', 'Classmates'],
]

/** The parts of a class. On a phone they are the list on its first page. */
function ClassTabs({ id }) {
  const teacher = isTeacher(useUser())
  const home = useHome()
  return (
    <nav aria-label="Class" className="mb-5 flex gap-1 overflow-x-auto border-b border-line">
      {(teacher ? teacherParts : studentParts).map(([path, label]) => (
        <NavLink
          key={path}
          to={`${home}/classes/${id}${path && `/${path}`}`}
          end={!path}
          className={({ isActive }) =>
            cx(
              '-mb-px border-b-2 px-3.5 py-3 text-detail font-medium whitespace-nowrap -outline-offset-2 transition-colors',
              isActive ? 'border-primary text-primary-text' : 'border-transparent text-muted hover:text-ink',
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

/** The class of this page, which its first page and all others share. */
export function useClass() {
  const id = useParams().classId
  const query = useGet(`/classes/${id}/overview`)
  return { id, query, overview: asMap(query.data), schoolClass: asMap(asMap(query.data).class) }
}

/**
 * - `form`: Forms don't show the tabs, so nobody leaves them by accident.
 */
export function ClassPage({ children, form, back, ...page }) {
  const { id, query, overview, schoolClass } = useClass()
  const home = useHome()
  const name = textOr(schoolClass.name)
  return (
    <Page
      back={back ?? `${home}/classes/${id}`}
      {...(form
        ? { subtitle: name }
        : {
            tabs: <ClassTabs id={id} />,
            heading: {
              title: name || 'Class',
              subtitle: joinText([schoolClass.subject, schoolClass.room, scheduleText(schoolClass)]),
            },
          })}
      {...page}
      {...(!query.data && { primary: undefined, bottom: undefined })}
    >
      {query.data ? (
        children(schoolClass, overview)
      ) : query.error && !query.isFetching ? (
        <LoadFailed error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Loading />
      )}
    </Page>
  )
}

/** The class with this id in the list of the person, for pages that only know an assignment. */
export const classFrom = (classes, id) => asMaps(classes).find((c) => asInt(c.id) === asInt(id))
