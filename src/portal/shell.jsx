import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  MdAttachMoney,
  MdBarChart,
  MdChatBubbleOutline,
  MdCheckCircleOutline,
  MdClose,
  MdExpandMore,
  MdGridView,
  MdMenu,
  MdMenuOpen,
  MdNotificationsNone,
  MdOutlineApartment,
  MdOutlineMenuBook,
  MdOutlineSchool,
  MdOutlineSettings,
  MdOutlineShield,
  MdPeopleOutline,
  MdSearch,
} from 'react-icons/md'
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router'
import { api } from '@/api/client'
import { useGet } from '@/api/queries'
import { refreshUser, signOut } from '@/api/session'
import { cx } from '@/lib/cx'
import { asInt, asMaps, textOr } from '@/lib/json'
import { branchLabel, roleText } from '@/lib/portal'
import { joinText } from '@/lib/text'
import { agoText } from '@/lib/time'
import { Avatar, Logo } from '@/ui/basics'
import { Button, CountBadge, IconButton } from '@/ui/button'
import { confirm } from '@/ui/dialog'
import { useAction } from '@/ui/form'
import { Loaded, Loading } from '@/ui/states'
import { RecordList, RecordRow, useAccess } from './parts'

const pages = [
  ['Dashboard', MdGridView, 'dashboard'],
  ['Branches', MdOutlineApartment, 'branches'],
  ['Approvals', MdCheckCircleOutline, 'approvals'],
  ['Staff', MdPeopleOutline, 'staff'],
  ['Students', MdOutlineSchool, 'students'],
  ['Academics', MdOutlineMenuBook, 'academics'],
  ['Finance', MdAttachMoney, 'finance'],
  ['Reports', MdBarChart, 'reports'],
  ['Announcements', MdChatBubbleOutline, 'announcements'],
  ['Roles & Permissions', MdOutlineShield, 'roles-permissions'],
  ['Settings', MdOutlineSettings, 'settings'],
]

const MENU = 'classmaster.menu'

function useMedia(query) {
  return useSyncExternalStore(
    (tell) => {
      const media = window.matchMedia(query)
      media.addEventListener('change', tell)
      return () => media.removeEventListener('change', tell)
    },
    () => window.matchMedia(query).matches,
  )
}

/** The frame of the management portal: the menu, the top bar and the page. */
export function PortalShell() {
  const phone = useMedia('(max-width: 767.98px)')
  const roomy = useMedia('(min-width: 1200px)')
  // Open where there is room, until someone chooses.
  const [chosen, setChosen] = useState(() => localStorage.getItem(MENU))
  const [drawer, setDrawer] = useState(false)
  const open = chosen ? chosen === 'open' : roomy
  const { pathname } = useLocation()
  const { director } = useAccess()
  const requests = useGet('/approvals', undefined, { refetchInterval: 60_000 })
  const pending = asMaps(requests.data).filter((r) => r.status === 'pending').length
  useIdleSignOut()

  const [from, setFrom] = useState(pathname)
  if (from !== pathname) {
    setFrom(pathname)
    setDrawer(false)
  }
  const toggle = () => {
    if (phone) return setDrawer(true)
    localStorage.setItem(MENU, open ? 'closed' : 'open')
    setChosen(open ? 'closed' : 'open')
  }

  return (
    <div className="flex">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
        className="fixed top-2.5 left-3 z-50 -translate-y-20 rounded-control bg-primary px-4 py-2 font-semibold text-white focus:translate-y-0"
      >
        Skip to the content
      </a>
      {!phone && (
        <div
          className={cx(
            'sticky top-0 h-dvh shrink-0 overflow-hidden border-r border-line bg-card transition-[width] duration-180',
            open ? 'w-60' : 'w-18',
          )}
        >
          <Menu open={open} pending={pending} director={director} />
        </div>
      )}
      {phone && drawer && <Drawer onClose={() => setDrawer(false)} pending={pending} director={director} />}
      <div className="min-w-0 grow">
        <TopBar phone={phone} menuOpen={open} onMenu={toggle} />
        <main id="main" tabIndex={-1} className="outline-none">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

/** Only shows icons when it isn't open, with the names as tooltips. */
function Menu({ open, pending, director }) {
  const { canOpen } = useAccess()
  return (
    <nav aria-label="Main menu" className={cx('flex h-full flex-col', open ? 'w-60' : 'w-18')}>
      <div className="flex h-16 shrink-0 items-center pl-4.5">
        <Logo name={open} />
      </div>
      <ul className="grow space-y-1 overflow-y-auto px-3 py-2">
        {pages
          .filter(([, , path]) => canOpen(`/director/${path}`))
          .map(([label, Icon, path]) => {
            const badge = path === 'approvals' ? pending : 0
            return (
              <li key={path}>
                <NavLink
                  to={`/director/${path}`}
                  title={open ? undefined : label}
                  className={({ isActive }) =>
                    cx(
                      'relative flex h-11 items-center gap-3 rounded-control px-3.5 text-body transition-colors',
                      isActive ? 'bg-primary-soft font-bold text-primary-text' : 'font-medium hover:bg-hover',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon aria-hidden className={cx('size-5 shrink-0', !isActive && 'text-muted')} />
                      <span className={open ? 'grow truncate' : 'sr-only'}>{label}</span>
                      {badge > 0 &&
                        (open ? (
                          <CountBadge count={badge} />
                        ) : (
                          <span aria-hidden className="absolute top-2.5 right-2.5 size-2 rounded-full bg-danger-fill" />
                        ))}
                      {badge > 0 && (
                        <span className="sr-only">
                          , {badge} {director ? 'waiting for you' : 'waiting'}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            )
          })}
      </ul>
    </nav>
  )
}

function Drawer({ onClose, ...menu }) {
  const box = useRef(null)
  useEffect(() => {
    const dialog = box.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={box}
      aria-label="Main menu"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === box.current && onClose()}
      className="m-0 h-dvh max-h-none w-60 max-w-none overflow-hidden bg-card text-ink shadow-xl backdrop:bg-black/40"
    >
      <Menu open {...menu} />
      <IconButton
        label="Close the menu"
        icon={MdClose}
        onClick={onClose}
        className="absolute top-2.5 right-1.5 text-muted"
      />
    </dialog>
  )
}

// ── The top bar ──────────────────────────────────────────────────────────────

function TopBar({ phone, menuOpen, onMenu }) {
  const notifications = useGet('/notifications', undefined, { refetchInterval: 60_000 })
  const unread = asMaps(notifications.data).filter((n) => !n.read_at).length
  const navigate = useNavigate()
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-1.5 border-b border-line bg-card px-2.5">
      <IconButton
        label={phone ? 'Open the menu' : menuOpen ? 'Make the menu smaller' : 'Make the menu larger'}
        icon={menuOpen && !phone ? MdMenuOpen : MdMenu}
        onClick={onMenu}
        className="text-muted"
      />
      {phone ? (
        <>
          <span className="grow">
            <span className="min-[30rem]:hidden">
              <Logo name={false} />
            </span>
            <span className="max-[29.99rem]:hidden">
              <Logo />
            </span>
          </span>
          <IconButton
            label="Search"
            icon={MdSearch}
            onClick={() => navigate('/director/search')}
            className="text-muted"
          />
        </>
      ) : (
        <div className="max-w-105 grow">
          <SearchBox />
        </div>
      )}
      <div className={cx('flex items-center gap-1', !phone && 'ml-auto')}>
        <Popover label="Notifications" badge={unread}>
          {(close) => <Notifications onClose={close} />}
        </Popover>
        <Popover account>{(close) => <AccountMenu onClose={close} />}</Popover>
      </div>
    </header>
  )
}

/** Something that opens below its button, and closes with Esc or a click anywhere else. */
function Popover({ label, badge = 0, account, children }) {
  const { user } = useAccess()
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const button = useRef(null)
  useEffect(() => {
    if (!open) return
    const outside = (e) => !box.current?.contains(e.target) && setOpen(false)
    const escape = (e) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      button.current?.querySelector('button')?.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <div
      ref={box}
      className="sm:relative"
      onBlur={(e) => e.relatedTarget && !box.current?.contains(e.relatedTarget) && setOpen(false)}
    >
      <span ref={button}>
        {account ? (
          <button
            type="button"
            aria-expanded={open}
            title="Your account"
            onClick={() => setOpen(!open)}
            className="flex min-h-11 items-center gap-2 rounded-control px-2 hover:bg-hover"
          >
            <Avatar name={user.name} url={user.avatar_url} size={34} />
            <span className="max-w-40 truncate text-body font-semibold max-md:sr-only">
              {textOr(user.name, 'Your account')}
            </span>
            <MdExpandMore aria-hidden className="size-4.5 text-muted" />
          </button>
        ) : (
          <IconButton
            label={label}
            icon={MdNotificationsNone}
            badge={badge}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="text-muted"
          />
        )}
      </span>
      {open && (
        <div className="absolute top-full right-2.5 z-40 mt-1 animate-rise overflow-hidden rounded-card border border-line bg-card shadow-xl sm:right-0">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

function AccountMenu({ onClose }) {
  const { user } = useAccess()
  const leave = async () => {
    onClose()
    const sure = await confirm({
      title: 'Sign out?',
      message: 'You will need to sign in again to see your branches.',
      action: 'Sign out',
      danger: false,
    })
    if (sure) await signOut()
  }
  const item = 'flex min-h-11 w-full items-center px-4 text-left text-body -outline-offset-2 hover:bg-hover'
  return (
    <div className="w-64">
      <div className="border-b border-divider px-4 py-3">
        <p className="text-body font-semibold wrap-anywhere">{textOr(user.name)}</p>
        <p className="text-detail text-muted">
          {roleText(user.role)}, {branchLabel(user)}
        </p>
      </div>
      <Link to="/director/settings/security" onClick={onClose} className={item}>
        Password and security
      </Link>
      <button type="button" onClick={() => void leave()} className={item}>
        Sign out
      </button>
    </div>
  )
}

function Notifications({ onClose }) {
  const query = useGet('/notifications')
  const { busy, run } = useAction()
  const items = asMaps(query.data)
  return (
    <section
      aria-label="Notifications"
      className="flex max-h-[min(32.5rem,calc(100dvh-5rem))] w-[min(25rem,calc(100vw-1.25rem))] flex-col"
    >
      <div className="flex items-center gap-1 border-b border-divider py-1.5 pr-2 pl-5">
        <h2 className="grow text-heading">Notifications</h2>
        {items.some((n) => !n.read_at) && (
          <Button small kind="text" disabled={busy} onClick={() => void run(() => api.post('/notifications/read-all'))}>
            Mark all as read
          </Button>
        )}
        <IconButton label="Close" icon={MdClose} onClick={onClose} className="text-muted" />
      </div>
      <div className="overflow-y-auto px-5 py-3">
        <Loaded query={query} loading={<Loading blocks={['h-12', 'h-12']} />}>
          {() => (
            <RecordList empty="No notifications yet.">
              {items.map((n) => (
                <RecordRow
                  key={n.id}
                  title={textOr(n.title)}
                  subtitle={joinText([n.body, agoText(n.created_at)])}
                  end={
                    !n.read_at && (
                      <span role="img" aria-label="Not read yet" className="size-2 shrink-0 rounded-full bg-primary" />
                    )
                  }
                  onClick={n.read_at ? undefined : () => void run(() => api.post(`/notifications/${n.id}/read`))}
                />
              ))}
            </RecordList>
          )}
        </Loaded>
      </div>
    </section>
  )
}

/** Searches the whole school. It sits in the top bar, and on the search page of a phone. */
export function SearchBox({ autoFocus }) {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const query = pathname === '/director/search' ? (params.get('q') ?? '') : ''
  const [text, setText] = useState(query)
  const [shown, setShown] = useState(query)
  if (shown !== query) {
    setShown(query)
    setText(query)
  }
  return (
    <form
      role="search"
      className="relative"
      onSubmit={(e) => {
        e.preventDefault()
        if (text.trim()) navigate(`/director/search?q=${encodeURIComponent(text.trim())}`)
      }}
    >
      <MdSearch aria-hidden className="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" />
      <input
        type="search"
        aria-label="Search students, teachers and classes"
        placeholder="Search students, teachers, classes"
        autoFocus={autoFocus}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="control pl-10"
      />
    </form>
  )
}

// ── Leaving the portal open ──────────────────────────────────────────────────

/**
 * Signs out after the time set on the Security page. While someone is busy on a page that does not
 * call the server, such as a long form, it also keeps their session alive.
 */
function useIdleSignOut() {
  const { user } = useAccess()
  const minutes = asInt(user.auto_sign_out_minutes) ?? 0
  useEffect(() => {
    if (minutes <= 0) return
    let active = Date.now()
    let pinged = Date.now()
    const touch = () => (active = Date.now())
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']
    events.forEach((name) => window.addEventListener(name, touch, { passive: true, capture: true }))
    const check = () => {
      const now = Date.now()
      if (now - active >= minutes * 60_000) {
        void signOut(`You were signed out after ${minutes} minutes without activity.`)
      } else if (active > pinged && now - pinged >= (minutes * 60_000) / 3) {
        pinged = now
        refreshUser().catch(() => {}) // also picks up changed permissions
      }
    }
    const timer = setInterval(check, 20_000)
    // A computer that slept did not run the timer.
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      events.forEach((name) => window.removeEventListener(name, touch, { capture: true }))
    }
  }, [minutes])
}
