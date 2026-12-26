import { asMap, textOr } from '@/lib/json'

/** The address of the API, with or without "/api" at the end of VITE_API_BASE_URL. */
export function apiRoot(address) {
  const url = address.trim().replace(/\/+$/, '').replace(/\/v1$/, '')
  return `${url.endsWith('/api') ? url : `${url}/api`}/v1`
}
// In development the browser asks Vite, which passes it on. See vite.config.js.
const root = import.meta.env.DEV ? '/api/v1' : apiRoot(import.meta.env.VITE_API_BASE_URL)

/** Free hosting can need a minute to wake up, so this waits longer than usual. */
const TIMEOUT = 90_000
/** It answers 502 for the first seconds of waking up, which a browser can also report as no answer. */
const WAKING_UP = 4_000
const TRIES = 8

export class ApiError extends Error {
  status
  body
  constructor(status, message, body = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

export const errorText = (error) => (error instanceof ApiError ? error.message : 'Something went wrong. Try again.')

function messageFrom(status, body) {
  const first = Object.values(asMap(body.errors))[0]
  if (first) return String(Array.isArray(first) ? first[0] : first)
  if (typeof body.message === 'string' && body.message) return body.message
  if ([502, 503, 504].includes(status)) return 'ClassMaster isn’t answering. Try again in a minute.'
  if (status === 429) return 'Too many tries. Wait a minute, then try again.'
  return `Something went wrong (${status}). Try again.`
}

/** Set by the session, which this file must not depend on. */
export const auth = {
  token: null,
  /** The API refused the token. */
  onEnded: () => {},
  /** A Director or manager has to set up two-step verification first. */
  onSetupRequired: () => {},
}

// ── How many requests are running, for the bar at the top ─────────────────────
let running = 0
const listeners = new Set()
const count = (change) => {
  running += change
  listeners.forEach((tell) => tell())
}
export const activity = {
  subscribe: (tell) => {
    listeners.add(tell)
    return () => void listeners.delete(tell)
  },
  get: () => running > 0,
}

const pause = (ms, signal) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(signal.reason)
    })
  })

function urlFor(path, query = {}) {
  const values = Object.entries(query).filter(([, v]) => v !== null && v !== undefined && v !== '')
  const search = new URLSearchParams(values.map(([k, v]) => [k, String(v)])).toString()
  return `${root}${path}${search ? `?${search}` : ''}`
}

async function once(method, path, { query, body, form, signal }) {
  const token = auth.token
  const headers = { Accept: 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  const limit = AbortSignal.timeout(TIMEOUT)
  let response
  try {
    response = await fetch(urlFor(path, query), {
      method,
      headers,
      body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
      signal: signal ? AbortSignal.any([signal, limit]) : limit,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError(
      0,
      limit.aborted
        ? 'ClassMaster is taking too long to answer. Try again.'
        : 'Can’t reach ClassMaster. Check your internet connection and try again.',
    )
  }
  if (response.ok) return response

  const answer = asMap(await response.json().catch(() => null))
  const error = new ApiError(response.status, messageFrom(response.status, answer), answer)
  if (response.status === 401 && token && token === auth.token) auth.onEnded(error)
  if (response.status === 403 && answer.two_factor_setup_required === true) auth.onSetupRequired()
  throw error
}

async function run(method, path, options = {}) {
  // Only requests that change nothing are sent again. Signing in is one of them when it fails.
  const tries = method === 'GET' || path === '/auth/login' ? TRIES : 1
  count(1)
  try {
    for (let left = tries - 1; ; left--) {
      try {
        return await once(method, path, options)
      } catch (error) {
        const asleep = error instanceof ApiError && [0, 502, 503, 504].includes(error.status) && navigator.onLine
        if (left === 0 || !asleep) throw error
      }
      await pause(WAKING_UP, options.signal)
    }
  } finally {
    count(-1)
  }
}

async function json(method, path, options) {
  const text = await (await run(method, path, options)).text()
  return text ? JSON.parse(text) : null
}

export const api = {
  get: (path, query, signal) => json('GET', path, { query, signal }),
  post: (path, body) => json('POST', path, { body }),
  put: (path, body) => json('PUT', path, { body }),
  patch: (path, body) => json('PATCH', path, { body }),
  delete: (path, body) => json('DELETE', path, { body }),
  /** Sends a file as form data, under the name the endpoint expects. */
  sendFile: (path, field, file, name = file instanceof File ? file.name : 'file') => {
    const form = new FormData()
    form.append(field, file, name)
    return json('POST', path, { form })
  },
  /** Gets a file that needs the person's token, and lets the browser save it. */
  download: async (path, name, query) => {
    const response = await run('GET', path, { query })
    const url = URL.createObjectURL(await response.blob())
    const link = Object.assign(document.createElement('a'), { href: url, download: name })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  },
}

/** Uploads a file and returns its address, to be sent back as `file_url` or `attachment_url`. */
export async function upload(file) {
  if (file.size > 20 * 1024 * 1024) throw new ApiError(413, 'Choose a file smaller than 20 MB.')
  return textOr((await api.sendFile('/uploads', 'file', file)).url)
}
