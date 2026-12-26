// What the API sends is read with these helpers, because PHP is loose with types.

export const asInt = (value) => {
  const n = asNum(value)
  return n === null ? null : Math.trunc(n)
}

/** Laravel can send a decimal as a string. */
export const asNum = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string' || value.trim() === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/** An exists() flag can arrive as 0 or 1. */
export const asBool = (value) => value === true || value === 1 || value === '1'

export const textOr = (value, fallback = '') => {
  const text = String(value ?? '').trim()
  return text === '' ? fallback : text
}

/** An empty JSON object arrives as a list from PHP, so anything that is not a map is empty. */
export const asMap = (value) => (typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {})

export const asMaps = (value) =>
  Array.isArray(value) ? value.filter((v) => typeof v === 'object' && v !== null && !Array.isArray(v)) : []

export const asTexts = (value) => (Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [])
