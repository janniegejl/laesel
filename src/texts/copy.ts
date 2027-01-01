import type { RecordName } from '../logic/importPlan'
import type { FieldName, Rejection, SetAside } from '../logic/types'

const number = (count: number) => count.toLocaleString('da-DK')
const books = (count: number) => `${number(count)} ${count === 1 ? 'bog' : 'bøger'}`
const dogEars = (count: number) => `${number(count)} ${count === 1 ? 'æseløre' : 'æselører'}`

const FIELDS: Readonly<Record<FieldName, string>> = {
  id: 'Nummer',
  title: 'Titel',
  status: 'Status',
  author: 'Forfatter',
  authorGender: 'Køn',
  country: 'Land',
  genre: 'Genre',
  customGenre: 'Genre',
  rating: 'Vurdering',
  pages: 'Antal sider',
  currentPage: 'Nuværende side',
  started: 'Startet',
  finished: 'Færdig',
  previousReads: 'Tidligere læsninger',
  readBefore: 'Læst før',
  isFavorite: 'Favorit',
  isAudiobook: 'Lydbog',
  isBookClub: 'Bogklub',
  isEbook: 'E-bog',
  isOwnBook: 'Egen reol',
  isBorrowed: 'Lånt',
  isLibraryBook: 'Bibliotek',
  summary: 'Resume',
  review: 'Min anmeldelse',
  blurb: 'Bagsidetekst',
  companionNotes: 'Noter om bogfæller',
  companionIds: 'Bogfæller',
  excludedCompanionIds: 'Fravalgte bogfæller',
  color: 'Farve på bogen',
  motif: 'Motiv på forsiden',
  coverImage: 'Forsidebillede',
  coverPhoto: 'Dit foto af forsiden',
  showDrawnCover: 'Vis den tegnede forside',
  spineColors: 'Farver på bogryggen',
  size: 'Bogens mål',
  publisher: 'Forlag',
  published: 'Udgivet',
  isbn: 'ISBN',
  addedAt: 'Tilføjet',
  legacy: 'Det, Læsel ikke kender',
  bookId: 'Bog',
  kind: 'Slags',
  characterName: 'Person',
  text: 'Tekst',
  page: 'Side',
}

const NUMBERS: readonly FieldName[] = ['rating', 'pages', 'currentPage', 'page']
const LISTS: readonly FieldName[] = ['previousReads', 'companionIds', 'excludedCompanionIds']

function tooLarge(field: FieldName | undefined): string {
  if (!field) return 'Der står for meget i et af felterne.'
  if (field === 'legacy') return 'Der er for meget, som Læsel ikke kender, gemt sammen med den.'
  if (NUMBERS.includes(field)) return `Tallet i feltet ${FIELDS[field]} er for højt.`
  if (LISTS.includes(field)) return `Der er for mange i feltet ${FIELDS[field]}.`
  return `Der står for meget i feltet ${FIELDS[field]}.`
}

const REASONS: Readonly<Record<Exclude<Rejection['reason'], 'too-large' | 'empty'>, string>> = {
  'invalid-id': 'Nummeret i kopien mangler eller kan ikke bruges.',
  'duplicate-id': 'Kopien har to forskellige med samme nummer. Kun den sidste kan komme med.',
  'missing-title': 'Titlen mangler.',
  'unknown-status': 'Læsel kender ikke dens status.',
  'unknown-kind': 'Læsel kender ikke den slags æselører.',
  'missing-book': 'Bogen, det hører til, er ikke med.',
  'invalid-value': 'Tallet eller året kan ikke bruges.',
}

function reasonOf({ kind, reason, field }: Rejection): string {
  if (reason === 'too-large') return tooLarge(field)
  if (reason === 'empty') return kind === 'goal' ? 'Der er ikke sat et mål.' : 'Der står ikke noget i det.'
  return REASONS[reason]
}

const quote = (text: string) => `“${text}”`

function nameOf({ kind, id, title }: RecordName): string {
  if (kind === 'book') return title ? quote(title) : 'En bog uden titel'
  if (kind === 'dogEar') return title ? `Æseløret “${title}”` : 'Et æseløre uden tekst'
  if (kind === 'goal' && id === '') return 'Læsemålene'
  if (kind === 'goal') return /^\d{4}$/.test(id) ? `Læsemålet for ${id}` : 'Et læsemål'
  return 'Det i kopien, som Læsel ikke kender'
}

/** Rows that look the same are shown once, with how many there are. */
function group(rows: readonly string[]): string[] {
  const counts = new Map<string, number>()
  for (const row of rows) counts.set(row, (counts.get(row) ?? 0) + 1)
  return [...counts].map(([row, count]) => (count === 1 ? row : `${row} (${number(count)} gange)`))
}

/** The texts about moving a copy in and out. What can go wrong has its text in errors.ts. */
export const copy = {
  /** "3 bøger og 1 æseløre". */
  records: (newBooks: number, newDogEars: number) =>
    [newBooks > 0 && books(newBooks), newDogEars > 0 && dogEars(newDogEars)].filter(Boolean).join(' og ') ||
    'Ingen nye bøger eller æselører',
  skipped: (count: number) => `${number(count)} ting fra kopien er her allerede og bliver ikke rørt.`,
  /** For plan.differing. They are among the skipped. */
  differingTitle: 'Det her er anderledes i kopien',
  differingHelp:
    'Det er her allerede i en anden udgave, og den bliver ikke rørt. Udgaven i kopien kommer ikke med. Behold filen, hvis du vil have den.',
  importsGoals: 'Dine læsemål kommer med.',
  importsUnknownParts:
    'Kopien indeholder også noget, som Læsel ikke kender. Det bliver gemt og kommer med i din næste kopi.',
  leftOut: {
    goals:
      'Nogle læsemål i kopien kommer ikke med, fordi du allerede har sat noget andet her. Behold filen, hvis du vil have dem.',
    unknownParts:
      'Kopien indeholder noget, som Læsel ikke kender. Det kommer ikke med, fordi der allerede er gemt noget andet af den slags. Behold filen, hvis du vil have det.',
  },

  rejectedTitle: 'Det her kan ikke komme med',
  rejectedHelp: 'Det bliver ikke gemt i Læsel. Behold filen, så det ikke går tabt.',
  rejectedRows: (rejected: readonly Rejection[]) => group(rejected.map((one) => `${nameOf(one)}: ${reasonOf(one)}`)),

  setAsideTitle: 'Det her kan Læsel ikke vise',
  setAsideHelp:
    'Bøgerne og æselørerne kommer med, men det, der står i de her felter, kan ikke bruges. Det bliver gemt og kommer med i din næste kopi. Skriver du selv noget nyt i feltet, erstatter det nye det gamle.',
  setAsideRows: (setAside: readonly SetAside[]) =>
    group(setAside.map(({ title, field }) => `${title ? quote(title) : 'Uden titel'}: ${FIELDS[field]}`)),

  progress: (done: number, total: number) => `Gemmer ${number(done)} af ${number(total)}…`,
  /** For result.refused. */
  refusedTitle: 'Det her kunne ikke gemmes',
  refusedHelp: 'Det er ikke kommet ind i Læsel. Behold filen, så det ikke går tabt.',
  /** For result.alreadyThere. */
  alreadyThereTitle: 'Det her kom til et andet sted fra imens',
  alreadyThereHelp:
    'Det er anderledes end i kopien, og det bliver ikke rørt. Udgaven i kopien kom ikke med. Behold filen, hvis du vil have den.',
  /** The names in one of the three lists. The number is for the one who helps. */
  recordRows: (records: readonly RecordName[]) =>
    records.map((record) => (record.id ? `${nameOf(record)} (${record.id})` : nameOf(record))),

  /** A browser never tells whether it kept the file. */
  sent: (filename: string) =>
    `Kopien er sendt til din browser. Se efter, at ${filename} ligger i Overførsler, før du stoler på den.`,
  unreadable: (count: number) =>
    count === 1
      ? 'Én ting kan ikke vises i Læsel. Den er med i filen, men du kan ikke se den, når du åbner den.'
      : `${number(count)} ting kan ikke vises i Læsel. De er med i filen, men du kan ikke se dem, når du åbner den.`,
  /** She has deleted them, but can still take it back, so nothing is left out of the only copy. */
  waitingToBeDeleted: (count: number) =>
    count === 1
      ? 'Kopien har også den bog med, som du lige har slettet.'
      : `Kopien har også de ${number(count)} bøger med, som du lige har slettet.`,
  /** With errors['too-much-unreadable']. */
  tooMuchUnreadable: (count: number) =>
    count === 1 ? 'Det drejer sig om én ting.' : `Det drejer sig om ${number(count)} ting.`,
} as const
