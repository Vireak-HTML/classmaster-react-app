import { useEffect, useRef, useSyncExternalStore } from 'react'

let message = null
let timer
const listeners = new Set()

/** A short message at the bottom of the screen. Longer ones stay longer. */
export function showMessage(text) {
  message = { id: (message?.id ?? 0) + 1, text }
  clearTimeout(timer)
  timer = setTimeout(hideMessage, 4000 + 40 * text.length)
  listeners.forEach((tell) => tell())
}
export function hideMessage() {
  message = null
  clearTimeout(timer)
  listeners.forEach((tell) => tell())
}
const subscribe = (tell) => {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}

export function Toasts() {
  const current = useSyncExternalStore(subscribe, () => message)
  const box = useRef(null)
  // As a popover it is above an open dialog too. Opened again, because the dialog may be newer.
  useEffect(() => {
    if (!current || !box.current) return
    box.current.hidePopover?.()
    box.current.showPopover?.()
  }, [current])
  return (
    <div role="status" aria-live="polite">
      {current && (
        <div
          ref={box}
          popover="manual"
          className="inset-x-4 top-auto bottom-24 mx-auto w-fit max-w-lg animate-rise items-center gap-3 rounded-xl bg-[#1e293b] py-2.5 pr-2.5 pl-4 text-sm text-white shadow-xl md:bottom-6 [&:popover-open]:flex"
        >
          <span className="wrap-anywhere">{current.text}</span>
          <button
            type="button"
            onClick={hideMessage}
            className="shrink-0 rounded-lg px-2.5 py-1.5 font-semibold text-[#a9c7ff] hover:bg-white/10 focus-visible:outline-white"
          >
            Close
          </button>
        </div>
      )}
    </div>
  )
}
