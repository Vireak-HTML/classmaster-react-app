export const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

/** A date without a time stays that day, whatever the time zone. */
export function parseTime(value) {
  const text = String(value ?? '').trim()
  if (!text) return null
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  const date = day
    ? new Date(+day[1], +day[2] - 1, +day[3])
    : new Date(text.includes('T') ? text : text.replace(' ', 'T'))
  return Number.isNaN(date.getTime()) ? null : date
}

const two = (n) => String(n).padStart(2, '0')

export const isoDate = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
/** The value of a date-and-time field. */
export const isoLocal = (d) => `${isoDate(d)}T${two(d.getHours())}:${two(d.getMinutes())}`
/** 0 for Monday to 6 for Sunday. */
export const weekdayOf = (d) => (d.getDay() + 6) % 7
export const plusDays = (d, days) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days)
export const mondayOf = (d) => plusDays(d, -weekdayOf(d))
export const isSameDay = (a, b) => isoDate(a) === isoDate(b)

/** "Fri, Nov 13" */
export const dayText = (d) => `${weekdays[weekdayOf(d)]}, ${months[d.getMonth()]} ${d.getDate()}`
/** "Nov 17, 2026" */
export const dateText = (value, fallback = '—') => {
  const d = value instanceof Date ? value : parseTime(value)
  return d ? `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : fallback
}

/** "08:00 AM", the way the API stores class and event times. */
export const clockText = (hour, minute) =>
  `${two(hour % 12 === 0 ? 12 : hour % 12)}:${two(minute)} ${hour < 12 ? 'AM' : 'PM'}`

/** Minutes after midnight for a time such as "08:00 AM", or null. */
export function clockMinutes(text) {
  const match = /^\s*(\d{1,2}):(\d{2})\s*([AaPp])?/.exec(String(text ?? ''))
  if (!match) return null
  let hour = Number(match[1])
  if (match[3]) hour = (hour % 12) + (match[3].toUpperCase() === 'P' ? 12 : 0)
  return hour * 60 + Number(match[2])
}

/** "08:00 AM" to the "08:00" of a time field, and back. */
export const toTimeField = (text) => {
  const minutes = clockMinutes(text)
  return minutes === null ? '' : `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`
}
export const fromTimeField = (value) => {
  const minutes = clockMinutes(value)
  return minutes === null ? null : clockText(Math.floor(minutes / 60), minutes % 60)
}

/** "Today, 11:59 PM", "Tomorrow, …" or "Fri, Nov 13, …". */
export function momentText(at) {
  const now = new Date()
  const day = isSameDay(at, now)
    ? 'Today'
    : isSameDay(at, plusDays(now, 1))
      ? 'Tomorrow'
      : isSameDay(at, plusDays(now, -1))
        ? 'Yesterday'
        : dayText(at)
  return `${day}, ${clockText(at.getHours(), at.getMinutes())}`
}

/** "Today" and the like in lower case, for use inside a sentence. */
export const midSentence = (text) => text.replace(/^(Today|Tomorrow|Yesterday|Just now)/, (m) => m.toLowerCase())

/** "Just now", "5 min ago", "2 h ago", "Yesterday", "3 days ago", then the date. */
export function agoText(value) {
  const at = parseTime(value)
  if (!at) return ''
  const minutes = Math.floor((Date.now() - at.getTime()) / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ago`
  const days = Math.floor(minutes / (24 * 60))
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return at.getFullYear() === new Date().getFullYear() ? `${months[at.getMonth()]} ${at.getDate()}` : dateText(at)
}
