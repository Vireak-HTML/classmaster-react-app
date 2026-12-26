import { useEffect, useId, useRef, useState } from 'react'
import { MdChevronRight, MdSearch } from 'react-icons/md'
import { Link, NavLink, useSearchParams } from 'react-router'
import { useUser } from '@/api/session'
import { api } from '@/api/client'
import { checkNewPassword, need } from '@/lib/checks'
import { cx } from '@/lib/cx'
import { asInt, asNum, textOr } from '@/lib/json'
import { can, canOpen, isDirector, isInvitePending, onLeave, relationName, statusText, statusTone } from '@/lib/portal'
import { matches, percentText } from '@/lib/text'
import { isoDate } from '@/lib/time'
import { Avatar, Note, Pill } from '@/ui/basics'
import { Button } from '@/ui/button'
import { Dialog } from '@/ui/dialog'
import { Field, TextField } from '@/ui/fields'
import { Form, FormProblem, SubmitButton, useForm } from '@/ui/form'
import { Loading } from '@/ui/states'
import { Table } from '@/ui/table'
import { showMessage } from '@/ui/toast'

/** The signed-in Director or manager, and what they may do. */
export function useAccess() {
  const user = useUser()
  return {
    user,
    director: isDirector(user),
    can: (permission, view = false) => can(user, permission, view),
    canOpen: (path) => canOpen(user, path),
  }
}

/** A filter that is part of the address, so a link or the back button shows the same list. */
export function useFilter(name) {
  const [params, setParams] = useSearchParams()
  return [
    params.get(name) ?? '',
    (value) =>
      setParams(
        (now) => {
          if (value) now.set(name, value)
          else now.delete(name)
          return now
        },
        { replace: true, preventScrollReset: true },
      ),
  ]
}

// ── Pages ────────────────────────────────────────────────────────────────────

/**
 * - `parents`: The pages above this one.
 * - `narrow`: For forms: fields that aren't too long on a large screen.
 */
export function Page({ title, subtitle, parents = [], actions, tabs, narrow, children }) {
  return (
    <div className={cx('mx-auto px-4 py-5 md:px-7 md:py-7', narrow ? 'max-w-3xl' : 'max-w-310')}>
      <title>{`${title} · ClassMaster`}</title>
      {parents.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-1">
          <ol className="flex flex-wrap items-center gap-1 text-detail text-muted">
            {parents.map(([label, path]) => (
              <li key={path} className="flex items-center gap-1">
                <Link to={path} className="py-1 font-medium text-primary-text hover:underline">
                  {label}
                </Link>
                <MdChevronRight aria-hidden className="size-4" />
              </li>
            ))}
            <li aria-current="page" className="max-w-60 truncate">
              {title}
            </li>
          </ol>
        </nav>
      )}
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 grow">
          <h1 className="text-2xl font-bold wrap-anywhere">{title}</h1>
          {subtitle && <Note>{subtitle}</Note>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
      </header>
      {tabs && <div className="mt-4">{tabs}</div>}
      <div className="mt-5 space-y-4.5">{children}</div>
    </div>
  )
}

/** Links between pages that belong together. */
export function Tabs({ label, tabs, side }) {
  return (
    <nav aria-label={label}>
      <ul
        className={cx(
          'no-scrollbar flex gap-1 overflow-x-auto border-b border-line',
          side && 'lg:flex-col lg:border-0',
        )}
      >
        {tabs.map(([name, path]) => (
          <li key={path} className="shrink-0">
            <NavLink
              end
              to={path}
              className={({ isActive }) =>
                cx(
                  'flex min-h-11 items-center border-b-2 px-3 text-body -outline-offset-2 transition-colors',
                  side && 'lg:rounded-control lg:border-0',
                  isActive
                    ? cx('border-primary font-bold text-primary-text', side && 'lg:bg-primary-soft')
                    : 'border-transparent font-medium text-muted hover:text-ink',
                  !isActive && side && 'lg:hover:bg-hover',
                )
              }
            >
              {name}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** Shown while a page with figures loads. */
export const PageLoading = ({ stats = 0 }) => <Loading blocks={stats ? ['h-28', 'h-64', 'h-40'] : ['h-64', 'h-40']} />

// ── Parts of a page ──────────────────────────────────────────────────────────

/**
 * - `flush`: The content goes up to the edges, for tables and lists.
 */
export const Section = ({ title, note, action, flush, className, children }) => (
  <section className={cx('card min-w-0', !flush && 'p-5', className)}>
    <div
      className={cx(
        'flex flex-wrap items-center justify-between gap-x-4 gap-y-2',
        flush ? 'px-5 pt-5 pb-3' : children !== undefined && 'mb-4',
      )}
    >
      <div className="min-w-0">
        <h2 className="text-heading">{title}</h2>
        {note && <Note>{note}</Note>}
      </div>
      {action}
    </div>
    {children}
  </section>
)

/** A table in a card, or a line of text when it has no rows. */
export const Records = ({ title, note, action, empty, before, ...table }) => (
  <Section flush title={title} note={note} action={action} className="overflow-hidden">
    {before && <div className="px-5 pb-4">{before}</div>}
    {table.rows.length === 0 ? (
      <Note className="px-5 pb-5 text-muted">{empty}</Note>
    ) : (
      <Table {...table} label={table.label ?? title} />
    )}
  </Section>
)

/** Cards next to each other. Four become two and two, never three and one. */
export const Grid = ({ children, min = 'four' }) => (
  <div
    className={cx(
      'grid',
      {
        four: 'grid-cols-2 gap-3 sm:gap-4.5 xl:grid-cols-4',
        three: 'grid-cols-1 gap-4.5 sm:grid-cols-2 lg:grid-cols-3',
        two: 'grid-cols-1 gap-4.5 lg:grid-cols-2',
      }[min],
    )}
  >
    {children}
  </div>
)

/** A main part with something smaller beside it, or below it where there is no room. */
export const Split = ({ children, sides = '3-2' }) => (
  <div
    className={cx(
      'grid grid-cols-1 items-start gap-4.5',
      {
        '1-1': 'lg:grid-cols-2',
        '3-2': 'lg:grid-cols-[3fr_2fr]',
        '2-1': 'lg:grid-cols-[2fr_1fr]',
        '1-2': 'lg:grid-cols-[1fr_2fr]',
      }[sides],
    )}
  >
    {children}
  </div>
)

/** Two fields next to each other, where there is room. */
export const Pair = ({ children }) => (
  <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">{children}</div>
)

/** One number with its label. The pill puts it in context and the note explains it. */
export const Stat = ({ label, value, pill, note }) => (
  <div className="card p-3.5 sm:p-4.5">
    <p className="text-detail text-muted">{label}</p>
    <p className="my-1 text-2xl sm:text-[1.75rem] leading-tight font-bold wrap-anywhere tabular-nums">{value}</p>
    {(pill || note) && (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {pill}
        {note && <Note>{note}</Note>}
      </div>
    )}
  </div>
)

const barColors = { primary: 'bg-primary', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger' }

/** A bar that is filled up to `progress`, from 0 to 1. The number has to be next to it as text. */
export const ProgressBar = ({ progress, color = 'primary' }) => (
  <div aria-hidden className="h-2 w-full overflow-hidden rounded-full bg-track">
    <div
      className={cx('h-full rounded-full', barColors[color])}
      style={{ width: `${Math.min(1, Math.max(0, progress || 0)) * 100}%` }}
    />
  </div>
)

/** A label, a bar and a number on one line. */
export const BarRow = ({ label, progress, value, color }) => (
  <li className="flex items-center gap-3.5">
    <span className="w-2/7 min-w-24 truncate text-body" title={label}>
      {label}
    </span>
    <span className="grow">
      <ProgressBar progress={progress} color={color} />
    </span>
    <span className="w-13 shrink-0 text-right text-body font-semibold tabular-nums">{value}</span>
  </li>
)
export const Bars = ({ children, empty }) =>
  children.length === 0 ? <Note>{empty}</Note> : <ul className="space-y-3.5">{children}</ul>

/** A percentage as a bar with its number, or a dash when there is no data. */
export function PercentBar({ value, low }) {
  const n = asNum(value)
  if (n === null) return '—'
  return (
    <span className="flex max-w-60 items-center gap-2.5">
      <ProgressBar progress={n / 100} color={low ? 'danger' : 'primary'} />
      <span className="w-13 shrink-0 text-right tabular-nums">{percentText(n)}</span>
    </span>
  )
}

export const StatusPill = ({ status }) => <Pill tone={statusTone(status)}>{statusText(status)}</Pill>

/** Whether a staff member is at work, on leave, or has not used their invite yet. */
export const StaffPill = ({ person }) =>
  isInvitePending(person) ? (
    <Pill tone="warning">Invite pending</Pill>
  ) : (
    <StatusPill status={onLeave(person) ? 'on_leave' : 'active'} />
  )

export const Person = ({ name }) => (
  <span className="flex items-center gap-2.5">
    <Avatar name={name} size={32} />
    <span className="min-w-0 font-semibold wrap-anywhere">{name}</span>
  </span>
)

/** A label above its value. */
export const Info = ({ label, children }) => (
  <div className="min-w-0">
    <dt className="text-detail text-muted">{label}</dt>
    <dd className="text-body font-semibold whitespace-pre-line wrap-anywhere">{children || '—'}</dd>
  </div>
)

/** A record in a short list: a title, a line about it and something at the end, such as its status. */
export function RecordRow({ title, subtitle, end, leading, below, to, onClick }) {
  const box = 'block w-full rounded-control px-2 py-2.5 text-left -outline-offset-2'
  const content = (
    <>
      <span className="flex items-center gap-3">
        {leading}
        <span className="min-w-0 grow">
          <span className="block text-body font-semibold wrap-anywhere">{title}</span>
          {subtitle && <span className="block text-detail text-muted wrap-anywhere">{subtitle}</span>}
        </span>
        {end}
      </span>
      {below && <span className="mt-2 block">{below}</span>}
    </>
  )
  return (
    <li>
      {to ? (
        <Link to={to} className={cx(box, 'transition-colors hover:bg-hover')}>
          {content}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={cx(box, 'transition-colors hover:bg-hover')}>
          {content}
        </button>
      ) : (
        <div className={box}>{content}</div>
      )}
    </li>
  )
}
export const RecordList = ({ children, empty }) =>
  children.length === 0 ? <Note>{empty}</Note> : <ul className="-mx-2 divide-y divide-divider">{children}</ul>

// ── Forms ────────────────────────────────────────────────────────────────────

/** The branches as options of a Select. */
export const branchOptions = (branches) => branches.map((b) => [String(b.id), textOr(b.name)])

export const today = () => isoDate(new Date())
export const notInFuture = (value) => (value > today() ? 'This date is in the future.' : undefined)

/** The end of a form on its own page. */
export const FormEnd = ({ form, action, onCancel }) => (
  <>
    <FormProblem form={form} />
    <div className="flex flex-wrap gap-2.5 max-sm:*:grow">
      <SubmitButton form={form}>{action}</SubmitButton>
      {onCancel && (
        <Button kind="soft" onClick={onCancel}>
          Cancel
        </Button>
      )}
    </div>
  </>
)

/** The end of a form in a dialog. */
export const DialogEnd = ({ form, action, onClose, danger }) => (
  <>
    <FormProblem form={form} />
    <div className="flex justify-end gap-2.5 pt-1">
      <Button kind="soft" onClick={onClose}>
        Cancel
      </Button>
      <Button type="submit" kind={danger ? 'danger' : 'primary'} busy={form.busy}>
        {action}
      </Button>
    </div>
  </>
)

export const firstPasswordHelp =
  'At least 8 characters. Give it to them yourself: no email is sent. They can change it later in their settings.'

/** Gives someone a new password, for example when they forgot theirs. `path` is their record in the API. */
export function SetPassword({ name, path, onClose }) {
  const form = useForm({ password: '', own: '' }, { password: checkNewPassword, own: need('Enter your own password.') })
  const save = form.submit(async (v) => {
    await api.post(`${path}/password`, { password: v.password, current_password: v.own })
    return () => {
      onClose()
      showMessage('The new password was saved. Give it to them yourself.')
    }
  })
  return (
    <Dialog isForm title="Set a new password" onClose={onClose}>
      <Form form={form} onSubmit={save} guard={false}>
        <p className="text-body">
          This signs {name} out, and the old password stops working. Make sure it is really them who asked.
        </p>
        <TextField
          password
          label="New password"
          autoComplete="new-password"
          help={firstPasswordHelp}
          {...form.field('password')}
        />
        <TextField
          password
          label="Your own password"
          hint="To check that it is you"
          autoComplete="current-password"
          {...form.field('own')}
        />
        <DialogEnd form={form} action="Save password" onClose={onClose} />
      </Form>
    </Dialog>
  )
}

/** Finds one of many, such as a student, by typing a part of the name. */
export function SearchPicker({ label, hint, items, value, onChange, error, disabled }) {
  const id = useId()
  const chosen = items.find((i) => i.id === value)
  const [text, setText] = useState(chosen?.label ?? '')
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const list = useRef(null)
  const found = open && text.trim() && !chosen ? items.filter((i) => matches(text, [i.label, i.note])).slice(0, 8) : []

  const pick = (item) => {
    setText(item.label)
    setOpen(false)
    onChange(item.id)
  }
  useEffect(() => {
    list.current?.children[at]?.scrollIntoView({ block: 'nearest' })
  }, [at])

  return (
    <Field id={id} label={label} error={error}>
      <div className="relative">
        <input
          id={id}
          role="combobox"
          autoComplete="off"
          aria-expanded={found.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={found[at] ? `${id}-${found[at].id}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          disabled={disabled}
          placeholder={hint}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setOpen(true)
            setAt(0)
            if (value !== null) onChange(null)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (found.length === 0) return
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setAt((at + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length)
            } else if (e.key === 'Enter') {
              e.preventDefault()
              pick(found[at])
            } else if (e.key === 'Escape') {
              e.preventDefault()
              setOpen(false)
            }
          }}
          className="control pr-10"
        />
        <MdSearch
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-muted"
        />
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          className={cx(
            'absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-control border border-line bg-card py-1 shadow-lg',
            found.length === 0 && 'hidden',
          )}
        >
          {found.map((item, i) => (
            <li
              key={item.id}
              id={`${id}-${item.id}`}
              role="option"
              aria-selected={i === at}
              onMouseDown={(e) => e.preventDefault()} // keeps the focus in the field
              onClick={() => pick(item)}
              className="cursor-pointer px-3.5 py-2 hover:bg-hover aria-selected:bg-primary-soft"
            >
              <span className="block text-body font-semibold">{item.label}</span>
              {item.note && <span className="block text-detail text-muted">{item.note}</span>}
            </li>
          ))}
        </ul>
      </div>
      {open && text.trim() && !chosen && found.length === 0 && (
        <Note className="mt-1.5 text-muted">Nobody matches.</Note>
      )}
    </Field>
  )
}

/** "Physics · Main Campus" and similar lines about a record. */
export const branchOf = (record, fallback = 'No branch') => relationName(record.branch, fallback)
export const count = (value) => asInt(value) ?? 0

/** Remembers what was changed but not saved yet. Changing it back to what is saved is no change. */
export function withChange(changes, key, value, saved) {
  const next = { ...changes, [key]: value }
  if (value === saved) delete next[key]
  return next
}
