import { Link } from 'react-router'
import { cx } from '@/lib/cx'

const kinds = {
  primary: 'bg-primary text-white hover:bg-primary-strong',
  soft: 'bg-primary-soft text-primary-text hover:brightness-95',
  danger: 'bg-danger-fill text-white hover:brightness-90',
  outline: 'border border-field bg-card text-primary-text hover:bg-hover',
  text: 'text-primary-text hover:bg-hover',
  'text-danger': 'text-danger hover:bg-danger-soft',
}

const look = ({ kind = 'primary', small, wide }, extra) =>
  cx(
    'relative inline-flex items-center justify-center gap-2 rounded-control text-center font-semibold transition-[background-color,filter]',
    'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-track disabled:text-muted disabled:filter-none',
    small ? 'min-h-9 px-3 py-1.5 text-detail' : 'min-h-control px-4 py-2 text-body',
    kind.startsWith('text') && 'disabled:bg-transparent',
    wide && 'w-full',
    kinds[kind],
    extra,
  )

export function Spinner({ className = 'size-5' }) {
  return (
    <span
      aria-hidden
      className={cx(
        'inline-block shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent',
        className,
      )}
    />
  )
}

export function Button({
  kind,
  small,
  wide,
  icon: Icon,
  busy,
  children,
  className,
  disabled,
  type = 'button',
  ...rest
}) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={look({ kind, small, wide }, className)}
      {...rest}
    >
      {/* The words keep their place while it is busy, so the button doesn't change size. */}
      <span className={cx('inline-flex items-center gap-2', busy && 'opacity-0')}>
        {Icon && <Icon aria-hidden className="size-[1.15em] shrink-0" />}
        {children}
      </span>
      {busy && (
        <span className="absolute inset-0 grid place-items-center">
          <Spinner />
        </span>
      )}
    </button>
  )
}

export function ButtonLink({ kind, small, wide, icon: Icon, children, className, ...rest }) {
  return (
    <Link className={look({ kind, small, wide }, className)} {...rest}>
      {Icon && <Icon aria-hidden className="size-[1.15em] shrink-0" />}
      {children}
    </Link>
  )
}

export function IconButton({ label, icon: Icon, badge = 0, className, type = 'button', ...rest }) {
  return (
    <button
      type={type}
      aria-label={badge > 0 ? `${label}, ${badge} new` : label}
      title={label}
      className={cx(
        'relative grid size-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40',
        className ?? 'text-primary-text',
      )}
      {...rest}
    >
      <Icon aria-hidden className="size-6" />
      {badge > 0 && <CountBadge count={badge} className="absolute top-0.5 right-0.5" />}
    </button>
  )
}

export function CountBadge({ count, className }) {
  return (
    <span
      aria-hidden
      className={cx(
        'grid h-5 min-w-5 place-items-center rounded-full bg-danger-fill px-1.5 text-[11px] leading-none font-semibold text-white tabular-nums',
        className,
      )}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}
