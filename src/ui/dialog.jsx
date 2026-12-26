import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { MdCheck, MdClose } from 'react-icons/md'
import { cx } from '@/lib/cx'
import { Button, IconButton } from './button'
import { TextArea, TextField } from './fields'

/**
 * A panel from the bottom on a phone, and in the middle of a larger screen.
 * - `footer`: Buttons that stay at the bottom.
 * - `isForm`: One with a form isn't closed by a click beside it, so what was typed isn't lost by accident.
 */
export function Dialog({ title, onClose, children, footer, isForm, wide }) {
  const box = useRef(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = box.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={box}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onMouseDown={(event) => {
        if (!isForm && event.target === box.current) onClose()
      }}
      className={cx(
        'mx-0 mt-auto mb-0 max-h-[90dvh] w-full max-w-none animate-rise flex-col overflow-hidden rounded-t-3xl bg-card p-0 text-ink shadow-2xl backdrop:bg-[#0f172a]/45 open:flex',
        'sm:m-auto sm:rounded-2xl',
        wide ? 'sm:max-w-2xl' : 'sm:max-w-md',
      )}
    >
      <header className="flex items-center gap-2 pt-4 pr-3 pl-5">
        <h2 id={titleId} className="min-w-0 grow text-lg font-semibold wrap-anywhere">
          {title}
        </h2>
        <IconButton label="Close" icon={MdClose} onClick={onClose} className="text-muted" />
      </header>
      <div className="min-h-0 overflow-y-auto px-5 pt-2 pb-5">{children}</div>
      {footer && (
        <footer className="flex gap-3 border-t border-divider px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] *:grow sm:justify-end sm:*:grow-0">
          {footer}
        </footer>
      )}
    </dialog>
  )
}

// ── Questions asked from code: await confirm({...}) ───────────────────────────

let questions = []
let nextId = 1
const listeners = new Set()
const tellAll = () => listeners.forEach((tell) => tell())
const subscribe = (tell) => {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}

/** `dismissed` is the answer of someone who leaves the page instead of answering. */
function ask(dismissed, render) {
  return new Promise((resolve) => {
    const id = nextId++
    const answer = (value) => {
      questions = questions.filter((q) => q.id !== id)
      tellAll()
      resolve(value)
    }
    questions = [...questions, { id, content: render(answer), dismiss: () => answer(dismissed) }]
    tellAll()
  })
}

/** A question belongs to the page that asked it, so it goes away together with that page. */
export const dismissQuestions = () => questions.forEach((q) => q.dismiss())

export function Questions() {
  const open = useSyncExternalStore(subscribe, () => questions)
  return open.map((q) => <div key={q.id}>{q.content}</div>)
}

/** Asks before something that can't be undone. */
export const confirm = ({ title, message, action, cancel = 'Cancel', danger = true }) =>
  ask(false, (answer) => (
    <Dialog
      title={title}
      onClose={() => answer(false)}
      footer={
        <>
          <Button kind="soft" onClick={() => answer(false)}>
            {cancel}
          </Button>
          <Button kind={danger ? 'danger' : 'primary'} onClick={() => answer(true)}>
            {action}
          </Button>
        </>
      }
    >
      <div className="text-body text-muted">{message}</div>
    </Dialog>
  ))

export const confirmDiscard = () =>
  confirm({
    title: 'Discard your changes?',
    message: 'What you entered hasn’t been saved.',
    action: 'Discard',
    cancel: 'Keep editing',
  })

/** Lets the person pick one of the options, and returns its key. */
export const choose = ({ title, options, selected }) =>
  ask(null, (answer) => (
    <Dialog title={title} onClose={() => answer(null)}>
      <div className="-mx-2">
        {options.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => answer(key)}
            className="flex min-h-12 w-full items-center gap-3 rounded-control px-2 text-left text-body hover:bg-hover"
          >
            <span className="grow">{label}</span>
            {key === selected && <MdCheck aria-label="Selected" className="size-5 text-primary-text" />}
          </button>
        ))}
      </div>
    </Dialog>
  ))

export const tell = ({ title, message, ok = 'OK' }) =>
  ask(undefined, (answer) => (
    <Dialog isForm title={title} onClose={() => answer()} footer={<Button onClick={() => answer()}>{ok}</Button>}>
      <div className="space-y-3 text-body text-muted">{message}</div>
    </Dialog>
  ))

function AskForText({ title, label, action, message, required, danger, password, short, hint, answer }) {
  const [text, setText] = useState('')
  const [refused, setRefused] = useState(false)
  const missing = required && !text.trim() ? required : undefined
  const field = { label, hint, value: text, onChange: setText, error: refused ? missing : undefined }
  const id = useId()
  return (
    <Dialog
      isForm
      title={title}
      onClose={() => answer(null)}
      footer={
        <>
          <Button kind="soft" onClick={() => answer(null)}>
            Cancel
          </Button>
          <Button type="submit" form={id} kind={danger ? 'danger' : 'primary'}>
            {action}
          </Button>
        </>
      }
    >
      <form
        id={id}
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (missing) setRefused(true)
          else answer(password ? text : text.trim())
        }}
      >
        {message && <div className="text-body text-muted">{message}</div>}
        {password ? (
          <TextField password autoComplete="current-password" {...field} />
        ) : short ? (
          <TextField autoComplete="off" {...field} />
        ) : (
          <TextArea rows={3} {...field} />
        )}
      </form>
    </Dialog>
  )
}

/**
 * Asks for a few words, such as a reason. Returns null when the person cancels.
 * - `short`: One line, such as a code or a name.
 */
export const askForText = (question) => ask(null, (answer) => <AskForText {...question} answer={answer} />)
