// Where a user's data lies: users/{uid}/<collection>/<id>. firestore.rules opens the same collections.
export { LIMITS } from '../logic/limits'

/**
 * Everything a user owns. Deleting an account goes through this list, so a new collection must be on it.
 * It also needs its own match in firestore.rules and an example in `documents` in tests/rules/database.ts.
 */
export const USER_COLLECTIONS = ['books', 'dogEars', 'settings'] as const
