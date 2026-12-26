import { asBool, asMap, asNum, textOr } from './json'
import { isoDate } from './time'

// ── What the signed-in Director or manager may do ────────────────────────────

export const isDirector = (user) => user?.role === 'school_director'

/** `view` is enough to look at something; without it the person must be allowed to change it. */
export function can(user, permission, view = false) {
  if (isDirector(user)) return true
  const level = asMap(user?.permissions)[permission]
  return level === 'edit' || (view && level === 'view')
}

/** Which pages someone may open. The API checks everything again; this only hides what it would refuse. */
export function canOpen(user, path) {
  const [page, second, third] = path.split('/').slice(2) // "/director/staff/4" is [staff, 4]
  const look = (permission) => can(user, permission, true)
  if (page === 'dashboard') return look('view_branch_dashboard') || look('view_school_dashboard')
  if (page === 'branches') {
    if (second === 'add') return isDirector(user)
    if (third === 'teachers') return look('manage_teachers_staff')
    if (third === 'students') return look('manage_students_enrollment')
    if (third === 'finance') return look('view_finance')
  }
  if (page === 'staff') {
    if (second === 'add') return can(user, 'hire_new_teachers')
    if (third === 'edit') return can(user, 'manage_teachers_staff')
    return look('manage_teachers_staff')
  }
  if (page === 'students') {
    if (second === 'add' || third === 'edit') return can(user, 'manage_students_enrollment')
    return look('manage_students_enrollment')
  }
  if (page === 'academics' && second === 'classes' && third === 'add') return can(user, 'create_classes_schedules')
  if (page === 'finance') {
    // An invoice needs a student to be chosen.
    if (second === 'invoices' && third === 'add')
      return can(user, 'edit_fee_structure') && look('manage_students_enrollment')
    return look('view_finance')
  }
  return true
}

export const portalHome = (user) =>
  canOpen(user, '/director/dashboard') ? '/director/dashboard' : '/director/branches'

export const branchLabel = (user) => (isDirector(user) ? 'All branches' : relationName(user?.branch, 'Assigned branch'))

// ── Words for what the API sends ─────────────────────────────────────────────

const roles = {
  school_director: 'School Director',
  branch_manager: 'Branch Manager',
  teacher: 'Teacher',
  staff: 'Staff',
  student: 'Student',
}
export const roleText = (role) => roles[textOr(role)] ?? textOr(role, '—')

/** "needs_attention" is "Needs attention". */
export const statusText = (status) => {
  const text = textOr(status, '—').replaceAll('_', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const tones = Object.fromEntries([
  ...['on_track', 'approved', 'active', 'sent', 'paid'].map((s) => [s, 'success']),
  ...['needs_attention', 'at_risk', 'needs_info', 'rejected', 'overdue'].map((s) => [s, 'danger']),
  ...['watch', 'on_leave', 'pending', 'partial', 'unpaid'].map((s) => [s, 'warning']),
])
export const statusTone = (status) => tones[textOr(status)] ?? 'info'

/** The name of a related record, such as the branch of a person. */
export const relationName = (relation, fallback = '—') => textOr(asMap(relation).name, fallback)

/** Someone who was invited by email and never signed in. */
export const isInvitePending = (person) => Boolean(person.invited_at) && !person.email_verified_at

export const onLeave = (person) => asBool(person.on_leave)

// ── Numbers ──────────────────────────────────────────────────────────────────

const whole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const cents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 })

/** "$1,234", for figures. */
export const moneyText = (value) => whole.format(asNum(value) ?? 0)
/** "$1,234.50", for invoices and payments. */
export const exactMoney = (value) => {
  const n = asNum(value) ?? 0
  return Number.isInteger(n) ? whole.format(n) : cents.format(n)
}

/** An amount as people type it: 1200, 1,200 or 1200.50. Null when it isn't one. */
export const parseAmount = (text) => {
  const clean = text.trim().replace(/^\$\s*/, '')
  return /^(\d{1,9}|\d{1,3}(,\d{3}){1,2})(\.\d{1,2})?$/.test(clean) ? Number(clean.replaceAll(',', '')) : null
}

// ── Invoices ─────────────────────────────────────────────────────────────────

/** What is still to be paid. */
export const balanceOf = (invoice) =>
  Math.round(((asNum(invoice.amount) ?? 0) - (asNum(invoice.paid_amount) ?? 0)) * 100) / 100

/** "Overdue" follows from the due date, so the API does not send it. */
export function invoiceStatus(invoice, today = isoDate(new Date())) {
  if (balanceOf(invoice) <= 0) return 'paid'
  const due = textOr(invoice.due_date).split('T')[0]
  if (due && due < today) return 'overdue'
  return (asNum(invoice.paid_amount) ?? 0) > 0 ? 'partial' : 'unpaid'
}
