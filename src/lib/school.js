import { asInt, asMaps, asNum, textOr } from './json'
import { joinText } from './text'
import { clockMinutes, midSentence, momentText, parseTime, weekdayOf, weekdays } from './time'

// ── Rules shared by several pages of teachers and students ───────────────────

export const materialTypes = [
  ['reading', 'Reading'],
  ['slides', 'Slides'],
  ['video', 'Video'],
  ['handout', 'Handout'],
  ['syllabus', 'Syllabus'],
]

export const eventTypes = [
  ['class', 'Class'],
  ['exam', 'Exam'],
  ['meeting', 'Meeting'],
  ['reminder', 'Reminder'],
  ['other', 'Other'],
]

/** The colors a teacher can give a class. */
export const classColors = [
  ['#0050CB', 'Blue'],
  ['#007432', 'Green'],
  ['#B45309', 'Orange'],
  ['#7C3AED', 'Purple'],
  ['#C62828', 'Red'],
]

export const classColor = (hex) =>
  /^#?[0-9a-f]{6}$/i.test(textOr(hex)) ? `#${textOr(hex).replace('#', '')}` : '#0050CB'

export function dueText(dueAt) {
  const due = parseTime(dueAt)
  return due ? `Due ${midSentence(momentText(due))}` : 'No due date'
}

/** The student's own submission, which the API sends as a list of at most one. */
export const ownSubmission = (assignment) => asMaps(assignment.submissions)[0]

/** How an assignment looks to its student: graded, turned_in, late, missing or to_do. */
export function workStatus(assignment) {
  const submission = ownSubmission(assignment)
  if (submission) return textOr(submission.status, 'turned_in')
  const due = parseTime(assignment.due_at)
  return due && due < new Date() ? 'missing' : 'to_do'
}

/** "Due today, …", or how long it is overdue for its student. */
export const workDueText = (assignment) =>
  workStatus(assignment) === 'missing'
    ? `Overdue · was ${dueText(assignment.due_at).replace('Due', 'due')}`
    : dueText(assignment.due_at)

/** Whether the class meets on this day, from its repeat days ("Mon", "Wednesday", …). */
export const meetsOn = (schoolClass, day) =>
  Array.isArray(schoolClass.repeat_days) &&
  schoolClass.repeat_days.some((d) => String(d).toLowerCase().startsWith(weekdays[weekdayOf(day)].toLowerCase()))

export const timeRange = (start, end) => joinText([start, end], ' – ')

/** "Mon, Wed · 08:00 AM – 09:30 AM". */
export function scheduleText(schoolClass) {
  const days = Array.isArray(schoolClass.repeat_days) ? schoolClass.repeat_days : []
  return joinText([
    days.length === 7 ? 'Every day' : days.join(', '),
    timeRange(schoolClass.starts_at, schoolClass.ends_at),
  ])
}

/** The classes in the order of the day. Those without a time come last. */
export const byStartTime = (classes) => {
  const start = (c) => clockMinutes(c.starts_at) ?? 24 * 60
  return asMaps(classes).sort((a, b) => start(a) - start(b))
}

export const studentId = (student) => `ID ${textOr(student.student_code, '–')}`
export const missingWork = (student) => asInt(student.missing_work) ?? 0

export function gradeTone(grade) {
  const n = asNum(grade)
  if (n === null) return 'neutral'
  return n >= 90 ? 'success' : n >= 75 ? 'info' : n >= 60 ? 'warning' : 'danger'
}

// ── Conversations and notifications ──────────────────────────────────────────

/** The other person in a conversation between two people. */
export const otherPerson = (conversation, me) =>
  asMaps(conversation.participants).find((p) => asInt(p.id) !== asInt(me)) ?? {}

export const conversationTitle = (conversation, me) =>
  conversation.school_class_id
    ? `${textOr(conversation.subject, 'Class')} · Class group`
    : textOr(otherPerson(conversation, me).name, textOr(conversation.subject, 'Conversation'))

export const unreadIn = (conversation) => asInt(conversation.unread_count) ?? 0

/** The Appearance slider goes from 0 (small) through 0.5 (default) to 1 (large). */
export const textScaleFor = (choice) => 0.85 + 0.3 * (asNum(choice) ?? 0.5)
