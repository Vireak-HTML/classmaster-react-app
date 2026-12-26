import { useEffect } from 'react'
import { MdAdd, MdChevronLeft, MdChevronRight, MdOutlineEventAvailable } from 'react-icons/md'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { api } from '@/api/client'
import { refreshAll, useGet } from '@/api/queries'
import { isTeacher, useUser } from '@/api/session'
import { need } from '@/lib/checks'
import { cx } from '@/lib/cx'
import { asInt, asMap, asMaps, textOr } from '@/lib/json'
import { classColor, eventTypes } from '@/lib/school'
import { joinText, plural } from '@/lib/text'
import {
  agoText,
  dayText,
  fromTimeField,
  isoDate,
  isSameDay,
  midSentence,
  mondayOf,
  monthNames,
  parseTime,
  plusDays,
  weekdayOf,
  weekdays,
} from '@/lib/time'
import { Card, EmptyNote, Note, SectionTitle } from '@/ui/basics'
import { Button, ButtonLink, IconButton } from '@/ui/button'
import { confirm } from '@/ui/dialog'
import { ChoicePills, Field, Select, TextField } from '@/ui/fields'
import { Form, FormProblem, SubmitButton, useAction, useForm, useLeave } from '@/ui/form'
import { Loaded, Loading } from '@/ui/states'
import { timeChecks } from './class-forms'
import { Page, useHome } from './shell'

/** What an item of the calendar is, as shown on its card. */
function look(item, teacher) {
  if (item.kind === 'class') {
    return {
      kind: 'Class',
      detail: joinText([item.room, teacher ? plural(asInt(item.students_count) ?? 0, 'student') : item.teacher]),
      accent: classColor(item.color),
      due: false,
    }
  }
  if (item.kind === 'assignment')
    return { kind: 'Assignment due', detail: textOr(item.class), accent: 'var(--danger)', due: true }
  return {
    kind: eventTypes.find(([key]) => key === item.type)?.[1] ?? 'Event',
    detail: '',
    accent: 'var(--warning)',
    due: false,
  }
}

/** Classes, assignments that are due, and the person's own events: a day on a phone, a week where there is room. */
export function Calendar() {
  const teacher = isTeacher(useUser())
  const home = useHome()
  const navigate = useNavigate()
  const { busy, run } = useAction()
  // The day is in the address, so coming back from a class shows the same week.
  const [params, setParams] = useSearchParams()
  const today = new Date()
  const day = parseTime(params.get('day')) ?? today
  const monday = mondayOf(day)
  const week = [0, 1, 2, 3, 4, 5, 6].map((i) => plusDays(monday, i))
  const query = useGet('/calendar', { start: isoDate(monday), end: isoDate(week[6]) })
  const items = asMaps(asMap(query.data).items)
  const on = (d) => items.filter((i) => i.date === isoDate(d))
  const goTo = (d) =>
    setParams(isSameDay(d, today) ? {} : { day: isoDate(d) }, { replace: true, preventScrollReset: true })
  const isToday = isSameDay(day, today)
  const thisWeek = isSameDay(monday, mondayOf(today))

  const open = async (item) => {
    if (item.kind === 'class') return navigate(`${home}/classes/${item.id}`)
    if (item.kind === 'assignment') return navigate(`${home}/assignments/${item.id}`)
    const sure = await confirm({
      title: textOr(item.title),
      message: 'Delete this event? If it repeats, every date is deleted.',
      action: 'Delete',
      cancel: 'Keep it',
    })
    if (sure) await run(() => api.delete(`/calendar-events/${item.id}`), 'Event deleted.')
  }

  return (
    <Page
      title="Calendar"
      primary={{ label: 'New event', icon: MdAdd, to: `${home}/calendar/new?day=${isoDate(day)}` }}
    >
      <div className="flex items-center gap-1">
        <h2 className="grow text-heading md:text-xl" aria-live="polite">
          {monthNames[day.getMonth()]} {day.getFullYear()}
        </h2>
        {!thisWeek && (
          <Button small kind="text" onClick={() => goTo(today)} className="max-md:hidden">
            This week
          </Button>
        )}
        <IconButton label="Previous week" icon={MdChevronLeft} onClick={() => goTo(plusDays(day, -7))} />
        <IconButton label="Next week" icon={MdChevronRight} onClick={() => goTo(plusDays(day, 7))} />
      </div>

      {/* A phone: pick a day, then its list. */}
      <div className="space-y-4 lg:hidden">
        <Card className="grid grid-cols-7 p-1.5">
          {week.map((d) => {
            const selected = isSameDay(d, day)
            const now = isSameDay(d, today)
            const planned = on(d).length > 0
            return (
              <button
                key={isoDate(d)}
                type="button"
                aria-pressed={selected}
                aria-label={joinText([dayText(d), now && 'today', planned && 'something planned'], ', ')}
                onClick={() => goTo(d)}
                className={cx(
                  'flex flex-col items-center gap-0.5 rounded-xl py-2',
                  selected ? 'bg-primary text-white' : cx('hover:bg-hover', now && 'text-primary-text'),
                )}
              >
                <span className="text-xs font-medium">{weekdays[weekdayOf(d)]}</span>
                <span className={now ? 'font-bold' : ''}>{d.getDate()}</span>
                <span className={cx('size-1.5 rounded-full', planned && 'bg-current')} />
              </button>
            )
          })}
        </Card>
        <SectionTitle
          title={isToday ? 'Today' : dayText(day)}
          subtitle={
            isToday && query.data
              ? plural(on(day).filter((i) => i.kind === 'class').length, 'class today', 'classes today')
              : undefined
          }
          action={
            !isToday && (
              <Button small kind="text" onClick={() => goTo(today)}>
                Back to today
              </Button>
            )
          }
        />
        <Loaded query={query}>
          {() =>
            on(day).length === 0 ? (
              <EmptyNote icon={MdOutlineEventAvailable}>Nothing planned for this day.</EmptyNote>
            ) : (
              <ul className="space-y-3">
                {on(day).map((item, i) => {
                  const { kind, detail, accent, due } = look(item, teacher)
                  return (
                    <li key={i} className="flex gap-2">
                      <div className="w-18 shrink-0 pt-3.5 text-xs">
                        <p className="font-medium">{textOr(item.starts_at, 'All day')}</p>
                        {!due && <p className="text-muted">{textOr(item.ends_at)}</p>}
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void open(item)}
                        className="card relative min-w-0 grow overflow-hidden py-3 pr-4 pl-5 text-left hover:bg-hover"
                      >
                        <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: accent }} />
                        <span className={cx('block text-xs font-medium', due ? 'text-danger' : 'text-primary-text')}>
                          {kind}
                        </span>
                        <span className="block text-heading wrap-anywhere">{textOr(item.title)}</span>
                        {detail && <span className="block text-detail text-muted">{detail}</span>}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )
          }
        </Loaded>
      </div>

      {/* A larger screen: the whole week. */}
      <div className="hidden lg:block">
        <Loaded query={query} loading={<Loading blocks={['h-96']} />}>
          {() => (
            <div className="card grid min-h-112 grid-cols-7 divide-x divide-divider overflow-hidden">
              {week.map((d) => {
                const now = isSameDay(d, today)
                return (
                  <section
                    key={isoDate(d)}
                    aria-label={dayText(d)}
                    className={cx('min-w-0', now && 'bg-primary-soft/30')}
                  >
                    <h3
                      className={cx(
                        'border-b border-divider py-3 text-center text-xs font-medium',
                        now ? 'text-primary-text' : 'text-muted',
                      )}
                    >
                      {weekdays[weekdayOf(d)]}
                      <span
                        className={cx(
                          'mx-auto mt-1 grid size-9 place-items-center rounded-full text-base',
                          now ? 'bg-primary font-semibold text-white' : 'text-ink',
                        )}
                      >
                        {d.getDate()}
                      </span>
                    </h3>
                    <ul className="space-y-2 p-2">
                      {on(d).map((item, i) => {
                        const { kind, detail, accent, due } = look(item, teacher)
                        return (
                          <li key={i}>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void open(item)}
                              title={joinText([item.title, detail])}
                              className="relative w-full overflow-hidden rounded-lg border border-line bg-card py-2 pr-1.5 pl-3 text-left text-xs hover:bg-hover"
                            >
                              <span
                                aria-hidden
                                className="absolute inset-y-0 left-0 w-1"
                                style={{ background: accent }}
                              />
                              <span className="block text-muted">{textOr(item.starts_at, 'All day')}</span>
                              <span className="block text-detail leading-snug font-semibold wrap-break-word">
                                {textOr(item.title)}
                              </span>
                              <span className={cx('block', due ? 'text-danger' : 'text-muted')}>
                                {due ? kind : detail || kind}
                              </span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                )
              })}
            </div>
          )}
        </Loaded>
        {query.data && items.length === 0 && (
          <Note className="mt-3 text-center text-muted">Nothing planned this week.</Note>
        )}
      </div>
    </Page>
  )
}

const repeats = [
  ['does_not_repeat', 'Does not repeat'],
  ['daily', 'Every day'],
  ['weekly', 'Every week'],
  ['monthly', 'Every month'],
]

/** Adds an event to the person's own calendar. */
export function NewEvent() {
  const home = useHome()
  const leave = useLeave()
  const [params] = useSearchParams()
  const today = new Date()
  const form = useForm(
    {
      title: params.get('title') ?? '',
      type: 'reminder',
      day: params.get('day') ?? isoDate(today),
      starts: '',
      ends: '',
      repeat: 'does_not_repeat',
    },
    { title: need('Enter a title.'), day: need('Choose a date.'), ...timeChecks('event', true) },
  )
  const save = form.submit(async (v) => {
    await api.post('/calendar-events', {
      title: v.title.trim(),
      type: v.type,
      event_date: v.day,
      starts_at: fromTimeField(v.starts),
      ends_at: fromTimeField(v.ends),
      repeat_rule: v.repeat,
    })
    return () => leave(`${home}/calendar?day=${v.day}`, 'Added to your calendar.')
  })
  return (
    <Page narrow title="New Event" back={`${home}/calendar`}>
      <Form form={form} onSubmit={save} className="space-y-5">
        <TextField label="Title" hint="e.g. Parent-teacher meeting" {...form.field('title')} />
        <Field id="type" label="Type" group>
          <ChoicePills
            label="Type"
            options={eventTypes}
            selected={[form.values.type]}
            onPick={(type) => form.set({ type })}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Date"
            type="date"
            min={`${today.getFullYear() - 1}-01-01`}
            max={`${today.getFullYear() + 3}-12-31`}
            {...form.field('day')}
          />
          <Select label="Repeat" options={repeats} {...form.field('repeat')} />
          <TextField label="Starts" type="time" help="Leave empty for all day." {...form.field('starts')} />
          <TextField label="Ends (optional)" type="time" {...form.field('ends')} />
        </div>
        <Note>Only you can see your events.</Note>
        <FormProblem form={form} />
        <div className="md:text-right max-md:*:w-full">
          <SubmitButton form={form}>Save event</SubmitButton>
        </div>
      </Form>
    </Page>
  )
}

/** Opening it marks it as read. */
export function Announcement() {
  const { announcementId } = useParams()
  const home = useHome()
  const query = useGet(`/announcements/${announcementId}`)
  return (
    <Page
      narrow
      title="Announcement"
      back={`${home}/notifications`}
      bottom={
        query.data && (
          <ButtonLink kind="soft" to={`${home}/calendar/new?title=${encodeURIComponent(textOr(query.data.title))}`}>
            Add to calendar
          </ButtonLink>
        )
      }
    >
      <Loaded query={query}>{(news) => <News news={news} key={news.id} />}</Loaded>
    </Page>
  )
}

function News({ news }) {
  useEffect(() => {
    void api.post(`/announcements/${news.id}/read`).then(refreshAll, () => {})
  }, [news.id])
  return (
    <Card className="p-5 md:p-8">
      <h2 className="text-xl font-semibold wrap-anywhere">{textOr(news.title)}</h2>
      <Note>Posted by your school · {midSentence(agoText(news.sent_at ?? news.created_at))}</Note>
      <p className="mt-4 whitespace-pre-line wrap-anywhere">{textOr(news.message)}</p>
    </Card>
  )
}
