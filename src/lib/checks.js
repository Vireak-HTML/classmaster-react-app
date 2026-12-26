// A check gets a value and all values of the form, and returns what is wrong, or nothing.

/** The field has to be filled in. After that `and` decides. */
export const need = (message, and) => (value, values) =>
  String(value ?? '').trim() === '' ? message : and?.(value, values)

export const checkEmail = (value) => {
  const text = String(value ?? '').trim()
  return text === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text)
    ? undefined
    : 'Enter an email address like you@school.edu.'
}

/** The one rule for a new password, the same as on the server. */
export const checkNewPassword = (value) => (String(value ?? '').length < 8 ? 'Use at least 8 characters.' : undefined)

export const isWebLink = (text) => {
  try {
    const url = new URL(text.trim())
    return ['http:', 'https:'].includes(url.protocol) && url.hostname.includes('.')
  } catch {
    return false
  }
}
export const checkLink = (value) => {
  const text = String(value ?? '').trim()
  return text === '' || isWebLink(text) ? undefined : 'The link must start with https://'
}
