import { asNum, textOr } from './json'

export const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

/** The parts that aren't empty, such as "Lab 402 · 24 students". */
export const joinText = (parts, separator = ' · ') =>
  parts
    .map((p) => textOr(p === false ? '' : p))
    .filter(Boolean)
    .join(separator)

/** Whether what was typed in a search field is in one of these texts. */
export const matches = (search, texts) => joinText(texts, ' ').toLowerCase().includes(search.trim().toLowerCase())

/** 46, 46.5, or a dash. */
export function numberText(value) {
  const n = asNum(value)
  if (n === null) return '–'
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}
export const percentText = (value) => (asNum(value) === null ? '–' : `${numberText(value)}%`)
export const scoreText = (score, points) => `${numberText(score)}/${numberText(points)}`

export function initials(name) {
  const parts = String(name ?? '')
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return '?'
  const first = [...parts[0]][0]
  return (parts.length === 1 ? first : first + [...parts[parts.length - 1]][0]).toUpperCase()
}

/** "ABC-123": easier to read out loud. The API accepts it with or without the dash. */
export const codeText = (code) => {
  const text = textOr(code)
  return text.length === 6 ? `${text.slice(0, 3)}-${text.slice(3)}` : text
}

/** People added without an email get a stand-in address that nobody should see. */
export const ownEmail = (person) => {
  const email = textOr(person?.email)
  return email.endsWith('.invalid') ? '' : email
}

export const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1)
