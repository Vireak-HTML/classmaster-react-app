import { useQuery } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  MdArrowBack,
  MdArrowUpward,
  MdChatBubbleOutline,
  MdDoneAll,
  MdNotificationsNone,
  MdOutlineAssignment,
  MdOutlineCampaign,
  MdOutlineEdit,
  MdOutlineHowToReg,
} from 'react-icons/md'
import { Link, useLocation, useNavigate, useOutlet, useParams } from 'react-router'
import { api, errorText } from '@/api/client'
import { queries, refreshAll, useGet } from '@/api/queries'
import { isTeacher, useUser } from '@/api/session'
import { cx } from '@/lib/cx'
import { asInt, asMap, asMaps, textOr } from '@/lib/json'
import { conversationTitle, otherPerson, unreadIn } from '@/lib/school'
import { capitalize, joinText, matches, plural } from '@/lib/text'
import { agoText, clockText, dayText, isSameDay, parseTime } from '@/lib/time'
import { Avatar, EmptyNote, ListCard, Note, Row, SectionTitle, SquareBadge } from '@/ui/basics'
import { CountBadge, IconButton, Spinner } from '@/ui/button'
import { FilterPills, SearchField } from '@/ui/fields'
import { useAction, useLeave } from '@/ui/form'
import { Loaded, LoadFailed, Loading } from '@/ui/states'
import { showMessage } from '@/ui/toast'
import { Page, useHome, useUnread } from './shell'

/** The list of conversations, with the open one beside it where there is room. */
export function Inbox() {
  const chat = useOutlet()
  return (
    <div className="lg:flex lg:h-dvh">
      <div
        className={cx('lg:w-100 lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-line', chat && 'max-lg:hidden')}
      >
        <Conversations />
      </div>
      <div className={cx('min-w-0 grow', !chat && 'max-lg:hidden')}>
        {chat ?? (
          <div className="grid h-full place-items-center">
            <EmptyNote title="Your messages" icon={MdChatBubbleOutline}>
              Choose a conversation, or start a new one.
            </EmptyNote>
          </div>
        )}
      </div>
    </div>
  )
}

function Conversations() {
  const me = useUser()
  const home = useHome()
  const { news } = useUnread()
  const query = useGet('/conversations')
  const [show, setShow] = useState('all')
  const [search, setSearch] = useState('')
  const { conversationId } = useParams()

  return (
    <Page
      title="Inbox"
      primary={{ label: 'New message', icon: MdOutlineEdit, to: `${home}/inbox/new` }}
      actions={<NotificationsLink home={home} news={news} />}
    >
      <Loaded query={query}>
        {(data) => {
          const all = asMaps(data)
          const shown = all.filter(
            (c) =>
              (show === 'all' || unreadIn(c) > 0) &&
              matches(search, [conversationTitle(c, me.id), asMaps(c.messages)[0]?.body]),
          )
          if (all.length === 0) {
            return (
              <EmptyNote title="No messages yet" icon={MdChatBubbleOutline}>
                {isTeacher(me) ? 'Write to a student or to a whole class.' : 'Write to your teachers and classmates.'}
              </EmptyNote>
            )
          }
          return (
            <>
              <SearchField hint="Search messages" value={search} onChange={setSearch} />
              <FilterPills
                label="Show"
                options={[
                  ['all', 'All'],
                  ['unread', `Unread ${all.filter((c) => unreadIn(c) > 0).length}`],
                ]}
                value={show}
                onChange={setShow}
              />
              {shown.length === 0 ? (
                <Note className="text-center text-muted">
                  {show === 'unread' && !search ? 'You have read everything.' : 'Nothing matches.'}
                </Note>
              ) : (
                <ListCard>
                  {shown.map((c) => (
                    <ConversationRow key={c.id} c={c} open={String(c.id) === conversationId} />
                  ))}
                </ListCard>
              )}
            </>
          )
        }}
      </Loaded>
    </Page>
  )
}

/** On larger screens the notifications are in the menu. */
const NotificationsLink = ({ home, news }) => (
  <Link
    to={`${home}/notifications`}
    aria-label={news > 0 ? `Notifications, ${news} new` : 'Notifications'}
    className="relative grid size-11 place-items-center rounded-full text-primary-text hover:bg-hover md:hidden"
  >
    <MdNotificationsNone aria-hidden className="size-6" />
    {news > 0 && <CountBadge count={news} className="absolute top-0.5 right-0.5" />}
  </Link>
)

function ConversationRow({ c, open }) {
  const me = useUser()
  const home = useHome()
  const last = asMaps(c.messages)[0]
  const title = conversationTitle(c, me.id)
  const count = unreadIn(c)
  return (
    <Link
      to={`${home}/inbox/${c.id}`}
      aria-current={open || undefined}
      className="flex items-center gap-3 px-4 py-3 -outline-offset-2 transition-colors hover:bg-hover aria-[current]:bg-primary-soft"
    >
      <Avatar name={title} url={c.school_class_id ? null : otherPerson(c, me.id).avatar_url} />
      <span className="min-w-0 grow">
        <span className={cx('block truncate', count > 0 ? 'font-semibold' : 'font-medium')}>{title}</span>
        <span className="block truncate text-detail text-muted">
          {last && `${asInt(last.sender_id) === asInt(me.id) ? 'You: ' : ''}${textOr(last.body).replace(/\s+/g, ' ')}`}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1 text-xs text-muted">
        {agoText(last?.created_at ?? c.updated_at)}
        {count > 0 && (
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-white">
            {count}
            <span className="sr-only"> unread</span>
          </span>
        )}
      </span>
    </Link>
  )
}

// ── Starting a conversation ──────────────────────────────────────────────────

/** Picks who to write to. The chat opens in its place. */
export function NewMessage() {
  const teacher = isTeacher(useUser())
  const home = useHome()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [asked, setAsked] = useState('')
  useEffect(() => {
    const typing = setTimeout(() => setAsked(search.trim()), 350)
    return () => clearTimeout(typing)
  }, [search])
  const query = useGet('/contacts', { q: asked }, { keep: true })

  return (
    <Page narrow title="New Message" back={`${home}/inbox`}>
      <SearchField
        hint={teacher ? 'Search students or classes' : 'Search teachers and classmates'}
        value={search}
        onChange={setSearch}
      />
      <Loaded query={query}>
        {(data) => {
          const classes = asMaps(data.classes)
          const people = asMaps(data.people)
          return (
            <>
              {classes.length + people.length === 0 && (
                <Note className="text-center text-muted">
                  {asked ? 'Nobody matches.' : 'Join or create a class to find people to write to.'}
                </Note>
              )}
              {classes.length > 0 && (
                <>
                  <SectionTitle title="Classes" />
                  <ListCard>
                    {classes.map((c) => (
                      <Row
                        key={c.id}
                        title={textOr(c.name)}
                        end={plural(asInt(c.students_count) ?? 0, 'student')}
                        onClick={() =>
                          navigate(`${home}/inbox/class/${c.id}`, {
                            replace: true,
                            state: { schoolClass: { id: c.id, name: c.name } },
                          })
                        }
                      />
                    ))}
                  </ListCard>
                </>
              )}
              {people.length > 0 && (
                <>
                  <SectionTitle title={teacher ? 'Students' : 'People'} />
                  <ListCard>
                    {people.map((p) => (
                      <Row
                        key={p.id}
                        leading={<Avatar name={p.name} url={p.avatar_url} />}
                        title={textOr(p.name)}
                        subtitle={p.role === 'teacher' ? 'Teacher' : undefined}
                        onClick={() =>
                          navigate(`${home}/inbox/person/${p.id}`, { replace: true, state: { person: p } })
                        }
                      />
                    ))}
                  </ListCard>
                </>
              )}
            </>
          )
        }}
      </Loaded>
    </Page>
  )
}

// ── One conversation ─────────────────────────────────────────────────────────

/**
 * Opened with a conversation, or from elsewhere with a person or, for its teacher, a class. Those two
 * look for the earlier conversation first, and make one with the first message when there is none.
 */
export function Chat() {
  const { conversationId, personId, classId } = useParams()
  const me = useUser()
  const { state } = useLocation()
  const all = useGet('/conversations')
  const list = asMaps(all.data)
  const conversation = conversationId
    ? list.find((c) => String(c.id) === conversationId)
    : list.find((c) =>
        classId
          ? String(c.school_class_id) === classId
          : !c.school_class_id && asMaps(c.participants).length === 2 && String(otherPerson(c, me.id).id) === personId,
      )
  const person = conversation && !conversation.school_class_id ? otherPerson(conversation, me.id) : asMap(state?.person)
  const isClass = Boolean(classId || conversation?.school_class_id)
  const title = conversation
    ? conversationTitle(conversation, me.id)
    : classId
      ? `${textOr(asMap(state?.schoolClass).name, 'Class')} · Class group`
      : textOr(person.name, 'New message')

  return (
    <ChatFrame
      key={conversationId ?? personId ?? classId}
      title={title}
      role={isClass ? '' : capitalize(textOr(person.role).replaceAll('_', ' '))}
      photo={isClass ? null : person.avatar_url}
      isClass={isClass}
      conversationId={asInt(conversation?.id)}
      classId={asInt(classId ?? conversation?.school_class_id)}
      personId={asInt(personId)}
      failed={all.error && !all.data ? all.error : null}
      missing={Boolean(conversationId && all.data && !conversation && !all.isFetching)}
      ready={Boolean(all.data)}
      onRetry={() => void all.refetch()}
    />
  )
}

/** Only what is new. The last few are asked for again, because of two messages sent at the same moment the older one can arrive last. */
async function newerMessages(path, known) {
  const after = known.length ? Number(known[Math.max(0, known.length - 5)].id) - 1 : null
  const found = asMaps(await api.get(`${path}/messages`, { after }))
  const ids = new Set(known.map((m) => m.id))
  const fresh = found.filter((m) => !ids.has(m.id))
  if (fresh.length === 0) return known
  await api.post(`${path}/read`)
  void queries.invalidateQueries({ queryKey: ['/conversations'] })
  return [...known, ...fresh].sort((a, b) => a.id - b.id)
}

function ChatFrame({
  title,
  role,
  photo,
  isClass,
  conversationId,
  classId,
  personId,
  failed,
  missing,
  ready,
  onRetry,
}) {
  const me = useUser()
  const home = useHome()
  const leave = useLeave()
  const { busy, run } = useAction()
  const [text, setText] = useState('')
  const path = `/conversations/${conversationId}`
  const key = ['chat', conversationId]
  // Nothing is pushed to a browser, so an open chat looks for new messages.
  const messages = useQuery({
    queryKey: key,
    queryFn: () => newerMessages(path, queries.getQueryData(key) ?? []),
    enabled: conversationId !== null,
    refetchInterval: 10_000,
    staleTime: 0,
  })
  const list = messages.data ?? []

  const send = async (event) => {
    event?.preventDefault()
    const body = text.trim()
    if (!body || busy) return
    const sent = await run(async () => {
      // This way a class group also includes students who joined since the last message.
      if (classId !== null && isTeacher(me)) await api.post('/conversations', { school_class_id: classId, body })
      else if (conversationId === null) await api.post('/conversations', { recipient_id: personId, body })
      else await api.post(`${path}/messages`, { body })
      await queries.invalidateQueries({ queryKey: ['/conversations'] })
      if (conversationId !== null) await messages.refetch()
    })
    if (sent) setText('')
  }

  const end = useRef(null)
  const last = list[list.length - 1]?.id
  useLayoutEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [last])

  const problem = failed ?? (messages.data ? null : messages.error)
  return (
    <div className="flex h-dvh flex-col">
      <title>{`${title} · ClassMaster`}</title>
      <header className="flex min-h-17 shrink-0 items-center gap-3 border-b border-line px-2 py-2 md:px-6">
        <IconButton
          label="Back"
          icon={MdArrowBack}
          onClick={() => leave(`${home}/inbox`)}
          className="text-ink lg:hidden"
        />
        <Avatar name={title} url={photo} />
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold">{title}</h1>
          {role && <Note className="truncate text-muted">{role}</Note>}
        </div>
      </header>

      <div className="min-h-0 grow overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 py-4 md:px-6">
          {problem ? (
            <LoadFailed error={problem} onRetry={() => (failed ? onRetry() : void messages.refetch())} />
          ) : missing ? (
            <EmptyNote icon={MdChatBubbleOutline}>This conversation is no longer there.</EmptyNote>
          ) : !ready || (conversationId !== null && !messages.data) ? (
            <Loading blocks={['h-12', 'h-18', 'h-12']} />
          ) : list.length === 0 ? (
            <EmptyNote title="No messages yet" icon={MdChatBubbleOutline}>
              {isClass ? 'Everyone in the class gets your message.' : 'Say hello.'}
            </EmptyNote>
          ) : (
            <ol aria-live="polite" className="flex flex-col gap-2.5">
              {list.map((m, i) => (
                <Bubble
                  key={m.id}
                  m={m}
                  before={list[i - 1]}
                  mine={asInt(m.sender_id) === asInt(me.id)}
                  showSender={isClass}
                />
              ))}
            </ol>
          )}
          <div ref={end} />
        </div>
      </div>

      {!missing && (
        <form onSubmit={(e) => void send(e)} className="shrink-0 border-t border-line pb-safe">
          <div className="mx-auto flex max-w-3xl items-end gap-2 px-4 py-3 md:px-6">
            <textarea
              aria-label="Message"
              placeholder="Message"
              rows={1}
              maxLength={5000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                // Enter sends on a computer. On a phone it starts a new line, and the button sends.
                if (
                  e.key === 'Enter' &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  window.matchMedia('(pointer: fine)').matches
                )
                  void send(e)
              }}
              className="control field-sizing-content max-h-36 resize-none py-2.5"
            />
            <button
              type="submit"
              aria-label="Send"
              title="Send"
              disabled={busy}
              className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-white transition-colors hover:bg-primary-strong disabled:opacity-60"
            >
              {busy ? <Spinner /> : <MdArrowUpward aria-hidden className="size-6" />}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

function Bubble({ m, before, mine, showSender }) {
  const at = parseTime(m.created_at) ?? new Date()
  const last = before && parseTime(before.created_at)
  return (
    <>
      {(!last || !isSameDay(last, at)) && (
        <li className="my-2 text-center text-detail text-muted">{isSameDay(at, new Date()) ? 'Today' : dayText(at)}</li>
      )}
      <li
        className={cx(
          'max-w-[80%] rounded-2xl px-4 py-2.5',
          mine ? 'self-end rounded-br-sm bg-primary text-white' : 'card self-start rounded-2xl rounded-bl-sm',
        )}
      >
        {mine ? (
          <span className="sr-only">You: </span>
        ) : (
          showSender && (
            <span className="block text-xs font-medium text-primary-text">{textOr(asMap(m.sender).name)}</span>
          )
        )}
        <p className="whitespace-pre-line wrap-anywhere">{textOr(m.body)}</p>
        <time dateTime={at.toISOString()} className={cx('block text-xs', mine ? 'text-white/90' : 'text-muted')}>
          {clockText(at.getHours(), at.getMinutes())}
        </time>
      </li>
    </>
  )
}

// ── Notifications ────────────────────────────────────────────────────────────

const kindOf = (n) =>
  ['attendance', 'low_attendance'].includes(n.type)
    ? 'attendance'
    : ['grade', 'assignment', 'assignment_missing', 'assignment_reminder'].includes(n.type)
      ? 'assignments'
      : 'news'
const kindLook = {
  all: [MdOutlineCampaign, 'warning'],
  news: [MdOutlineCampaign, 'warning'],
  assignments: [MdOutlineAssignment, 'info'],
  attendance: [MdOutlineHowToReg, 'success'],
}

export function Notifications() {
  const teacher = isTeacher(useUser())
  const home = useHome()
  const navigate = useNavigate()
  const query = useGet('/notifications')
  const [kind, setKind] = useState('all')
  const items = asMaps(query.data)

  const open = (n) => {
    if (!n.read_at) void api.post(`/notifications/${n.id}/read`).then(refreshAll, () => {})
    const data = asMap(n.data)
    if (data.announcement_id) return navigate(`${home}/announcements/${data.announcement_id}`)
    if (teacher) return
    if (data.assignment_id) return navigate(`${home}/assignments/${data.assignment_id}`)
    if (data.school_class_id) return navigate(`${home}/classes/${data.school_class_id}`)
  }
  const readAll = () => api.post('/notifications/read-all').then(refreshAll, (error) => showMessage(errorText(error)))

  return (
    <Page
      narrow
      title="Notifications"
      back={`${home}/account`}
      actions={
        <IconButton
          label="Mark all as read"
          icon={MdDoneAll}
          disabled={!items.some((n) => !n.read_at)}
          onClick={() => void readAll()}
        />
      }
    >
      <Loaded query={query}>
        {() => {
          const shown = items.filter((n) => kind === 'all' || kindOf(n) === kind)
          const now = new Date()
          const isToday = (n) => isSameDay(parseTime(n.created_at) ?? now, now)
          return (
            <>
              <FilterPills
                label="Show"
                options={[
                  ['all', 'All'],
                  ['assignments', 'Assignments'],
                  ['attendance', 'Attendance'],
                  ['news', 'News'],
                ]}
                value={kind}
                onChange={setKind}
              />
              {shown.length === 0 && (
                <EmptyNote title="Nothing yet" icon={MdNotificationsNone}>
                  News about your classes appears here.
                </EmptyNote>
              )}
              {[
                ['Today', shown.filter(isToday)],
                ['Earlier', shown.filter((n) => !isToday(n))],
              ].map(
                ([label, list]) =>
                  list.length > 0 && (
                    <section key={label} className="space-y-2">
                      <SectionTitle title={label} />
                      <ListCard>
                        {list.map((n) => {
                          const [icon, tone] = kindLook[kindOf(n)]
                          return (
                            <Row
                              key={n.id}
                              arrow={false}
                              leading={<SquareBadge icon={icon} tone={tone} />}
                              title={textOr(n.title)}
                              subtitle={joinText([n.body, agoText(n.created_at)], '\n')}
                              end={
                                !n.read_at && (
                                  <span
                                    role="img"
                                    aria-label="Unread"
                                    className="block size-2.5 rounded-full bg-primary"
                                  />
                                )
                              }
                              onClick={() => open(n)}
                            />
                          )
                        })}
                      </ListCard>
                    </section>
                  ),
              )}
            </>
          )
        }}
      </Loaded>
    </Page>
  )
}
