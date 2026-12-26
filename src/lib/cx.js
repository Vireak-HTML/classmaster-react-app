/** Joins class names and leaves out the empty ones. */
export const cx = (...names) => names.filter(Boolean).join(' ')
