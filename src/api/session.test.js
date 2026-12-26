import { beforeEach, describe, expect, it, vi } from 'vitest'

class Store {
  items = new Map()
  getItem = (key) => this.items.get(key) ?? null
  setItem = (key, value) => void this.items.set(key, value)
  removeItem = (key) => void this.items.delete(key)
}

const TOKEN = 'classmaster.token'
const answer = (status, body) => new Response(JSON.stringify(body), { status })
const server = vi.fn()

/** The session keeps its state in the module, so every test starts with a new one. */
async function open() {
  vi.resetModules()
  return import('./session')
}

beforeEach(() => {
  server.mockReset()
  vi.stubGlobal('localStorage', new Store())
  vi.stubGlobal('sessionStorage', new Store())
  vi.stubGlobal('window', { addEventListener: () => {} })
  vi.stubGlobal('navigator', { onLine: false }) // a failed request is not repeated
  vi.stubGlobal('fetch', server)
})

describe('signing in', () => {
  it('remembers a student who wants that, also after the browser is closed', async () => {
    const { session, signIn } = await open()
    server.mockResolvedValue(answer(200, { token: 't1', user: { id: 1, role: 'student' } }))
    expect(await signIn('a@b.co', 'secret', true)).toBeNull()
    expect(session.get()).toMatchObject({ status: 'in', user: { role: 'student' } })
    expect(localStorage.getItem(TOKEN)).toBe('t1')
  })

  it('never keeps a Director signed in after the tab is closed', async () => {
    const { signIn } = await open()
    server.mockResolvedValue(answer(200, { token: 't1', user: { id: 1, role: 'school_director' } }))
    await signIn('a@b.co', 'secret', true)
    expect(localStorage.getItem(TOKEN)).toBeNull()
    expect(sessionStorage.getItem(TOKEN)).toBe('t1')
  })

  it('refuses a role that has no pages here, and ends its session', async () => {
    const { session, signIn } = await open()
    server.mockImplementation(async (url) =>
      url.endsWith('/login') ? answer(200, { token: 't1', user: { id: 1, role: 'staff' } }) : answer(200, {}),
    )
    await expect(signIn('a@b.co', 'secret', false)).rejects.toThrow('can’t open ClassMaster')
    expect(server.mock.calls.at(-1)?.[0]).toContain('/auth/logout')
    expect(session.get().status).not.toBe('in')
    expect(sessionStorage.getItem(TOKEN)).toBeNull()
  })

  it('asks for the second step without signing in', async () => {
    const { session, signIn } = await open()
    server.mockResolvedValue(answer(200, { two_factor_required: true, challenge: 'c1' }))
    expect(await signIn('a@b.co', 'secret', false)).toBe('c1')
    expect(session.get().status).not.toBe('in')
  })

  it('names the same browser every time', async () => {
    const { signIn } = await open()
    server.mockImplementation(async () => answer(200, { token: 't1', user: { id: 1, role: 'student' } }))
    await signIn('a@b.co', 'secret', false)
    await signIn('a@b.co', 'secret', false)
    const [first, second] = server.mock.calls.map(([, options]) => JSON.parse(String(options.body)).device_id)
    expect(first).toMatch(/^[0-9a-f]{32}$/)
    expect(second).toBe(first)
  })
})

describe('opening the app again', () => {
  it('continues a saved session', async () => {
    const { restore, session } = await open()
    sessionStorage.setItem(TOKEN, 't1')
    server.mockResolvedValue(answer(200, { id: 1, role: 'teacher' }))
    await restore()
    expect(session.get()).toMatchObject({ status: 'in', user: { role: 'teacher' } })
  })

  it('forgets a session the API no longer accepts', async () => {
    const { restore, session } = await open()
    localStorage.setItem(TOKEN, 'old')
    server.mockResolvedValue(answer(401, { message: 'Unauthenticated.' }))
    await restore()
    expect(session.get().status).toBe('out')
    expect(localStorage.getItem(TOKEN)).toBeNull()
  })

  it('says when the account was opened somewhere else', async () => {
    const { restore, session } = await open()
    localStorage.setItem(TOKEN, 'old')
    server.mockResolvedValue(answer(401, { message: 'You signed in on another device.', signed_in_elsewhere: true }))
    await restore()
    expect(session.get()).toMatchObject({ status: 'out', notice: 'You signed in on another device.' })
  })

  it('stays signed in without a connection', async () => {
    const { restore, session } = await open()
    localStorage.setItem(TOKEN, 't1')
    server.mockRejectedValue(new TypeError('Failed to fetch'))
    await restore()
    expect(session.get()).toMatchObject({
      status: 'starting',
      problem: expect.stringContaining('Can’t reach ClassMaster'),
    })
    expect(localStorage.getItem(TOKEN)).toBe('t1')
  })
})
