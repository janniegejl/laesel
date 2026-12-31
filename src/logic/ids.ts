const LETTERS = '0123456789abcdefghijklmnopqrstuvwxyz'

/** Ids given since the page was opened. An import makes many in the same millisecond, where chance is not enough. */
const given = new Set<string>()

/** An id for a new book or dog-ear, in the same form as in the old app: b, the time and five random letters. */
export function createId(): string {
  const random = crypto.getRandomValues(new Uint8Array(5))
  const id = `b${Date.now().toString(36)}${Array.from(random, (value) => LETTERS[value % LETTERS.length]).join('')}`
  if (given.has(id)) return createId()
  given.add(id)
  return id
}
