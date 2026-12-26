import { useEffect } from 'react'
import {
  MdArrowBack,
  MdCalendarToday,
  MdChatBubble,
  MdChatBubbleOutline,
  MdNotifications,
  MdNotificationsNone,
  MdOutlineCalendarToday,
  MdOutlineSchool,
  MdPerson,
  MdPersonOutline,
  MdSchool,
} from 'react-icons/md'
import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import { useGet } from '@/api/queries'
import { isTeacher, useUser } from '@/api/session'
import { cx } from '@/lib/cx'
import { asMaps, textOr } from '@/lib/json'
import { textScaleFor, unreadIn } from '@/lib/school'
import { Avatar, Logo, Note } from '@/ui/basics'
import { Button, ButtonLink, CountBadge, IconButton } from '@/ui/button'

/** The start of every page of the signed-in person: "/teacher" or "/student". */
export const useHome = () => (isTeacher(useUser()) ? '/teacher' : '/student')

/** How much nobody has read yet. Asked again every minute, because nothing is pushed to a browser. */
export function useUnread() {
  const conversations = useGet('/conversations', undefined, { refetchInterval: 60_000 })
  const notifications = useGet('/notifications', undefined, { refetchInterval: 60_000 })
  return {
    messages: asMaps(conversations.data).reduce((sum, c) => sum + unreadIn(c), 0),
    news: asMaps(notifications.data).filter((n) => !n.read_at).length,
  }
}

export function SchoolShell() {
  const user = useUser()
  const home = useHome()
  const { pathname } = useLocation()
  const { messages, news } = useUnread()

  // The look of this side, and what the person chose under Appearance.
  useEffect(() => {
    const root = document.documentElement
    const system = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = user.appearance === 'dark' || (user.appearance === 'system' && system.matches)
      root.dataset.app = 'school'
      root.dataset.theme = dark ? 'dark' : 'light'
      root.style.setProperty('--text-scale', String(textScaleFor(user.text_scale)))
    }
    apply()
    system.addEventListener('change', apply)
    return () => {
      system.removeEventListener('change', apply)
      delete root.dataset.app
      delete root.dataset.theme
      root.style.removeProperty('--text-scale')
    }
  }, [user.appearance, user.text_scale])

  const tabs = [
    { path: 'classes', also: ['assignments'], label: 'Classes', icon: MdOutlineSchool, active: MdSchool },
    { path: 'calendar', label: 'Calendar', icon: MdOutlineCalendarToday, active: MdCalendarToday },
    { path: 'inbox', label: 'Inbox', icon: MdChatBubbleOutline, active: MdChatBubble, badge: messages },
    // On a phone these are behind the bell in the inbox, so the bar keeps its four tabs.
    {
      path: 'notifications',
      also: ['announcements'],
      label: 'Notifications',
      icon: MdNotificationsNone,
      active: MdNotifications,
      badge: news,
      desktop: true,
    },
    { path: 'account', also: ['settings', 'help'], label: 'Account', icon: MdPersonOutline, active: MdPerson },
  ]
  // Pages above a tab have the whole phone to themselves, with a back button.
  const [, page = '', deeper] = pathname.split('/').filter(Boolean)
  const onTab = !deeper

  return (
    <div className="md:flex">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
        className="fixed top-2 left-2 z-50 -translate-y-20 rounded-control bg-primary px-4 py-2 font-semibold text-white focus:translate-y-0"
      >
        Skip to content
      </a>

      <nav
        aria-label="Main"
        className="sticky top-0 hidden h-dvh w-25 shrink-0 flex-col border-r border-line bg-card px-2 py-5 md:flex xl:w-64 xl:px-4"
      >
        <div className="mb-6 flex justify-center xl:justify-start xl:px-2">
          <span className="xl:hidden">
            <Logo name={false} />
          </span>
          <span className="hidden xl:inline">
            <Logo />
          </span>
        </div>
        <ul className="space-y-1">
          {tabs.map(({ path, also, label, icon: Icon, active: Active, badge = 0 }) => {
            const isActive = page === path || also?.includes(page)
            return (
              <li key={path}>
                <Link
                  to={`${home}/${path}`}
                  aria-current={isActive ? 'page' : undefined}
                  className={cx(
                    'relative flex flex-col items-center gap-1 rounded-control px-1 py-2.5 text-xs font-medium transition-colors xl:min-h-12 xl:flex-row xl:gap-3 xl:px-3 xl:text-body',
                    isActive ? 'bg-primary-soft font-semibold text-primary-text' : 'text-muted hover:bg-hover',
                  )}
                >
                  {isActive ? <Active aria-hidden className="size-6" /> : <Icon aria-hidden className="size-6" />}
                  <span className="max-w-full truncate xl:grow">{label}</span>
                  {badge > 0 && <CountBadge count={badge} className="absolute top-1 right-3 xl:static" />}
                  {badge > 0 && <span className="sr-only">{badge} unread</span>}
                </Link>
              </li>
            )
          })}
        </ul>
        <div className="mt-auto hidden items-center gap-3 rounded-control px-2 py-2 xl:flex">
          <Avatar name={user.name} url={user.avatar_url} />
          <span className="min-w-0">
            <span className="block truncate text-detail font-semibold">{textOr(user.name)}</span>
            <span className="block truncate text-xs text-muted">
              {isTeacher(user) ? 'Teacher' : `Student ${textOr(user.student_code)}`}
            </span>
          </span>
        </div>
      </nav>

      <main id="main" tabIndex={-1} className={cx('min-w-0 grow outline-none', onTab && 'max-md:pb-20')}>
        <Outlet />
      </main>

      {onTab && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-20 border-t border-divider bg-card pb-safe md:hidden"
        >
          <ul className="flex">
            {tabs
              .filter((t) => !t.desktop)
              .map(({ path, also, label, icon: Icon, active: Active, badge = 0 }) => {
                const isActive = page === path || also?.includes(page)
                const count = path === 'inbox' ? badge + news : badge
                return (
                  <li key={path} className="grow basis-0">
                    <Link
                      to={`${home}/${path}`}
                      aria-current={isActive ? 'page' : undefined}
                      className={cx(
                        'flex h-18 flex-col items-center justify-center gap-1 text-xs -outline-offset-2',
                        isActive ? 'font-semibold text-primary-text' : 'font-medium text-muted',
                      )}
                    >
                      <span
                        className={cx(
                          'relative grid h-8 w-16 place-items-center rounded-full transition-colors',
                          isActive && 'bg-primary-soft',
                        )}
                      >
                        {isActive ? <Active aria-hidden className="size-6" /> : <Icon aria-hidden className="size-6" />}
                        {count > 0 && <CountBadge count={count} className="absolute -top-1 right-1" />}
                      </span>
                      {label}
                      {count > 0 && <span className="sr-only">{count} unread</span>}
                    </Link>
                  </li>
                )
              })}
          </ul>
        </nav>
      )}
    </div>
  )
}

/**
 * The frame of every page of teachers and students.
 * - `back`: Where the back button goes when the page was opened directly. A tab has none.
 * - `actions`: Icon buttons at the end of the bar.
 * - `primary`: The one thing a list page is for: floats above the list on a phone, and sits beside the title elsewhere.
 * - `bottom`: Stays in sight at the bottom of a phone.
 * - `narrow`: For reading and filling in: lines that aren't too long on a large screen.
 * - `tabs`: Below the title where there is room, such as the parts of a class.
 * - `heading`: What the page is part of, which takes the place of the title where the tabs already say it.
 */
export function Page({ title, subtitle, back, actions, primary, bottom, narrow, tabs, heading, children }) {
  const navigate = useNavigate()
  const goBack = () => {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1)
    else navigate(back, { replace: true })
  }
  const width = cx('mx-auto w-full px-4 md:px-8', narrow ? 'max-w-3xl' : 'max-w-6xl')
  // Above the tabs on a phone, and beside the title elsewhere.
  const floating = 'max-md:fixed max-md:right-4 max-md:z-10 max-md:rounded-2xl max-md:shadow-lg'
  const place = back
    ? 'max-md:bottom-[calc(1rem+env(safe-area-inset-bottom))]'
    : 'max-md:bottom-[calc(5.5rem+env(safe-area-inset-bottom))]'

  return (
    <>
      <title>{`${heading ? `${title} · ${heading.title}` : title} · ClassMaster`}</title>
      <header className="sticky top-0 z-10 bg-page md:static">
        <div
          className={cx(
            width,
            'flex min-h-14 items-center gap-1 py-1.5 md:min-h-0 md:gap-3 md:pt-8 md:pb-5',
            back && 'max-md:pl-1.5',
          )}
        >
          {back && (
            <IconButton
              label="Back"
              icon={MdArrowBack}
              onClick={goBack}
              className={cx('text-ink md:-ml-2', heading && 'md:hidden')}
            />
          )}
          <div className="min-w-0 grow">
            <h1
              className={cx('truncate font-semibold md:text-2xl md:whitespace-normal', back ? 'text-xl' : 'text-2xl')}
            >
              {heading ? (
                <>
                  <span className="md:hidden">{title}</span>
                  <span className="hidden md:inline">{heading.title}</span>
                </>
              ) : (
                title
              )}
            </h1>
            {(subtitle || heading) && (
              <Note className="truncate text-muted">
                {heading ? (
                  <>
                    <span className="md:hidden">{heading.title}</span>
                    <span className="hidden md:inline">{heading.subtitle}</span>
                  </>
                ) : (
                  subtitle
                )}
              </Note>
            )}
          </div>
          {actions}
          {primary &&
            ('to' in primary ? (
              <ButtonLink to={primary.to} icon={primary.icon} className={cx(floating, place, 'shrink-0')}>
                {primary.label}
              </ButtonLink>
            ) : (
              <Button onClick={primary.onClick} icon={primary.icon} className={cx(floating, place, 'shrink-0')}>
                {primary.label}
              </Button>
            ))}
        </div>
        {tabs && <div className={cx(width, 'hidden md:block')}>{tabs}</div>}
      </header>
      <div className={cx(width, 'space-y-4 pt-2 md:pt-1 md:pb-12', primary ? 'pb-24' : 'pb-6')}>
        {children}
        {bottom && (
          <div className="sticky bottom-0 -mx-4 bg-page px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:mx-0 md:flex md:justify-end md:gap-3 md:bg-transparent md:px-0 md:pt-4 max-md:[&_button]:w-full max-md:[&_a]:w-full">
            {bottom}
          </div>
        )}
      </div>
    </>
  )
}
