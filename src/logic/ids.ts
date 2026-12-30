const LETTERS = '0123456789abcdefghijklmnopqrstuvwxyz'

/** An id for a new book or dog-ear, in the same form as in the old app: b, the time and five random letters. */
export function createId(): string {
  const random = crypto.getRandomValues(new Uint8Array(5))
  return `b${Date.now().toString(36)}${Array.from(random, (value) => LETTERS[value % LETTERS.length]).join('')}`
}
