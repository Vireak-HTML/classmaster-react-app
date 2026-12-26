import { useState } from 'react'
import { MdChevronRight, MdErrorOutline, MdOutlineInbox, MdOutlineInfo } from 'react-icons/md'
import { Link } from 'react-router'
import { cx } from '@/lib/cx'
import { textOr } from '@/lib/json'
import { initials } from '@/lib/text'

const toneClass = {
  info: 'bg-info-soft text-primary-text',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-track text-muted',
}
const toneText = {
  info: 'text-primary-text',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  neutral: 'text-muted',
}

/** A word or two about the state of something. */
export function Pill({ tone = 'info', children }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-full px-2.5 py-1 text-xs leading-tight font-medium whitespace-nowrap',
        toneClass[tone],
      )}
    >
      {children}
    </span>
  )
}

/** Something to know before going on, or the reason something didn't work. Read out when it appears. */
export function Notice({ tone = 'warning', children, action }) {
  const Icon = tone === 'danger' ? MdErrorOutline : MdOutlineInfo
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cx('flex items-start gap-2 rounded-control p-3 text-detail', toneClass[tone])}
    >
      <Icon aria-hidden className="mt-px size-5 shrink-0" />
      <div className="min-w-0 grow self-center wrap-anywhere">{children}</div>
      {action}
    </div>
  )
}

export const Note = ({ children, className }) => (
  <p className={cx('text-detail wrap-anywhere', className ?? 'text-muted')}>{children}</p>
)

export function Card({ children, className, accent }) {
  return (
    <div className={cx('card relative', accent && 'overflow-hidden', className ?? 'p-4 sm:p-5')}>
      {accent && <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: accent }} />}
      {children}
    </div>
  )
}

/** Rows in one card with a thin line between them. */
export const ListCard = ({ children, className }) => (
  <div className={cx('card divide-y divide-divider overflow-hidden', className)}>{children}</div>
)

/**
 * - `end`: Something short at the end, such as "3 new", a pill or a button.
 * - `arrow`: Whether there is an arrow at the end of a row that can be opened.
 */
export function Row({ title, subtitle, subtitleTone, danger, leading, end, to, onClick, disabled, arrow = true }) {
  const plain = !subtitle && !leading
  const content = (
    <>
      {leading}
      <span className="min-w-0 grow">
        <span className={cx('block text-body wrap-anywhere', !plain && 'font-medium', danger && 'text-danger')}>
          {title}
        </span>
        {subtitle && (
          <span
            className={cx(
              'block text-detail whitespace-pre-line wrap-anywhere',
              subtitleTone ? toneText[subtitleTone] : 'text-muted',
            )}
          >
            {subtitle}
          </span>
        )}
      </span>
      {end !== undefined && end !== null && <span className="shrink-0 text-right text-detail text-muted">{end}</span>}
      {arrow && (to || onClick) && <MdChevronRight aria-hidden className="size-5 shrink-0 text-muted" />}
    </>
  )
  const box = 'flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left'
  if (to)
    return (
      <Link to={to} className={cx(box, 'transition-colors -outline-offset-2 hover:bg-hover')}>
        {content}
      </Link>
    )
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={cx(box, 'transition-colors -outline-offset-2 hover:bg-hover disabled:opacity-60')}
      >
        {content}
      </button>
    )
  }
  return <div className={box}>{content}</div>
}

/** A small colored square at the start of a row, such as an icon, a date or the type of a file. */
export function SquareBadge({ tone = 'info', icon: Icon, children }) {
  return (
    <span
      aria-hidden
      className={cx(
        'grid size-11 shrink-0 place-items-center rounded-xl text-center text-[11px] leading-tight font-semibold',
        toneClass[tone],
      )}
    >
      {Icon ? <Icon className="size-5.5" /> : children}
    </span>
  )
}

/** The heading of a part of a page. */
export function SectionTitle({ title, subtitle, action }) {
  return (
    <div className="flex min-h-9 items-center gap-2">
      <div className="min-w-0 grow">
        <h2 className="text-heading">{title}</h2>
        {subtitle && <Note>{subtitle}</Note>}
      </div>
      {action}
    </div>
  )
}

export function Avatar({ name, url, size = 40 }) {
  const photo = textOr(url)
  const [broken, setBroken] = useState('')
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-primary-soft font-semibold text-primary-text select-none"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {photo && broken !== photo ? (
        <img src={photo} alt="" loading="lazy" className="size-full object-cover" onError={() => setBroken(photo)} />
      ) : (
        initials(name)
      )}
    </span>
  )
}

/** In place of a list with nothing in it: what will be here, and how to get it. */
export function EmptyNote({ title, children, icon: Icon = MdOutlineInbox, action }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <span aria-hidden className="mb-4 grid size-16 place-items-center rounded-full bg-primary-soft text-primary-text">
        <Icon className="size-7" />
      </span>
      {title && <p className="text-heading">{title}</p>}
      <Note className="max-w-md text-muted">{children}</Note>
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

/** The app's logo, with its name. */
export function Logo({ name = true, light }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        aria-hidden
        className={cx(
          'grid size-9 shrink-0 place-items-center rounded-[10px]',
          light ? 'bg-white text-[#0050cb]' : 'bg-primary text-white',
        )}
      >
        <svg viewBox="0 0 24 24" className="size-5.5" fill="currentColor">
          <path d="M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3L1 9l11 6 9-4.91V17h2V9L12 3z" />
        </svg>
      </span>
      {name && <span className="text-lg font-bold tracking-tight">ClassMaster</span>}
    </span>
  )
}

/** Opens what is behind it when any part of a card is clicked, while the card can hold other buttons. */
export const CoverLink = ({ to, children }) => (
  <Link
    to={to}
    className="after:absolute after:inset-0 after:rounded-card hover:text-primary-text focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ink"
  >
    {children}
  </Link>
)
