import type { MotifName } from '../design/motifs'
import type { FormProblem } from '../logic/bookForm'
import type { GenreNames } from '../logic/search'

const inDanish = (number: number) => number.toLocaleString('da-DK')

/** As the user sees them, also for the search. In the order of the list to choose from. */
export const genreNames: GenreNames = {
  '': '',
  novel: 'Roman',
  shortStoryCollection: 'Novellesamling',
  shortStory: 'Novelle',
  graphicNovel: 'Grafisk roman',
  nonfiction: 'Faglitteratur',
  essays: 'Essays',
  memoir: 'Erindringer',
  drama: 'Drama',
  childrensBook: 'Børnebog',
}

const motifs: Readonly<Record<MotifName, string>> = {
  sun: 'Sol',
  rainbow: 'Regnbue',
  waves: 'Bølger',
  mountains: 'Bjerge',
  dots: 'Prikker',
  sprout: 'Spire',
  door: 'Dør',
  moon: 'Måne og stjerner',
  house: 'Hus',
  none: 'Uden motiv',
}

/** The form for a new book and for editing one, and the messages the page shows afterwards. */
export const bookForm = {
  add: 'Tilføj bog',
  edit: 'Redigér bog',
  save: 'Gem',
  cancel: 'Annullér',

  title: 'Titel',
  author: 'Forfatter',
  country: 'Land',
  authorGender: 'Køn',
  authorGenders: { '': 'Ikke valgt', woman: 'Kvinde', man: 'Mand', both: 'Begge', other: 'Andet' },
  color: 'Farve på bogen',
  photo: {
    take: 'Brug et billede af forsiden',
    change: 'Vælg et andet billede',
    remove: 'Fjern billedet',
    failed: 'Billedet kunne ikke bruges. Prøv et andet.',
  },
  ownColor: 'Vælg din egen farve',
  chooseColor: 'Vælg',
  motif: 'Motiv på forsiden',
  motifs,
  automatic: 'Automatisk',
  status: 'Hvor er du med bogen?',
  parts: { core: 'Om bogen', cover: 'Forside', about: 'Mere om bogen', words: 'Resume', review: 'Din anmeldelse' },
  format: { label: 'Hvordan læser du den?', paper: 'Papir', ebook: 'E-bog' },
  source: { label: 'Hvor har du den fra?', own: 'Egen reol', borrowed: 'Lånt' },
  askMore: {
    title: 'Vil du udfylde lidt mere?',
    text: 'Det bruges på bogomslaget og i statistikken.',
    yes: 'Ja, vis mig felterne',
    no: 'Nej tak, gem bare',
  },
  wanted: 'De orange felter mangler. Udfyld dem, hvis du vil.',
  rating: 'Vurdering',
  favorite: 'Favorit',
  audiobook: 'Lydbog',
  bookClub: 'Vi læser den i bogklubben',
  pages: 'Antal sider',
  currentPage: 'Jeg er på side',
  pageBack: 'En side mindre',
  pageForward: 'En side mere',
  /** What a folded part says under its name. */
  says: {
    nothing: 'Ikke udfyldt',
    notWritten: 'Ikke skrevet',
    photo: 'Eget foto',
    drawn: 'Farve og motiv',
    page: (page: string, pages: string) => `side ${page} af ${pages}`,
  },
  genre: 'Genre',
  chooseGenre: 'Vælg genre',
  started: 'Startet',
  /** Beside the date, which cannot show a year alone. */
  startedIn: (year: string) => `Startet i ${year}`,
  finished: 'Færdig',
  yearExample: 'fx 2025',
  onlyYear: 'Jeg kender kun årstallet',
  wholeDate: 'Skriv hele datoen',
  summary: 'Resume',
  summaryQuestion: 'Hvad handler bogen om?',
  review: 'Min anmeldelse',
  reviewQuestion: 'Hvad syntes du om den?',

  /** `label` is the name of the field. */
  problem(label: string, problem: FormProblem): string {
    switch (problem.kind) {
      case 'missing-title':
        return 'Bogen skal have en titel.'
      case 'not-a-whole-number':
        return 'Skriv et helt tal, fx 320.'
      case 'too-high':
        return `${label} må højst være ${inDanish(problem.limit)}.`
      case 'too-long':
        return `${label} må højst fylde ${inDanish(problem.limit)} tegn. Du har skrevet ${inDanish(problem.length)}.`
      case 'unfinished-date':
        return 'Skriv hele datoen, eller ryd feltet.'
      case 'invalid-year':
        return 'Skriv årstallet med fire tal, fx 2025.'
      case 'finished-before-started':
        return 'Ups! Du blev færdig, før du fik begyndt.'
    }
  },

  readBefore: 'Jeg har læst den før',
  library: 'Bibliotek',
  companions: {
    label: 'Bogfæller',
    placeholder: 'Hvilke bøger minder den dig om?',
    list: 'Bøger på din reol',
    remove: (title: string) => `Fjern bogfællen ${title}`,
  },
  readAgain: 'Læs den igen',
  readingAgain: (title: string) => `“${title}” ligger på Læser nu igen.`,
  help: {
    authors: 'Forfattere på din reol',
    countries: 'Lande på din reol',
    onShelf: (count: number) => `${count} ${count === 1 ? 'bog' : 'bøger'}`,
    spelling: (name: string) => `På din reol står forfatteren som “${name}”.`,
    useSpelling: 'Skriv det sådan',
    exists: (title: string, read: string) =>
      read ? `“${title}” står allerede på din reol, læst ${read}.` : `“${title}” står allerede på din reol.`,
    readAgain: 'Jeg læser den igen',
    show: 'Vis bogen',
    begin: 'Jeg begynder på den',
    other: 'Det er en anden bog',
  },
  delete: {
    button: 'Slet bogen',
    tooltip: 'Slet',
    question: (title: string) => `Vil du slette “${title}”?`,
    consequence(dogEarCount: number): string {
      if (dogEarCount === 0) return 'Så forsvinder bogen fra reolen.'
      const dogEars = dogEarCount === 1 ? 'sit æseløre' : `sine ${inDanish(dogEarCount)} æselører`
      return `Så forsvinder bogen fra reolen og tager ${dogEars} med sig.`
    },
    confirm: 'Ja, slet',
    keep: 'Behold',
  },

  messages: {
    /** With Fortryd, which opens the form again. A new book can be without a title. */
    unsaved: (title: string) =>
      title.trim() ? `Dine rettelser i “${title.trim()}” er ikke gemt.` : 'Dine rettelser er ikke gemt.',
    /** Only loading the page again helps, and that takes what is in the form. */
    stopped:
      'Bogen kan ikke gemmes, før siden er genindlæst. Kopiér først det, du har skrevet, til et andet sted, for det forsvinder fra siden.',
    updated: 'Bogen er opdateret.',
    added: (title: string) => `“${title}” er sat på reolen.`,
    deleted: (title: string, dogEarCount: number) =>
      `“${title}” er slettet${dogEarCount > 0 ? ' sammen med bogens æselører' : ''}.`,
  },
} as const
