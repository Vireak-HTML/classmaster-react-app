import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkEmail, checkLink, checkNewPassword, need } from './checks'
import { asBool, asMap, asMaps, asNum, textOr } from './json'
import { byStartTime, conversationTitle, meetsOn, scheduleText, workDueText, workStatus } from './school'
import { codeText, initials, matches, ownEmail, percentText } from './text'
import { agoText, clockMinutes, fromTimeField, isoDate, mondayOf, momentText, parseTime, toTimeField } from './time'

beforeEach(() => void vi.useFakeTimers({ now: new Date(2026, 10, 11, 10, 0) })) // a Wednesday
afterEach(() => void vi.useRealTimers())

describe('what the API sends', () => {
  it('reads numbers and flags in every form PHP sends them', () => {
    expect(asNum('95.00')).toBe(95)
    expect(asNum('')).toBeNull()
    expect(asNum('abc')).toBeNull()
    expect([true, 1, '1', 0, '0', null, 'yes'].map(asBool)).toEqual([true, true, true, false, false, false, false])
  })
  it('treats an empty object that arrives as a list as empty', () => {
    expect(asMap([])).toEqual({})
    expect(asMaps({ id: 1 })).toEqual([])
    expect(textOr('  ', 'none')).toBe('none')
  })
})

describe('time', () => {
  it('keeps a date on its day in every time zone', () => {
    expect(isoDate(parseTime('2026-11-30'))).toBe('2026-11-30')
    expect(parseTime('not a date')).toBeNull()
  })
  it('turns clock times into field values and back', () => {
    for (const [stored, value] of [
      ['12:00 AM', '00:00'],
      ['08:05 AM', '08:05'],
      ['12:30 PM', '12:30'],
      ['11:59 PM', '23:59'],
    ]) {
      expect(toTimeField(stored)).toBe(value)
      expect(fromTimeField(value)).toBe(stored)
    }
    expect(clockMinutes('noon')).toBeNull()
    expect(fromTimeField('')).toBeNull()
  })
  it('says when something is or was', () => {
    expect(momentText(new Date(2026, 10, 11, 23, 59))).toBe('Today, 11:59 PM')
    expect(momentText(new Date(2026, 10, 10, 8, 0))).toBe('Yesterday, 08:00 AM')
    expect(agoText(new Date(2026, 10, 11, 9, 55).toISOString())).toBe('5 min ago')
    expect(isoDate(mondayOf(new Date(2026, 10, 15)))).toBe('2026-11-09')
  })
})

describe('classes and work', () => {
  it('finds the days a class meets, however they are written', () => {
    const today = new Date(2026, 10, 11)
    expect(meetsOn({ repeat_days: ['Mon', 'Wednesday'] }, today)).toBe(true)
    expect(meetsOn({ repeat_days: ['Thu'] }, today)).toBe(false)
    expect(meetsOn({ repeat_days: null }, today)).toBe(false)
    expect(scheduleText({ repeat_days: ['Mon', 'Wed'], starts_at: '08:00 AM', ends_at: '09:30 AM' })).toBe(
      'Mon, Wed · 08:00 AM – 09:30 AM',
    )
  })
  it('orders the day by time, not by text', () => {
    const order = byStartTime([
      { id: 1, starts_at: '01:00 PM' },
      { id: 2, starts_at: null },
      { id: 3, starts_at: '08:00 AM' },
    ])
    expect(order.map((c) => c.id)).toEqual([3, 1, 2])
  })
  it('knows what a student still has to do', () => {
    const late = { due_at: new Date(2026, 10, 10, 23, 59).toISOString(), submissions: [] }
    expect(workStatus(late)).toBe('missing')
    expect(workDueText(late)).toBe('Overdue · was due yesterday, 11:59 PM')
    expect(workStatus({ ...late, submissions: [{ status: 'graded' }] })).toBe('graded')
    expect(workStatus({ due_at: null })).toBe('to_do')
  })
  it('names a conversation after the other person', () => {
    const chat = {
      participants: [
        { id: 1, name: 'Me' },
        { id: 2, name: 'Sophea Lim' },
      ],
    }
    expect(conversationTitle(chat, 1)).toBe('Sophea Lim')
    expect(conversationTitle({ school_class_id: 3, subject: 'Biology' }, 1)).toBe('Biology · Class group')
  })
})

describe('text', () => {
  it('shortens names and codes', () => {
    expect(initials('Morgan  de Fisher')).toBe('MF')
    expect(initials('')).toBe('?')
    expect(codeText('ABC123')).toBe('ABC-123')
    expect(percentText('77.25')).toBe('77.3%')
    expect(percentText(null)).toBe('–')
  })
  it('hides the stand-in address of someone without an email', () => {
    expect(ownEmail({ email: 's-1@students.invalid' })).toBe('')
    expect(ownEmail({ email: 'a@b.co' })).toBe('a@b.co')
  })
  it('searches without regard to case', () => {
    expect(matches(' sok ', ['Dara Sok', null])).toBe(true)
    expect(matches('xyz', ['Dara Sok'])).toBe(false)
  })
})

describe('form checks', () => {
  it('asks for what is missing before it looks at the rest', () => {
    const check = need('Enter an email.', checkEmail)
    expect(check('  ', {})).toBe('Enter an email.')
    expect(check('nobody', {})).toMatch(/email address/)
    expect(check('a@b.co', {})).toBeUndefined()
  })
  it('accepts only links that open in a browser', () => {
    expect(checkLink('', {})).toBeUndefined()
    expect(checkLink('https://docs.google.com/document/d/1', {})).toBeUndefined()
    for (const wrong of ['javascript:alert(1)', 'docs.google.com', 'https://nowhere'])
      expect(checkLink(wrong, {}), wrong).toBeDefined()
  })
  it('wants eight characters', () => {
    expect(checkNewPassword('1234567', {})).toBeDefined()
    expect(checkNewPassword('12345678', {})).toBeUndefined()
  })
})
