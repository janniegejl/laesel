import { PRACTICE_BOOKS } from '../../scripts/practice-books.mjs'
import type { StoredBook } from '../logic/types'

/** Anna's invented books, the same as on the shelf with `npm run dev`. For sketches: import { books } from '../../dev/books' */
export const books = PRACTICE_BOOKS as readonly StoredBook[]
