import { useId, useRef, useState } from 'react'
import { MdCheck, MdClose, MdExpandMore, MdOutlineVisibility, MdOutlineVisibilityOff, MdSearch } from 'react-icons/md'
import { cx } from '@/lib/cx'

/** A label above something to fill in, and what is wrong with it below. */
export function Field({ id, label, error, help, className, children, group }) {
  const Label = group ? 'span' : 'label'
  return (
    <div className={cx('min-w-0', className)} {...(group && { role: 'group', 'aria-labelledby': `${id}-label` })}>
      <Label id={`${id}-label`} htmlFor={group ? undefined : id} className="mb-1.5 block text-detail font-medium">
        {label}
      </Label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-detail text-danger">
          {error}
        </p>
      )}
      {help && (
        <div id={`${id}-help`} className="mt-1.5 text-detail text-muted">
          {help}
        </div>
      )}
    </div>
  )
}

const describe = (id, error, help) => ({
  'aria-invalid': error ? true : undefined,
  'aria-describedby': cx(error && `${id}-error`, help ? `${id}-help` : null) || undefined,
})

/**
 * - `password`: Hides the text, with a button to show it.
 * - `prefix`: Something in front of the text, such as "$".
 */
export function TextField({
  label,
  error,
  help,
  className,
  value,
  onChange,
  hint,
  password,
  prefix,
  type = 'text',
  ...rest
}) {
  const id = useId()
  const [shown, setShown] = useState(false)
  return (
    <Field {...{ id, label, error, help, className }}>
      <div className="relative">
        {prefix && (
          <span aria-hidden className="absolute inset-y-0 left-3.5 grid place-items-center text-muted">
            {prefix}
          </span>
        )}
        <input
          id={id}
          type={password && !shown ? 'password' : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={hint}
          className={cx('control', password && 'pr-12', prefix && 'pl-7')}
          {...(type === 'email' && { autoCapitalize: 'none', spellCheck: false })}
          {...describe(id, error, help)}
          {...rest}
        />
        {password && (
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={shown ? 'Hide password' : 'Show password'}
            title={shown ? 'Hide password' : 'Show password'}
            className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-control text-muted"
          >
            {shown ? <MdOutlineVisibilityOff className="size-5" /> : <MdOutlineVisibility className="size-5" />}
          </button>
        )}
      </div>
    </Field>
  )
}

export function TextArea({ label, error, help, className, value, onChange, hint, rows = 4, ...rest }) {
  const id = useId()
  return (
    <Field {...{ id, label, error, help, className }}>
      <textarea
        id={id}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={hint}
        className="control field-sizing-content max-h-96 resize-y"
        style={{ minHeight: `${rows * 1.45 + 1.1}em` }}
        {...describe(id, error, help)}
        {...rest}
      />
    </Field>
  )
}

export function Select({ label, error, help, className, value, onChange, options, hint, disabled, hideLabel }) {
  const id = useId()
  const box = (
    <div className="relative">
      <select
        id={id}
        value={value}
        disabled={disabled}
        aria-label={hideLabel ? label : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={cx('control appearance-none truncate pr-10', !value && hint && 'text-muted')}
        {...describe(id, error, help)}
      >
        {hint !== undefined && <option value="">{hint}</option>}
        {options.map(([key, text]) => (
          <option key={key} value={key} className="text-ink">
            {text}
          </option>
        ))}
      </select>
      <MdExpandMore
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-muted"
      />
    </div>
  )
  return hideLabel ? (
    <div className={className}>{box}</div>
  ) : (
    <Field {...{ id, label, error, help, className }}>{box}</Field>
  )
}

export function SearchField({ hint, value, onChange, className }) {
  const input = useRef(null)
  return (
    <div className={cx('relative', className)}>
      <MdSearch aria-hidden className="absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted" />
      <input
        ref={input}
        type="search"
        aria-label={hint}
        placeholder={hint}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="control pr-11 pl-11 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          title="Clear search"
          onClick={() => {
            onChange('')
            input.current?.focus()
          }}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-control text-muted"
        >
          <MdClose className="size-5" />
        </button>
      )}
    </div>
  )
}

/** A setting that is on or off, as a row in a ListCard. */
export function SwitchRow({ title, subtitle, checked, onChange, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="group flex min-h-14 w-full items-center gap-4 px-4 py-3 text-left -outline-offset-2 hover:bg-hover disabled:opacity-60"
    >
      <span className="min-w-0 grow">
        <span className="block text-body">{title}</span>
        {subtitle && <span className="block text-detail text-muted">{subtitle}</span>}
      </span>
      <span
        aria-hidden
        className="relative h-7 w-12 shrink-0 rounded-full border-2 border-field bg-track transition-colors group-aria-checked:border-primary group-aria-checked:bg-primary"
      >
        <span className="absolute top-1/2 left-1 size-4 -translate-y-1/2 rounded-full bg-field transition-[left,background-color] group-aria-checked:left-6 group-aria-checked:bg-white" />
      </span>
    </button>
  )
}

export function Checkbox({ label, help, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-detail">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-px size-4.5 shrink-0 accent-primary"
      />
      <span>
        <span className="font-medium">{label}</span>
        {help && <span className="block text-muted">{help}</span>}
      </span>
    </label>
  )
}

/**
 * Choices next to each other, with one or several of them selected.
 * - `label`: What is chosen here, for screen readers.
 * - `oneLine`: Scrolls sideways on a phone instead of going on below.
 */
export function ChoicePills({ label, options, selected, onPick, oneLine }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cx(
        'flex gap-2',
        oneLine ? 'no-scrollbar py-1 max-md:-mx-4 max-md:overflow-x-auto max-md:px-4 md:flex-wrap' : 'flex-wrap',
      )}
    >
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={selected.includes(key)}
          onClick={() => onPick(key)}
          className="min-h-9 shrink-0 rounded-full border border-field bg-card px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors hover:bg-hover aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-white"
        >
          {text}
        </button>
      ))}
    </div>
  )
}

/** Shows a part of a list, such as "All 24", "To grade 11". */
export const FilterPills = ({ value, onChange, ...rest }) => (
  <ChoicePills oneLine selected={[value]} onPick={onChange} {...rest} />
)

/** One of a few answers, each with an explanation. */
export function RadioCards({ label, options, value, onChange }) {
  const id = useId()
  return (
    <Field id={id} label={label} group>
      <div className="grid gap-2">
        {options.map(([key, title, text]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={key === value}
            onClick={() => onChange(key)}
            className="flex min-h-control items-start gap-3 rounded-control border border-field bg-card p-3 text-left hover:bg-hover aria-checked:border-primary aria-checked:bg-primary-soft"
          >
            <span
              aria-hidden
              className={cx(
                'mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full border-2',
                key === value ? 'border-primary bg-primary text-white' : 'border-field',
              )}
            >
              {key === value && <MdCheck className="size-3.5" />}
            </span>
            <span className="min-w-0">
              <span className="block text-body font-medium">{title}</span>
              {text && <span className="block text-detail text-muted">{text}</span>}
            </span>
          </button>
        ))}
      </div>
    </Field>
  )
}
