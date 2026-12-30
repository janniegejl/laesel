/** Everything that can go wrong for the user in src/data/. src/texts/errors.ts has a text for each. */
export type AppErrorCode =
  | 'wrong-credentials'
  | 'email-in-use'
  | 'weak-password'
  | 'invalid-email'
  | 'sign-up-closed'
  | 'too-many-attempts'
  | 'popup-closed'
  | 'way-not-open'
  | 'offline'
  | 'library-stopped'
  | 'signed-out'
  | 'invalid-book'
  | 'invalid-dog-ear'
  | 'invalid-goal'
  | 'book-not-found'
  | 'book-unreadable'
  | 'other-account'
  | 'unsaved-changes'
  | 'not-a-copy'
  | 'copy-too-large'
  | 'import-interrupted'
  | 'import-running'
  | 'export-running'
  | 'deletion-running'
  | 'copy-failed'
  | 'too-much-unreadable'
  | 'deletion-interrupted'
  | 'sign-in-unknown'
  | 'unknown'

export class AppError extends Error {
  override readonly name = 'AppError'

  constructor(
    readonly code: AppErrorCode,
    /** What was thrown first, for the one who looks for the mistake. Never for the user. */
    cause?: unknown,
  ) {
    super(code, { cause })
  }
}
