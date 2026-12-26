import { describe, expect, it } from 'vitest'
import {
  balanceOf,
  canOpen,
  exactMoney,
  invoiceStatus,
  isInvitePending,
  parseAmount,
  portalHome,
  statusText,
} from './portal'

const director = { role: 'school_director' }
const manager = (permissions = {}) => ({ role: 'branch_manager', branch_id: 1, permissions })

describe('canOpen', () => {
  it('lets a Director open everything', () => {
    for (const path of [
      'dashboard',
      'branches/add',
      'staff/add',
      'students/4/edit',
      'finance/invoices/add',
      'settings',
    ]) {
      expect(canOpen(director, `/director/${path}`)).toBe(true)
    }
  })

  it('keeps a manager without permissions out of the pages that need one', () => {
    for (const path of [
      'dashboard',
      'branches/add',
      'branches/1/finance',
      'staff',
      'staff/4',
      'students',
      'academics/classes/add',
      'finance',
      'finance/expenses',
    ]) {
      expect(canOpen(manager(), `/director/${path}`), path).toBe(false)
    }
    expect(canOpen(manager(), '/director/branches/1')).toBe(true)
    expect(canOpen(manager(), '/director/approvals')).toBe(true)
  })

  it('tells looking at something from changing it', () => {
    const viewer = manager({ manage_students_enrollment: 'view', view_finance: 'view' })
    expect(canOpen(viewer, '/director/students/4')).toBe(true)
    expect(canOpen(viewer, '/director/students/4/edit')).toBe(false)
    expect(canOpen(viewer, '/director/students/add')).toBe(false)
    expect(canOpen(viewer, '/director/finance/invoices')).toBe(true)
    expect(canOpen(viewer, '/director/finance/invoices/add')).toBe(false)
  })

  it('never lets a manager add a branch', () => {
    expect(canOpen(manager({ create_edit_branches: 'edit' }), '/director/branches/add')).toBe(false)
  })
})

it('starts a manager without a dashboard at their branch', () => {
  expect(portalHome(director)).toBe('/director/dashboard')
  expect(portalHome(manager({ view_branch_dashboard: 'view' }))).toBe('/director/dashboard')
  expect(portalHome(manager())).toBe('/director/branches')
})

it('reads amounts the way people type them', () => {
  expect(parseAmount('1200')).toBe(1200)
  expect(parseAmount(' $1,200.50 ')).toBe(1200.5)
  for (const wrong of ['', 'abc', '-5', '1,20', '1.234', '12,34,567', '1e3'])
    expect(parseAmount(wrong), wrong).toBeNull()
})

it('shows cents only when there are some', () => {
  expect(exactMoney('1200.00')).toBe('$1,200')
  expect(exactMoney(1200.5)).toBe('$1,200.50')
})

describe('invoices', () => {
  const invoice = { amount: '250.00', paid_amount: '0.00', due_date: '2026-11-10' }

  it('is overdue only from the day after the due date', () => {
    expect(invoiceStatus(invoice, '2026-11-10')).toBe('unpaid')
    expect(invoiceStatus(invoice, '2026-11-11')).toBe('overdue')
    expect(invoiceStatus({ ...invoice, due_date: '2026-11-10T00:00:00.000000Z' }, '2026-11-11')).toBe('overdue')
  })

  it('knows part payments and full payments', () => {
    expect(invoiceStatus({ ...invoice, paid_amount: '100.00' }, '2026-11-01')).toBe('partial')
    expect(invoiceStatus({ ...invoice, paid_amount: '250.00' }, '2026-12-01')).toBe('paid')
  })

  it('does not leave rounding errors to be paid', () => {
    expect(balanceOf({ amount: '0.30', paid_amount: '0.10' })).toBe(0.2)
  })
})

it('puts the states of the API into words', () => {
  expect(statusText('needs_attention')).toBe('Needs attention')
  expect(statusText(null)).toBe('—')
  expect(isInvitePending({ invited_at: '2026-11-01', email_verified_at: null })).toBe(true)
  expect(isInvitePending({ invited_at: '2026-11-01', email_verified_at: '2026-11-02' })).toBe(false)
})
