import { useSyncExternalStore } from 'react'
import { asMap, textOr } from '@/lib/json'
import { api, ApiError, auth } from './client'
import { queries } from './queries'

const TOKEN = 'classmaster.token'
const DEVICE = 'classmaster.device'

/**
 * The signed-in person. Their role decides which side of the app opens:
 * School Directors and Branch Managers get the portal, teachers and students the school side.
 * - `status`: `in`, `out`, or `starting` while the saved session is looked up.
 * - `notice`: Why the last session ended by itself. Shown on the sign-in page.
 * - `problem`: Why the saved session could not be looked up.
 * - `left`: The person signed out themselves, so the page they were on is not kept for the next one.
 */
let state = { status: 'starting', user: null, notice: null, problem: null, left: false }
const listeners = new Set()
const set = (change) => {
  state = { ...state, ...change }
  listeners.forEach((tell) => tell())
}

export const session = {
  get: () => state,
  subscribe: (tell) => {
    listeners.add(tell)
    return () => void listeners.delete(tell)
  },
}
export const useSession = () => useSyncExternalStore(session.subscribe, session.get)
/** The signed-in person, on pages that only exist while there is one. */
export const useUser = () => asMap(useSession().user)

export const usesPortal = (user) => ['school_director', 'branch_manager'].includes(textOr(user?.role))
export const usesSchool = (user) => ['teacher', 'student'].includes(textOr(user?.role))
export const isTeacher = (user) => user?.role === 'teacher'

/**
 * An account works in one browser at a time. This tells the API that two tabs are the same browser,
 * so signing in again in another tab doesn't end the first one.
 */
function deviceId() {
  let id = localStorage.getItem(DEVICE)
  if (!id) {
    id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
    localStorage.setItem(DEVICE, id)
  }
  return id
}

function forget(notice = null, left = false) {
  auth.token = null
  sessionStorage.removeItem(TOKEN)
  localStorage.removeItem(TOKEN)
  queries.clear()
  set({ status: 'out', user: null, notice, problem: null, left })
}

auth.onEnded = (error) => {
  // An account works on one device at a time, and the API says so when that is why it ended.
  const elsewhere = error.body.signed_in_elsewhere === true
  if (elsewhere || state.user) forget(elsewhere ? error.message : 'You were signed out. Sign in again to continue.')
}
auth.onSetupRequired = () => {
  if (state.user && !state.user.two_factor_setup_required)
    set({ user: { ...state.user, two_factor_setup_required: true } })
}

// Signing out in one tab signs out the others that share the token.
window.addEventListener('storage', (event) => {
  if (event.key === TOKEN && event.newValue === null && auth.token === event.oldValue && state.user) forget()
})

export async function restore() {
  set({ status: 'starting', problem: null })
  auth.token = sessionStorage.getItem(TOKEN) ?? localStorage.getItem(TOKEN)
  if (!auth.token) return set({ status: 'out' })
  try {
    const user = await api.get('/auth/me')
    if (!usesPortal(user) && !usesSchool(user)) return forget()
    set({ status: 'in', user })
  } catch (error) {
    // Without a connection the person stays signed in and can try again.
    if (error instanceof ApiError && error.status === 401) {
      if (state.status !== 'out') forget()
    } else {
      set({ problem: error instanceof ApiError ? error.message : 'Something went wrong. Try again.' })
    }
  }
}

async function start(answer, remember) {
  auth.token = textOr(answer.token)
  const user = asMap(answer.user)
  if (!usesPortal(user) && !usesSchool(user)) {
    await api.post('/auth/logout').catch(() => {}) // the unused session expires by itself
    auth.token = null
    throw new ApiError(403, 'This account can’t open ClassMaster on the web. Ask your school office for help.')
  }
  // The portal shows records of a whole school, so it always closes with the tab.
  const keep = remember && usesSchool(user)
  localStorage.removeItem(TOKEN)
  sessionStorage.removeItem(TOKEN)
  ;(keep ? localStorage : sessionStorage).setItem(TOKEN, auth.token)
  queries.clear()
  set({ status: 'in', user, notice: null, problem: null, left: false })
}

/** Returns a challenge when a code from the authenticator app is needed too. */
export async function signIn(email, password, remember) {
  const answer = asMap(await api.post('/auth/login', { email, password, device_id: deviceId() }))
  if (answer.two_factor_required === true) return textOr(answer.challenge)
  await start(answer, remember)
  return null
}

export const signInWithCode = async (challenge, code) =>
  start(asMap(await api.post('/auth/two-factor', { challenge, code, device_id: deviceId() })), false)

export const signUp = async (name, email, password) =>
  start(
    asMap(
      await api.post('/auth/register', {
        name,
        email,
        password,
        password_confirmation: password,
        device_id: deviceId(),
      }),
    ),
    false,
  )

export async function signOut(notice = null) {
  // Without a connection the person is still signed out in this browser.
  await api.post('/auth/logout').catch(() => {})
  forget(notice, notice === null)
}

export async function signOutEverywhere() {
  await api.post('/auth/logout-all')
  forget(null, true)
}

/** Stores what an account endpoint returned. */
export const updateUser = (changes) => {
  if (state.user) set({ user: { ...state.user, ...changes } })
}
export const refreshUser = async () => updateUser(asMap(await api.get('/auth/me')))
