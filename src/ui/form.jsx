import { useEffect, useRef, useState } from 'react'
import { useBlocker, useNavigate } from 'react-router'
import { errorText } from '@/api/client'
import { refreshAll } from '@/api/queries'
import { Notice } from './basics'
import { Button } from './button'
import { confirmDiscard } from './dialog'
import { hideMessage, showMessage } from './toast'

/**
 * Fields that are sent together. They are only sent when every field is filled in correctly;
 * otherwise each mistake is explained at its field and the first one gets the focus.
 */
export function useForm(initial, checks = {}) {
  const [values, setValues] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const [refused, setRefused] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  const element = useRef(null)
  /** Saved, so the page can be left without a question. */
  const saved = useRef(false)

  const wrong = Object.entries(checks).flatMap(([name, check]) => {
    const message = check?.(values[name], values)
    return message ? [[name, message]] : []
  })
  // Once the form was refused, mistakes come and go while typing.
  const errors = refused ? Object.fromEntries(wrong) : {}

  const set = (change) => {
    saved.current = false
    setValues((now) => ({ ...now, ...change }))
    setDirty(true)
  }
  /** Whether everything is filled in correctly. Otherwise it shows the mistakes. */
  const check = () => {
    if (wrong.length === 0) return true
    setRefused(true)
    requestAnimationFrame(() => element.current?.querySelector('[aria-invalid=true]')?.focus())
    return false
  }
  return {
    check,
    values,
    errors,
    set,
    busy,
    problem,
    setProblem,
    dirty,
    attach: (form) => void (element.current = form),
    /** Whether the page can be left without a question. */
    isSaved: () => saved.current,
    markSaved: () => void (saved.current = true),
    field: (name) => ({
      value: values[name],
      error: errors[name],
      onChange: (value) => set({ [name]: value }),
    }),
    /** `send` can return what to do after saving, such as leaving the page. */
    submit: (send) => async (event) => {
      event?.preventDefault()
      if (busy || !check()) return
      setBusy(true)
      setProblem(null)
      hideMessage()
      try {
        const next = await send(values)
        saved.current = true
        setDirty(false)
        void refreshAll()
        next?.()
      } catch (error) {
        setProblem(errorText(error))
      } finally {
        setBusy(false)
      }
    },
  }
}

/** Asks before leaving a page while something on it isn't saved. */
export function LeaveGuard({ active, isSaved }) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => active && !isSaved?.() && currentLocation.pathname !== nextLocation.pathname,
  )
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    let current = true
    void confirmDiscard().then((discard) => {
      if (current) (discard ? blocker.proceed : blocker.reset)()
    })
    return () => {
      current = false
    }
  }, [blocker])
  useEffect(() => {
    if (!active) return
    const ask = (event) => event.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [active])
  return null
}

/**
 * - `guard`: Whether to ask before leaving with changes that aren't saved.
 */
export function Form({ form, onSubmit, children, guard = true, className = 'space-y-4', id }) {
  const { attach, dirty, isSaved } = form
  return (
    <form id={id} ref={attach} noValidate onSubmit={(e) => void onSubmit(e)} className={className}>
      {guard && <LeaveGuard active={dirty} isSaved={isSaved} />}
      {children}
    </form>
  )
}

/** The reason when the server refused a form, or something to know before sending it. */
export const FormProblem = ({ form, notice }) =>
  form.problem ? <Notice tone="danger">{form.problem}</Notice> : notice ? <Notice>{notice}</Notice> : null

export const SubmitButton = ({ form, children, wide }) => (
  <Button type="submit" busy={form.busy} wide={wide}>
    {children}
  </Button>
)

/** Runs one action at a time, shows its error at the bottom of the screen, and refreshes what is on it. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const run = async (action, done) => {
    if (running.current) return false
    running.current = true
    setBusy(true)
    hideMessage() // an earlier message is out of date now
    try {
      await action()
      if (done) showMessage(done)
      void refreshAll()
      return true
    } catch (error) {
      showMessage(errorText(error))
      return false
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return { busy, run }
}

/** Goes back to where the person came from, or to `fallback` when this page was opened directly. */
export function useLeave() {
  const navigate = useNavigate()
  return (fallback, message) => {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1)
    else navigate(fallback, { replace: true })
    if (message) showMessage(message)
  }
}
