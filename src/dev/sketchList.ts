/** `id` is subject/name, as the file lies in src/sketches/. */
export interface Sketch {
  id: string
  savedAt: number
}

/** The names stand in scripts/lib/dev-pages.mjs too. */
export async function listSketches(): Promise<Sketch[]> {
  return (await (await fetch('/__sketches')).json()) as Sketch[]
}
export function onSketchChange(tell: (id: string | undefined) => void) {
  import.meta.hot?.on('laesel:sketch', ({ id }: { id?: string }) => {
    tell(id)
  })
}

export const subjectOf = (id: string) => id.split('/')[0] ?? ''
/** As she reads it: mere-luft is "mere luft". */
export const readable = (name: string) => name.replaceAll('-', ' ')
export const nameOf = (id: string) => readable(id.split('/')[1] ?? '')

/** The subject that was worked on last. */
export function newestSubject(sketches: readonly Sketch[]): string | undefined {
  const [newest] = sketches.toSorted((a, b) => b.savedAt - a.savedAt)
  return newest && subjectOf(newest.id)
}
