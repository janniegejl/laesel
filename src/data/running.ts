// What works with the whole library takes turns in this tab. It would lose something if two did it at once.
import { readonly, ref, type Ref } from 'vue'
import { AppError } from '../logic/appError'

/** Looking at a copy counts as an import too. */
export type Work = 'import' | 'export' | 'deletion'

const current = ref<Work | null>(null)
/** For a page to lock itself, or to warn before it is closed. */
export const running: Readonly<Ref<Work | null>> = readonly(current)

/** Refuses at once when something is running, also when it is the same. */
export async function runAlone<Result>(name: Work, work: () => Promise<Result>): Promise<Result> {
  if (current.value) throw new AppError(`${current.value}-running`)
  current.value = name
  try {
    return await work()
  } finally {
    current.value = null
  }
}

/** For every change to a book. It could arrive after the last look, and be left without a user. */
export function requireNoDeletion() {
  if (current.value === 'deletion') throw new AppError('deletion-running')
}
