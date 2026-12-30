import { initializeApp } from 'firebase/app'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore'
import { z } from 'zod'
import { firebaseConfig } from './firebaseConfig'

const bookSchema = z.object({
  id: z.string(),
  title: z.string().min(1).max(200),
  author: z.string(),
  finishedAt: z.iso.date().optional(),
  rating: z.number().int().min(1).max(5).optional(),
  format: z.enum(['paper', 'audio', 'ebook']).default('paper'),
})

export type Book = z.infer<typeof bookSchema>

const db = getFirestore(initializeApp(firebaseConfig))
const booksOf = (userId: string) => collection(db, 'users', userId, 'books')

export function watchBooks(
  userId: string,
  onChange: (books: Book[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(booksOf(userId), orderBy('title')),
    (snapshot) => {
      onChange(snapshot.docs.map((entry) => bookSchema.parse({ id: entry.id, ...entry.data() })))
    },
    onError,
  )
}

export async function addBook(userId: string, book: Omit<Book, 'id'>): Promise<string> {
  const { id, ...values } = bookSchema.parse({ ...book, id: 'new' })
  const created = await addDoc(booksOf(userId), { ...values, createdAt: serverTimestamp() })
  return created.id
}

export async function removeBook(userId: string, bookId: string): Promise<void> {
  try {
    await deleteDoc(doc(booksOf(userId), bookId))
  } catch (error) {
    throw new Error('The book could not be removed', { cause: error })
  }
}
